/**
 * Better-Auth, e-mail et mot de passe seulement (ADR-0005). Instance creee a la premiere
 * utilisation : l'environnement est valide a ce moment-la (AC13), jamais au build.
 *
 * Points du contrat portes ici :
 *  - identifiants UUIDv7 pour toutes les lignes (ADR-0006, `advanced.database.generateId`) ;
 *  - declaration d'age : champ additionnel `ageDeclared`, requis ; l'horodatage est pose par
 *    la base (ERD E-04) ;
 *  - limiteur actif partout, en base, cle = IP de `x-forwarded-for` + chemin ; 3 connexions
 *    et 3 inscriptions par 15 minutes (D-022, D-042, D-051) ; sans IP, Better-Auth 1.7 range la
 *    requete dans un compteur commun (`no-trusted-ip|<chemin>`) : le limiteur ferme (AC6) ;
 *  - ni IP ni navigateur dans `sessions` (D-043) ;
 *  - session fixe de 7 jours, jamais prolongee (D-066) ;
 *  - journal sans donnee personnelle (`auth-log.ts`, D-067) ;
 *  - cookies toujours `Secure` (contrat 001, notes d'implementation) ;
 *  - routes hors V1 desactivees (`disabledPaths`), en plus de la liste blanche de la route
 *    `/api/auth/[...all]` (journal 001, Decisions).
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { getDb } from "../db/client";
import { authSchema } from "../db/schema";
import { writeAuthLog } from "./auth-log";
import { loadServerEnv } from "./env";
import { uuidv7 } from "./uuidv7";

/** Fenetre du limiteur : 15 minutes (D-042). */
export const RATE_LIMIT_WINDOW_SECONDS = 15 * 60;
/** Tentatives par IP et par fenetre, connexion comme inscription (D-022, D-051). */
export const RATE_LIMIT_MAX = 3;
/** Duree de session fixe : 7 jours a compter de la connexion, sans prolongation (D-066). */
export const SESSION_DURATION_SECONDS = 7 * 24 * 60 * 60;

/**
 * Chemins Better-Auth 1.7.30 exposes par defaut et inutiles en V1 (aucun e-mail, aucun
 * fournisseur tiers, aucune gestion de compte). Releve dans `better-auth/dist/api/routes`.
 */
export const DISABLED_AUTH_PATHS = [
  "/account-info",
  "/callback/:id",
  "/change-email",
  "/change-password",
  "/delete-user",
  "/delete-user/callback",
  "/error",
  "/get-access-token",
  "/link-social",
  "/list-accounts",
  "/list-sessions",
  "/ok",
  "/refresh-token",
  "/request-password-reset",
  "/reset-password",
  "/reset-password/:token",
  "/revoke-other-sessions",
  "/revoke-session",
  "/revoke-sessions",
  "/send-verification-email",
  "/sign-in/social",
  "/unlink-account",
  "/update-session",
  "/update-user",
  "/verify-email",
  "/verify-password",
] as const;

function createAuth() {
  const env = loadServerEnv();
  return betterAuth({
    appName: "cryptocampus",
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.BETTER_AUTH_URL],
    database: drizzleAdapter(getDb(), { provider: "pg", usePlural: true, schema: authSchema, transaction: true }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      requireEmailVerification: false,
      autoSignIn: true,
    },
    session: {
      expiresIn: SESSION_DURATION_SECONDS,
      disableSessionRefresh: true,
    },
    user: {
      additionalFields: {
        ageDeclared: { type: "boolean", required: true, input: true },
      },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      modelName: "rateLimit",
      customRules: {
        "/sign-in/email": { window: RATE_LIMIT_WINDOW_SECONDS, max: RATE_LIMIT_MAX },
        "/sign-up/email": { window: RATE_LIMIT_WINDOW_SECONDS, max: RATE_LIMIT_MAX },
      },
    },
    advanced: {
      ipAddress: { ipAddressHeaders: ["x-forwarded-for"] },
      useSecureCookies: true,
      database: { generateId: () => uuidv7() },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => ({ data: { ...session, ipAddress: null, userAgent: null } }),
        },
      },
    },
    disabledPaths: [...DISABLED_AUTH_PATHS],
    telemetry: { enabled: false },
    // Niveau warn, et jamais l'erreur brute : elle porterait l'e-mail (D-059, D-067).
    logger: { level: "warn", log: writeAuthLog },
  });
}

export type Auth = ReturnType<typeof createAuth>;

let instance: Auth | undefined;

export function getAuth(): Auth {
  instance ??= createAuth();
  return instance;
}
