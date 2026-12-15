/**
 * Seuls acces directs de notre code aux tables Better-Auth, chacun nomme dans l'ERD (section
 * « Isolation », exceptions nommees, et colonne « Filtre » de `users`, `sessions`, `rate_limits`) :
 *  - lecture de `users.age_declared_at`, filtree sur l'utilisateur que Better-Auth vient
 *    d'authentifier cote serveur (jamais un identifiant venu de la requete) ;
 *  - existence d'une adresse, relue seulement apres un echec de creation de compte pour
 *    distinguer « deja inscrite » d'une panne (D-070) ; filtre sur l'e-mail normalise venu du corps,
 *    seule lecture avant authentification ; le resultat ne sort jamais tel quel ;
 *  - purge a la connexion (D-045) : deux DELETE bornes, sans lien avec un utilisateur.
 */
import { eq, lt, sql } from "drizzle-orm";
import { getDb } from "./client";
import { rateLimits, sessions, users } from "./schema";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Lignes du limiteur conservees 24 h : elles contiennent des adresses IP (D-045). */
export const RATE_LIMIT_RETENTION_MS = DAY_MS;
/** Sessions expirees conservees 30 jours, puis supprimees (D-045, H-07). */
export const EXPIRED_SESSION_RETENTION_DAYS = 30;

/** Horodatage de la declaration d'age de l'utilisateur authentifie ; null si la ligne n'existe pas. */
export async function ageDeclaredAtOf(sessionUserId: string): Promise<Date | null> {
  const rows = await getDb()
    .select({ ageDeclaredAt: users.ageDeclaredAt })
    .from(users)
    .where(eq(users.id, sessionUserId))
    .limit(1);
  return rows[0]?.ageDeclaredAt ?? null;
}

/** Adresse deja inscrite ? `email` est deja normalise par le contrat (`Email`). */
export async function emailIsRegistered(email: string): Promise<boolean> {
  const rows = await getDb().select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  return rows.length > 0;
}

export interface PurgeResult {
  readonly rateLimits: number;
  readonly sessions: number;
}

/** Purge a la connexion (D-045) : uniquement les lignes perimees, quel que soit leur utilisateur. */
export async function purgeOnSignIn(now: number = Date.now()): Promise<PurgeResult> {
  const db = getDb();
  const limits = await db
    .delete(rateLimits)
    .where(lt(rateLimits.lastRequest, now - RATE_LIMIT_RETENTION_MS))
    .returning({ id: rateLimits.id });
  const expired = await db
    .delete(sessions)
    .where(lt(sessions.expiresAt, sql`now() - make_interval(days => ${EXPIRED_SESSION_RETENTION_DAYS})`))
    .returning({ id: sessions.id });
  return { rateLimits: limits.length, sessions: expired.length };
}
