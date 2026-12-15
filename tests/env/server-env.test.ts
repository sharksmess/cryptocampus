// AC13 — schema des variables d'environnement du serveur. Module attendu :
//   apps/web/src/lib/env.ts
//     export type ServerEnv = { DATABASE_URL: string; BETTER_AUTH_SECRET: string;
//                               BETTER_AUTH_URL: string; DEPLOY_TARGET: "vercel" | "test-proxy" }
//     export type ServerEnvResult =
//       | { ok: true; env: ServerEnv }
//       | { ok: false; issues: readonly { variable: string; message: string }[] }
//     export function parseServerEnv(source: Readonly<Record<string, string | undefined>>): ServerEnvResult
//     export function loadServerEnv(source?: Readonly<Record<string, string | undefined>>): ServerEnv
//       // lance une Error dont le message nomme les variables fautives, jamais leur valeur
import { describe, expect, it } from "vitest";
import { loadServerEnv, parseServerEnv } from "../../apps/web/src/lib/env";

type Source = Record<string, string | undefined>;

const VALID: Source = {
  DATABASE_URL: "postgresql://utilisateur@localhost:5432/base_exemple",
  BETTER_AUTH_SECRET: "a".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3100",
  DEPLOY_TARGET: "test-proxy",
};

function without(name: string): Source {
  const copy: Source = { ...VALID };
  delete copy[name];
  return copy;
}

function variablesOf(source: Source): string[] {
  const result = parseServerEnv(source);
  if (result.ok) throw new Error(`environnement accepte alors qu'il devait etre refuse : ${JSON.stringify(Object.keys(source))}`);
  return result.issues.map((i) => i.variable);
}

describe("AC13 — environnement du serveur valide par un schema", () => {
  it("AC13 — un environnement complet de cible test-proxy est accepte", () => {
    const result = parseServerEnv(VALID);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.env.DEPLOY_TARGET).toBe("test-proxy");
      expect(result.env.BETTER_AUTH_URL).toBe("http://localhost:3100");
    }
  });

  it.each(["DATABASE_URL", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "DEPLOY_TARGET"])(
    "AC13 — %s absente : refus qui nomme la variable",
    (name) => {
      expect(variablesOf(without(name))).toContain(name);
    },
  );

  it.each(["DATABASE_URL", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "DEPLOY_TARGET"])(
    "AC13 — %s vide : refus qui nomme la variable",
    (name) => {
      expect(variablesOf({ ...VALID, [name]: "" })).toContain(name);
    },
  );

  it("AC13 — BETTER_AUTH_SECRET de 31 caracteres refuse, de 32 accepte (borne)", () => {
    expect(variablesOf({ ...VALID, BETTER_AUTH_SECRET: "b".repeat(31) })).toContain("BETTER_AUTH_SECRET");
    expect(parseServerEnv({ ...VALID, BETTER_AUTH_SECRET: "b".repeat(32) }).ok).toBe(true);
  });

  it("AC13 — DATABASE_URL qui n'est pas une URL Postgres est refusee", () => {
    expect(variablesOf({ ...VALID, DATABASE_URL: "pas-une-url" })).toContain("DATABASE_URL");
    expect(variablesOf({ ...VALID, DATABASE_URL: "http://localhost:5432/base" })).toContain("DATABASE_URL");
  });

  it("AC13 — BETTER_AUTH_URL qui n'est pas une URL est refusee", () => {
    expect(variablesOf({ ...VALID, BETTER_AUTH_URL: "pas-une-url" })).toContain("BETTER_AUTH_URL");
  });

  it("AC13 — cible de deploiement inconnue refusee", () => {
    expect(variablesOf({ ...VALID, DEPLOY_TARGET: "production" })).toContain("DEPLOY_TARGET");
  });

  it("AC13 — la cible vercel n'est acceptee que sur Vercel (VERCEL=1 pose par la plateforme)", () => {
    const hors = variablesOf({ ...VALID, DEPLOY_TARGET: "vercel" });
    expect(hors.some((v) => v === "DEPLOY_TARGET" || v === "VERCEL")).toBe(true);
    const faux = variablesOf({ ...VALID, DEPLOY_TARGET: "vercel", VERCEL: "0" });
    expect(faux.some((v) => v === "DEPLOY_TARGET" || v === "VERCEL")).toBe(true);
    const surVercel = parseServerEnv({ ...VALID, DEPLOY_TARGET: "vercel", VERCEL: "1" });
    expect(surVercel.ok).toBe(true);
  });

  it("AC13 — les messages nomment la variable et ne contiennent jamais sa valeur", () => {
    const sentinelles = {
      DATABASE_URL: "sentinelle-base-invalide",
      BETTER_AUTH_SECRET: "sentinelle-trop-courte",
      BETTER_AUTH_URL: "sentinelle-url-invalide",
      DEPLOY_TARGET: "sentinelle-cible-inconnue",
    };
    const result = parseServerEnv(sentinelles);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const texte = JSON.stringify(result.issues);
    for (const [variable, valeur] of Object.entries(sentinelles)) {
      expect(result.issues.map((i) => i.variable), `variable ${variable} nommee`).toContain(variable);
      expect(texte, `la valeur de ${variable} ne doit pas apparaitre`).not.toContain(valeur);
    }
    for (const issue of result.issues) expect(issue.message.length).toBeGreaterThan(0);
  });

  it("AC13 — loadServerEnv lance une erreur qui nomme la variable sans sa valeur", () => {
    const valeur = "sentinelle-secret-trop-court";
    let message = "";
    try {
      loadServerEnv({ ...VALID, BETTER_AUTH_SECRET: valeur });
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
    }
    expect(message, "loadServerEnv devait lever une Error").not.toBe("");
    expect(message).toContain("BETTER_AUTH_SECRET");
    expect(message).not.toContain(valeur);
  });

  it("AC13 — loadServerEnv renvoie l'environnement type quand tout est valide", () => {
    expect(loadServerEnv(VALID).DEPLOY_TARGET).toBe("test-proxy");
  });
});
