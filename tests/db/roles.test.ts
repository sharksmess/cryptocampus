// AC12 — role applicatif `cryptocampus_app` : attributs, droits table par table, et connexion
// reelle du serveur de test sous ce role (jamais sous le proprietaire).
import { afterAll, describe, expect, it } from "vitest";
import { loadTestEnv } from "../_factory/env";
import { signUp } from "../support/api";
import { closeAdminPool, rows } from "../support/db";
import { newIdentity } from "../support/identity";

loadTestEnv();
afterAll(closeAdminPool);

const APP = "cryptocampus_app";
type Privilege = "SELECT" | "INSERT" | "UPDATE" | "DELETE" | "TRUNCATE" | "REFERENCES" | "TRIGGER";
const ALL: readonly Privilege[] = ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER"];

const GRANTED: Record<string, readonly Privilege[]> = {
  users: ["SELECT", "INSERT", "UPDATE"],
  accounts: ["SELECT", "INSERT", "UPDATE"],
  sessions: ["SELECT", "INSERT", "UPDATE", "DELETE"],
  verifications: ["SELECT", "INSERT", "UPDATE", "DELETE"],
  rate_limits: ["SELECT", "INSERT", "UPDATE", "DELETE"],
};

describe("AC12 — configuration de test qui arme db-catalog.test.ts", () => {
  it("AC12 — TEST_APP_ROLES contient cryptocampus_app et TEST_RLS_EXEMPT_TABLES les cinq tables (ADR-0001)", () => {
    const roles = (process.env.TEST_APP_ROLES ?? "").split(",").map((s) => s.trim());
    const exempt = (process.env.TEST_RLS_EXEMPT_TABLES ?? "").split(",").map((s) => s.trim());
    expect(roles).toContain(APP);
    for (const t of Object.keys(GRANTED)) expect(exempt, `table exemptee : public.${t}`).toContain(`public.${t}`);
  });
});

describe("AC12 — attributs du role cryptocampus_app", () => {
  it("AC12 — LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE, sans replication, membre d'aucun role", async () => {
    const found = await rows<Record<string, boolean>>(
      `SELECT rolcanlogin, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolreplication,
              EXISTS (SELECT 1 FROM pg_auth_members m WHERE m.member = r.oid) AS membre
         FROM pg_roles r WHERE rolname = $1`,
      [APP],
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toEqual({
      rolcanlogin: true,
      rolsuper: false,
      rolbypassrls: false,
      rolcreatedb: false,
      rolcreaterole: false,
      rolreplication: false,
      membre: false,
    });
  });

  it("AC12 — le role n'est proprietaire d'aucune des cinq tables", async () => {
    const owners = await rows<{ tablename: string; tableowner: string }>(
      "SELECT tablename, tableowner FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1)",
      [Object.keys(GRANTED)],
    );
    expect(owners).toHaveLength(5);
    for (const o of owners) expect(o.tableowner, o.tablename).not.toBe(APP);
  });
});

describe("AC12 — droits table par table, exactement ceux du contrat de donnees", () => {
  for (const [table, granted] of Object.entries(GRANTED)) {
    it(`AC12 — ${table} : ${granted.join(", ")} et rien d'autre`, async () => {
      const effective: Record<string, boolean> = {};
      for (const p of ALL) {
        const r = await rows<{ ok: boolean }>("SELECT has_table_privilege($1, $2, $3) AS ok", [APP, `public.${table}`, p]);
        effective[p] = r[0]?.ok ?? false;
      }
      const expected: Record<string, boolean> = Object.fromEntries(ALL.map((p) => [p, granted.includes(p)]));
      expect(effective).toEqual(expected);
    });
  }

  it("AC12 — schema public : USAGE oui, CREATE non (aucun privilege de schema ; suppose Postgres 15 ou plus)", async () => {
    const r = await rows<{ usage: boolean; create: boolean }>(
      "SELECT has_schema_privilege($1, 'public', 'USAGE') AS usage, has_schema_privilege($1, 'public', 'CREATE') AS create",
      [APP],
    );
    expect(r[0]).toEqual({ usage: true, create: false });
  });
});

describe("AC12 — le serveur de test se connecte sous cryptocampus_app", () => {
  it("AC12 — apres une inscription, le serveur a une connexion ouverte sous cryptocampus_app sur la base de test", async () => {
    await signUp(newIdentity("ac12-role"));
    let found = 0;
    for (let i = 0; i < 20 && found === 0; i++) {
      const r = await rows<{ n: number }>(
        "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND usename = $1",
        [APP],
      );
      found = r[0]?.n ?? 0;
      if (found === 0) await new Promise((resolve) => setTimeout(resolve, 250));
    }
    expect(found, "aucune connexion de cryptocampus_app : le serveur utilise un autre role").toBeGreaterThanOrEqual(1);
  });

  it("AC12 — aucune autre connexion que celles de l'administration de test et du role applicatif sur la base de test", async () => {
    const r = await rows<{ usename: string }>(
      "SELECT DISTINCT usename FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid() AND usename IS NOT NULL",
    );
    const others = r.map((x) => x.usename).filter((u) => u !== APP);
    const admin = await rows<{ u: string }>("SELECT current_user AS u");
    for (const u of others) expect(u, "role inattendu connecte a la base de test").toBe(admin[0]?.u);
  });
});
