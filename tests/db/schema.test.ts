// AC12 — les migrations creent les cinq tables avec leurs contraintes. Les insertions se font en
// administration (le role applicatif n'a pas besoin d'etre sollicite ici) dans des transactions
// toujours annulees : aucune ligne ne survit, aucun compte global n'est assert.
import { randomUUID } from "node:crypto";
import type pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { closeAdminPool, inRolledBackTransaction, rows } from "../support/db";

afterAll(closeAdminPool);

const CHECK_VIOLATION = "23514";
const UNIQUE_VIOLATION = "23505";
const FK_VIOLATION = "23503";
const NOT_NULL_VIOLATION = "23502";

async function insert(c: pg.PoolClient, table: string, values: Record<string, unknown>): Promise<void> {
  const columns = Object.keys(values);
  const marks = columns.map((_, i) => `$${i + 1}`);
  await c.query(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${marks.join(", ")})`, Object.values(values));
}

const userValues = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: randomUUID(),
  name: "",
  email: `${randomUUID()}@example.org`,
  age_declared: true,
  ...over,
});
const sessionValues = (userId: string, over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: randomUUID(),
  user_id: userId,
  token: randomUUID(),
  expires_at: new Date(Date.now() + 3_600_000),
  ...over,
});
const accountValues = (userId: string, over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: randomUUID(),
  user_id: userId,
  account_id: randomUUID(),
  provider_id: "credential",
  password: "sel:hache",
  ...over,
});

async function newUser(c: pg.PoolClient, over: Record<string, unknown> = {}): Promise<string> {
  const values = userValues(over);
  await insert(c, "users", values);
  return values.id as string;
}

/** La base doit refuser l'insertion avec ce code SQLSTATE precis (jamais un rejet nu). */
async function expectRefused(code: string, run: (c: pg.PoolClient) => Promise<void>): Promise<void> {
  await inRolledBackTransaction(async (c) => {
    await expect(run(c)).rejects.toMatchObject({ code });
  });
}

describe("AC12 — les cinq tables existent", () => {
  it("AC12 — users, sessions, accounts, verifications, rate_limits sont creees dans public", async () => {
    const found = await rows<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1)",
      [["users", "sessions", "accounts", "verifications", "rate_limits"]],
    );
    expect(found.map((r) => r.tablename).sort()).toEqual(["accounts", "rate_limits", "sessions", "users", "verifications"]);
  });

  it("AC12 — types : identifiants uuid, horodatages timestamptz, rate_limits.last_request bigint, count integer", async () => {
    const cols = await rows<{ table_name: string; column_name: string; data_type: string }>(
      `SELECT table_name, column_name, data_type FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = ANY($1)`,
      [["users", "sessions", "accounts", "verifications", "rate_limits"]],
    );
    const type = (t: string, col: string) => cols.find((c) => c.table_name === t && c.column_name === col)?.data_type;
    for (const t of ["users", "sessions", "accounts", "verifications", "rate_limits"]) expect(type(t, "id"), `${t}.id`).toBe("uuid");
    for (const t of ["sessions", "accounts"]) expect(type(t, "user_id"), `${t}.user_id`).toBe("uuid");
    for (const [t, c] of [
      ["users", "created_at"], ["users", "updated_at"], ["users", "age_declared_at"], ["sessions", "expires_at"],
      ["sessions", "created_at"], ["accounts", "created_at"], ["verifications", "expires_at"],
    ] as const) {
      expect(type(t, c), `${t}.${c}`).toBe("timestamp with time zone");
    }
    expect(type("rate_limits", "last_request")).toBe("bigint");
    expect(type("rate_limits", "count")).toBe("integer");
  });
});

describe("AC12 — users", () => {
  it("AC12 — insertion valide acceptee, valeurs par defaut : email_verified false, age_declared_at ~ now()", async () => {
    await inRolledBackTransaction(async (c) => {
      const id = await newUser(c);
      const { rows: r } = await c.query<{ email_verified: boolean; ecart: number }>(
        "SELECT email_verified, abs(extract(epoch FROM now() - age_declared_at))::float8 AS ecart FROM users WHERE id = $1",
        [id],
      );
      expect(r[0]?.email_verified).toBe(false);
      expect(r[0]?.ecart ?? Number.POSITIVE_INFINITY).toBeLessThan(5);
    });
  });

  it("AC12 — e-mail avec une majuscule : CHECK email = lower(email) (23514)", () =>
    expectRefused(CHECK_VIOLATION, (c) => insert(c, "users", userValues({ email: `Majuscule-${randomUUID()}@example.org` }))));

  it("AC12 — e-mail de 254 caracteres accepte, de 255 refuse (23514)", async () => {
    await inRolledBackTransaction(async (c) => {
      await insert(c, "users", userValues({ email: `${"a".repeat(242)}@example.org` }));
    });
    await expectRefused(CHECK_VIOLATION, (c) => insert(c, "users", userValues({ email: `${"a".repeat(243)}@example.org` })));
  });

  it("AC12 — name different de '' : CHECK (23514)", () =>
    expectRefused(CHECK_VIOLATION, (c) => insert(c, "users", userValues({ name: "Pirate" }))));

  it("AC12 — image non NULL : CHECK (23514)", () =>
    expectRefused(CHECK_VIOLATION, (c) => insert(c, "users", userValues({ image: "https://exemple.org/a.png" }))));

  it("AC12 — age_declared false : CHECK (23514)", () =>
    expectRefused(CHECK_VIOLATION, (c) => insert(c, "users", userValues({ age_declared: false }))));

  it("AC12 — age_declared absent : NOT NULL (23502)", () =>
    expectRefused(NOT_NULL_VIOLATION, (c) => {
      const values = userValues();
      delete values.age_declared;
      return insert(c, "users", values);
    }));

  it("AC12 — deux utilisateurs de meme e-mail : UNIQUE (23505)", () =>
    expectRefused(UNIQUE_VIOLATION, async (c) => {
      const email = `${randomUUID()}@example.org`;
      await insert(c, "users", userValues({ email }));
      await insert(c, "users", userValues({ email }));
    }));
});

describe("AC12 — sessions", () => {
  it("AC12 — insertion valide acceptee", async () => {
    await inRolledBackTransaction(async (c) => {
      await insert(c, "sessions", sessionValues(await newUser(c)));
    });
  });

  it("AC12 — ip_address renseignee : CHECK (23514)", () =>
    expectRefused(CHECK_VIOLATION, async (c) => insert(c, "sessions", sessionValues(await newUser(c), { ip_address: "203.0.113.5" }))));

  it("AC12 — user_agent renseigne : CHECK (23514)", () =>
    expectRefused(CHECK_VIOLATION, async (c) => insert(c, "sessions", sessionValues(await newUser(c), { user_agent: "navigateur" }))));

  it("AC12 — utilisateur inexistant : cle etrangere (23503)", () =>
    expectRefused(FK_VIOLATION, (c) => insert(c, "sessions", sessionValues(randomUUID()))));

  it("AC12 — jeton en double : UNIQUE (23505)", () =>
    expectRefused(UNIQUE_VIOLATION, async (c) => {
      const userId = await newUser(c);
      const token = randomUUID();
      await insert(c, "sessions", sessionValues(userId, { token }));
      await insert(c, "sessions", sessionValues(userId, { token }));
    }));

  it("AC12 — index sur user_id", async () => {
    const idx = await rows<{ indexdef: string }>("SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'sessions'");
    expect(idx.some((i) => /\(user_id\)/.test(i.indexdef)), JSON.stringify(idx)).toBe(true);
  });
});

describe("AC12 — accounts", () => {
  it("AC12 — insertion valide acceptee", async () => {
    await inRolledBackTransaction(async (c) => {
      await insert(c, "accounts", accountValues(await newUser(c)));
    });
  });

  it("AC12 — provider_id different de 'credential' : CHECK (23514)", () =>
    expectRefused(CHECK_VIOLATION, async (c) => insert(c, "accounts", accountValues(await newUser(c), { provider_id: "github" }))));

  it("AC12 — compte credential sans mot de passe : CHECK (23514)", () =>
    expectRefused(CHECK_VIOLATION, async (c) => insert(c, "accounts", accountValues(await newUser(c), { password: null }))));

  it("AC12 — meme (provider_id, account_id) pour deux utilisateurs : UNIQUE (23505)", () =>
    expectRefused(UNIQUE_VIOLATION, async (c) => {
      const accountId = randomUUID();
      await insert(c, "accounts", accountValues(await newUser(c), { account_id: accountId }));
      await insert(c, "accounts", accountValues(await newUser(c), { account_id: accountId }));
    }));

  it("AC12 — deux mots de passe pour un meme utilisateur : UNIQUE partiel (23505)", () =>
    expectRefused(UNIQUE_VIOLATION, async (c) => {
      const userId = await newUser(c);
      await insert(c, "accounts", accountValues(userId));
      await insert(c, "accounts", accountValues(userId));
    }));

  it("AC12 — utilisateur inexistant : cle etrangere (23503)", () =>
    expectRefused(FK_VIOLATION, (c) => insert(c, "accounts", accountValues(randomUUID()))));
});

describe("AC12 — verifications et rate_limits", () => {
  it("AC12 — verifications : insertion valide acceptee, aucune cle etrangere, index sur identifier", async () => {
    await inRolledBackTransaction(async (c) => {
      await insert(c, "verifications", { id: randomUUID(), identifier: randomUUID(), value: "v", expires_at: new Date() });
    });
    const fks = await rows<{ n: number }>("SELECT count(*)::int AS n FROM pg_constraint WHERE contype = 'f' AND conrelid = 'public.verifications'::regclass");
    expect(fks[0]?.n).toBe(0);
    const idx = await rows<{ indexdef: string }>("SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'verifications'");
    expect(idx.some((i) => /\(identifier\)/.test(i.indexdef)), JSON.stringify(idx)).toBe(true);
  });

  it("AC12 — rate_limits : insertion valide acceptee, aucune cle etrangere", async () => {
    await inRolledBackTransaction(async (c) => {
      await insert(c, "rate_limits", { id: randomUUID(), key: randomUUID(), count: 0, last_request: Date.now() });
    });
    const fks = await rows<{ n: number }>("SELECT count(*)::int AS n FROM pg_constraint WHERE contype = 'f' AND conrelid = 'public.rate_limits'::regclass");
    expect(fks[0]?.n).toBe(0);
  });

  it("AC12 — rate_limits.count negatif : CHECK (23514)", () =>
    expectRefused(CHECK_VIOLATION, (c) => insert(c, "rate_limits", { id: randomUUID(), key: randomUUID(), count: -1, last_request: Date.now() })));

  it("AC12 — rate_limits : cle en double : UNIQUE (23505)", () =>
    expectRefused(UNIQUE_VIOLATION, async (c) => {
      const key = randomUUID();
      await insert(c, "rate_limits", { id: randomUUID(), key, count: 1, last_request: Date.now() });
      await insert(c, "rate_limits", { id: randomUUID(), key, count: 1, last_request: Date.now() });
    }));
});

describe("AC12 — cascade", () => {
  it("AC12 — supprimer un utilisateur supprime ses sessions et ses comptes (ON DELETE CASCADE)", async () => {
    await inRolledBackTransaction(async (c) => {
      const userId = await newUser(c);
      await insert(c, "sessions", sessionValues(userId));
      await insert(c, "accounts", accountValues(userId));
      await c.query("DELETE FROM users WHERE id = $1", [userId]);
      const s = await c.query<{ n: number }>("SELECT count(*)::int AS n FROM sessions WHERE user_id = $1", [userId]);
      const a = await c.query<{ n: number }>("SELECT count(*)::int AS n FROM accounts WHERE user_id = $1", [userId]);
      expect(s.rows[0]?.n).toBe(0);
      expect(a.rows[0]?.n).toBe(0);
    });
  });
});
