// AC7 — purge a la connexion (D-045).
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { signIn, signUp } from "../support/api";
import { adminPool, closeAdminPool, count, userIdOf } from "../support/db";
import { newIdentity } from "../support/identity";

afterAll(closeAdminPool);

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

async function insertRateLimit(key: string, ageMs: number): Promise<void> {
  await adminPool().query("INSERT INTO rate_limits (id, key, count, last_request) VALUES ($1, $2, 1, $3::bigint)", [
    randomUUID(),
    key,
    Date.now() - ageMs,
  ]);
}

/** Session posee directement en base ; `expiredForMs` > 0 : expiree depuis cette duree, < 0 : encore valide. */
async function insertSession(userId: string, token: string, expiredForMs: number): Promise<void> {
  await adminPool().query(
    "INSERT INTO sessions (id, user_id, token, expires_at) VALUES ($1, $2, $3, now() - ($4::bigint * interval '1 millisecond'))",
    [randomUUID(), userId, token, expiredForMs],
  );
}

const rateLimitExists = async (key: string) => (await count("SELECT count(*)::int AS n FROM rate_limits WHERE key = $1", [key])) === 1;
const sessionExists = async (token: string) => (await count("SELECT count(*)::int AS n FROM sessions WHERE token = $1", [token])) === 1;

describe("AC7 — purge a la connexion", () => {
  it("AC7 — une connexion supprime les rate_limits de plus de 24 h et garde les plus recentes", async () => {
    const who = newIdentity("ac7-limites");
    await signUp(who);
    const tag = randomUUID();
    const vieille = `purge-${tag}-vieille`;
    const juste = `purge-${tag}-23h`;
    const recente = `purge-${tag}-recente`;
    await insertRateLimit(vieille, 25 * HOUR);
    await insertRateLimit(juste, 23 * HOUR);
    await insertRateLimit(recente, 1_000);

    await signIn(who, {}, { resetLimiter: false });

    expect(await rateLimitExists(vieille), "ligne de 25 h conservee").toBe(false);
    expect(await rateLimitExists(juste), "ligne de 23 h supprimee").toBe(true);
    expect(await rateLimitExists(recente), "ligne recente supprimee").toBe(true);
  });

  it("AC7 — une connexion supprime les sessions expirees depuis plus de 30 jours, garde les autres", async () => {
    const who = newIdentity("ac7-sessions");
    const first = await signUp(who);
    const userId = await userIdOf(who.email);
    const autre = newIdentity("ac7-sessions-autre");
    await signUp(autre);
    const autreId = await userIdOf(autre.email);
    const tag = randomUUID();
    const expiree31 = `purge-${tag}-31j`;
    const expiree29 = `purge-${tag}-29j`;
    const active = `purge-${tag}-active`;
    const expireeAutre = `purge-${tag}-autre-31j`;
    await insertSession(userId, expiree31, 31 * DAY);
    await insertSession(userId, expiree29, 29 * DAY);
    await insertSession(userId, active, -DAY);
    await insertSession(autreId, expireeAutre, 31 * DAY);

    const second = await signIn(who, {}, { resetLimiter: false });

    expect(await sessionExists(expiree31), "session expiree depuis 31 jours conservee").toBe(false);
    expect(await sessionExists(expireeAutre), "la purge couvre toutes les sessions expirees, pas seulement celles de l'utilisateur").toBe(false);
    expect(await sessionExists(expiree29), "session expiree depuis 29 jours supprimee").toBe(true);
    expect(await sessionExists(active), "session active supprimee").toBe(true);
    expect(await sessionExists(first.token), "session d'inscription active supprimee").toBe(true);
    expect(await sessionExists(second.token), "session de la connexion supprimee").toBe(true);
  });

  it("AC7 — la purge ne touche pas aux comptes : l'utilisateur peut se reconnecter apres", async () => {
    const who = newIdentity("ac7-compte");
    await signUp(who);
    await insertSession(await userIdOf(who.email), `purge-${randomUUID()}-vieille`, 40 * DAY);
    await signIn(who, {}, { resetLimiter: false });
    await signIn(who);
    expect(await count("SELECT count(*)::int AS n FROM users WHERE email = $1", [who.email])).toBe(1);
  });
});
