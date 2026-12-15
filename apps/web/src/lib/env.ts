/**
 * Variables d'environnement du serveur, validees par un schema (CLAUDE.md, AC13, ADR-0005).
 *
 * Le serveur refuse de demarrer si une variable manque ou est invalide : `next.config.ts`
 * appelle `loadServerEnv()` (build, `next start`), et le module d'authentification l'appelle
 * a sa premiere utilisation. Les messages nomment la variable, jamais sa valeur.
 *
 * `DEPLOY_TARGET` est explicite : le limiteur par IP ne vaut que derriere un mandataire qui
 * ecrase `x-forwarded-for` (Vercel en production, mandataire de test en local et en CI).
 * La cible `vercel` n'est acceptee que si la plateforme a pose `VERCEL=1`.
 */
import { z } from "zod";

export const DEPLOY_TARGETS = ["vercel", "test-proxy"] as const;
export type DeployTarget = (typeof DEPLOY_TARGETS)[number];

export type ServerEnv = {
  DATABASE_URL: string;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  DEPLOY_TARGET: DeployTarget;
};

export type ServerEnvIssue = { variable: string; message: string };

export type ServerEnvResult =
  | { ok: true; env: ServerEnv }
  | { ok: false; issues: readonly ServerEnvIssue[] };

type Source = Readonly<Record<string, string | undefined>>;

/** Messages fixes par variable : aucun message de bibliotheque, donc aucune valeur recopiee. */
const MESSAGES: Record<keyof ServerEnv | "VERCEL", string> = {
  DATABASE_URL: "doit etre une URL PostgreSQL (postgres:// ou postgresql://)",
  BETTER_AUTH_SECRET: "doit contenir au moins 32 caracteres",
  BETTER_AUTH_URL: "doit etre une URL http ou https",
  DEPLOY_TARGET: `doit valoir ${DEPLOY_TARGETS.join(" ou ")} ; vercel exige VERCEL=1, pose par la plateforme`,
  VERCEL: "doit valoir 1 quand DEPLOY_TARGET vaut vercel",
};

function hasProtocol(value: string, protocols: readonly string[]): boolean {
  try {
    const url = new URL(value);
    return protocols.includes(url.protocol) && url.hostname !== "";
  } catch {
    return false;
  }
}

const schema = z
  .object({
    DATABASE_URL: z.string().refine((v) => hasProtocol(v, ["postgres:", "postgresql:"])),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.string().refine((v) => hasProtocol(v, ["http:", "https:"])),
    DEPLOY_TARGET: z.enum(DEPLOY_TARGETS),
    VERCEL: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.DEPLOY_TARGET === "vercel" && value.VERCEL !== "1") {
      ctx.addIssue({ code: "custom", path: ["DEPLOY_TARGET"], message: MESSAGES.DEPLOY_TARGET });
    }
  });

function isKnownVariable(name: string): name is keyof typeof MESSAGES {
  return Object.hasOwn(MESSAGES, name);
}

export function parseServerEnv(source: Source): ServerEnvResult {
  const parsed = schema.safeParse({
    DATABASE_URL: source.DATABASE_URL,
    BETTER_AUTH_SECRET: source.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: source.BETTER_AUTH_URL,
    DEPLOY_TARGET: source.DEPLOY_TARGET,
    VERCEL: source.VERCEL,
  });
  if (parsed.success) {
    const { DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL, DEPLOY_TARGET } = parsed.data;
    return { ok: true, env: { DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL, DEPLOY_TARGET } };
  }
  const seen = new Set<string>();
  const issues: ServerEnvIssue[] = [];
  for (const issue of parsed.error.issues) {
    const head = issue.path[0];
    const variable = typeof head === "string" && isKnownVariable(head) ? head : "DEPLOY_TARGET";
    if (seen.has(variable)) continue;
    seen.add(variable);
    const value = source[variable];
    const message = value === undefined || value === "" ? `absente ou vide ; ${MESSAGES[variable]}` : MESSAGES[variable];
    issues.push({ variable, message });
  }
  return { ok: false, issues };
}

/** Environnement valide, ou `Error` qui nomme chaque variable fautive (jamais sa valeur). */
export function loadServerEnv(source: Source = process.env): ServerEnv {
  const result = parseServerEnv(source);
  if (result.ok) return result.env;
  const detail = result.issues.map((i) => `${i.variable} ${i.message}`).join(" ; ");
  throw new Error(`Environnement du serveur invalide : ${detail}.`);
}
