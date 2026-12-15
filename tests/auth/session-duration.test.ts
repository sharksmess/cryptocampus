// Relecture 001, A-2 (D-066) : duree de session fixe de 7 jours a compter de la connexion,
// jamais prolongee par une lecture (page protegee ou get-session).
import { afterAll, describe, expect, it } from "vitest";
import { describeResponse, expectStatus, getPage, getSession, sessionUserOf, signUp } from "../support/api";
import { adminPool, closeAdminPool, one, userIdOf } from "../support/db";
import { newIdentity } from "../support/identity";

afterAll(closeAdminPool);

const DAY_MS = 24 * 60 * 60 * 1000;

const expiresAtOf = async (userId: string) =>
  (await one<{ e: string }>("SELECT expires_at::text AS e FROM sessions WHERE user_id = $1", [userId])).e;

describe("D-066 — duree de session fixe", () => {
  it("D-066 — une session ouverte expire 7 jours apres la connexion", async () => {
    const who = newIdentity("session-7j");
    const before = Date.now();
    await signUp(who);
    const row = await one<{ e: Date }>("SELECT expires_at AS e FROM sessions WHERE user_id = $1", [await userIdOf(who.email)]);
    const ecart = row.e.getTime() - before - 7 * DAY_MS;
    expect(Math.abs(ecart), `ecart a 7 jours : ${ecart} ms`).toBeLessThan(60_000);
  });

  it("D-066 — session vieillie de plus d'un jour, lue par /parcours puis get-session : expires_at inchange, aucun cookie reemis", async () => {
    const who = newIdentity("session-fixe");
    const session = await signUp(who);
    const userId = await userIdOf(who.email);
    // Session ouverte il y a deux jours : Better-Auth la prolongerait (updateAge d'un jour).
    await adminPool().query(
      "UPDATE sessions SET expires_at = now() + interval '5 days', created_at = now() - interval '2 days', updated_at = now() - interval '2 days' WHERE user_id = $1",
      [userId],
    );
    const avant = await expiresAtOf(userId);

    expectStatus(await getPage("/parcours", session.cookie), 200);
    const lue = await getSession(session.cookie);
    expect(sessionUserOf(lue)?.id).toBe(userId);
    expect(lue.setCookies.filter((c) => /session_token/.test(c)), describeResponse(lue)).toEqual([]);

    expect(await expiresAtOf(userId), "la lecture a prolonge la session").toBe(avant);
  });
});
