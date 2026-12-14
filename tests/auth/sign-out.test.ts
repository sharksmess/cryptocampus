// AC8 — deconnexion ; AC9 — pages protegees.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  describeResponse, expectStatus, getPage, getSession, parseBody, redirectPath, sessionUserOf, signOut, signUp,
} from "../support/api";
import { PROTECTED_PAGE_REDIRECT, SignOutOutput } from "../support/contracts";
import { adminPool, closeAdminPool, count, userIdOf } from "../support/db";
import { newIdentity } from "../support/identity";

afterAll(closeAdminPool);

const sessionsOf = (userId: string) => count("SELECT count(*)::int AS n FROM sessions WHERE user_id = $1", [userId]);

function expectRedirectToLogin(res: Awaited<ReturnType<typeof getPage>>): void {
  expect(res.status, describeResponse(res)).toBe(307);
  expect(redirectPath(res), describeResponse(res)).toBe(PROTECTED_PAGE_REDIRECT);
}

describe("AC8 — deconnexion", () => {
  it("AC8 — la session est supprimee en base, l'ancien cookie redirige /parcours vers /connexion, get-session renvoie null", async () => {
    const who = newIdentity("ac8");
    const session = await signUp(who);
    const userId = await userIdOf(who.email);
    expect(await sessionsOf(userId)).toBe(1);
    expect(sessionUserOf(await getSession(session.cookie))?.email).toBe(who.email);
    expectStatus(await getPage("/parcours", session.cookie), 200);

    const out = await signOut(session.cookie);
    expectStatus(out, 200);
    expect(parseBody(SignOutOutput, out)).toEqual({ success: true });

    expect(await sessionsOf(userId), "session toujours en base").toBe(0);
    expectRedirectToLogin(await getPage("/parcours", session.cookie));
    expect(sessionUserOf(await getSession(session.cookie))).toBeNull();
  });

  it("AC8 — deconnexion sans session : 200 SignOutOutput, sans effet", async () => {
    const autre = newIdentity("ac8-temoin");
    const temoin = await signUp(autre);
    const avant = await sessionsOf(await userIdOf(autre.email));
    const res = await signOut();
    expectStatus(res, 200);
    expect(parseBody(SignOutOutput, res)).toEqual({ success: true });
    expect(await sessionsOf(await userIdOf(autre.email))).toBe(avant);
    expect(sessionUserOf(await getSession(temoin.cookie))?.email).toBe(autre.email);
  });

  it("AC8 — deconnexion avec un cookie forge : 200 sans effet, idempotente (deux appels)", async () => {
    const who = newIdentity("ac8-forge");
    const session = await signUp(who);
    const forged = `${session.sessionCookie.name}=${randomUUID()}.${randomUUID()}`;
    expectStatus(await signOut(forged), 200);
    expectStatus(await signOut(forged), 200);
    expect(await sessionsOf(await userIdOf(who.email))).toBe(1);
  });

  it("AC8 — deconnexion deux fois avec le meme cookie : 200 les deux fois", async () => {
    const session = await signUp(newIdentity("ac8-deux"));
    expectStatus(await signOut(session.cookie), 200);
    expectStatus(await signOut(session.cookie), 200);
  });
});

describe("AC9 — pages protegees", () => {
  it("AC9 — /parcours sans cookie : 307 vers /connexion", async () => {
    expectRedirectToLogin(await getPage("/parcours"));
  });

  it("AC9 — /parcours avec un cookie forge : 307 vers /connexion", async () => {
    const session = await signUp(newIdentity("ac9-forge"));
    const forged = `${session.sessionCookie.name}=${randomUUID()}.${randomUUID()}`;
    expectRedirectToLogin(await getPage("/parcours", forged));
    expectRedirectToLogin(await getPage("/parcours", `${session.sessionCookie.name}=n-importe-quoi`));
  });

  it("AC9 — /parcours avec une session expiree : 307 vers /connexion, get-session renvoie null", async () => {
    const who = newIdentity("ac9-expiree");
    const session = await signUp(who);
    expectStatus(await getPage("/parcours", session.cookie), 200);
    await adminPool().query("UPDATE sessions SET expires_at = now() - interval '1 hour' WHERE user_id = $1", [await userIdOf(who.email)]);
    expectRedirectToLogin(await getPage("/parcours", session.cookie));
    expect(sessionUserOf(await getSession(session.cookie))).toBeNull();
  });

  it("AC9 — /parcours avec une session valide : 200", async () => {
    const session = await signUp(newIdentity("ac9-valide"));
    const res = await getPage("/parcours", session.cookie);
    expectStatus(res, 200);
    expect(res.headers.get("content-type") ?? "").toMatch(/text\/html/);
  });
});
