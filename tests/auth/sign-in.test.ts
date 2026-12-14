// AC5 — connexion.
import { afterAll, describe, expect, it } from "vitest";
import {
  describeResponse, expectErrorBody, expectNoSecretKeys, expectStatus, getSession, parseBody, post,
  sessionCookieOf, sessionUserOf, signIn, signUp,
} from "../support/api";
import { SignInOutput } from "../support/contracts";
import { closeAdminPool, count, rows, userIdOf } from "../support/db";
import { newIdentity, passwordOfLength } from "../support/identity";

afterAll(closeAdminPool);

describe("AC5 — connexion", () => {
  it("AC5 — bons identifiants : 200, SignInOutput, cookie de session", async () => {
    const who = newIdentity("ac5");
    const up = await signUp(who);
    const res = await post("/api/auth/sign-in/email", who);
    expectStatus(res, 200);
    expect(parseBody(SignInOutput, res).user).toEqual(up.user);
    expect(sessionCookieOf(res), describeResponse(res)).toBeDefined();
    expect(Object.keys(res.json as object)).toEqual(["user"]);
    expectNoSecretKeys(res);
  });

  it("AC5 — l'e-mail est insensible a la casse et aux espaces", async () => {
    const who = newIdentity("ac5-casse");
    const up = await signUp(who);
    const majuscules = await signIn({ email: who.email.toUpperCase(), password: who.password });
    expect(majuscules.user.id).toBe(up.user.id);
    const espaces = await signIn({ email: `  ${who.email}  `, password: who.password });
    expect(espaces.user.id).toBe(up.user.id);
  });

  it("AC5 — mauvais mot de passe et e-mail inconnu : 401 INVALID_CREDENTIALS, corps strictement identiques", async () => {
    const who = newIdentity("ac5-refus");
    await signUp(who);
    const mauvais = await post("/api/auth/sign-in/email", { email: who.email, password: passwordOfLength(20) });
    const inconnu = await post("/api/auth/sign-in/email", { email: newIdentity("ac5-inconnu").email, password: passwordOfLength(20) });
    expectErrorBody(mauvais, "INVALID_CREDENTIALS");
    expectErrorBody(inconnu, "INVALID_CREDENTIALS");
    expect(inconnu.text, "les deux refus doivent etre indiscernables").toBe(mauvais.text);
    expect(mauvais.setCookies.filter((c) => /session_token/.test(c))).toEqual([]);
    expect(mauvais.text).not.toContain(who.email);
  });

  it("AC5 — corps hors schema : 400 INVALID_INPUT (mot de passe vide, de 129 caracteres, e-mail mal forme)", async () => {
    const who = newIdentity("ac5-forme");
    expectErrorBody(await post("/api/auth/sign-in/email", { email: who.email, password: "" }), "INVALID_INPUT");
    expectErrorBody(await post("/api/auth/sign-in/email", { email: who.email, password: passwordOfLength(129) }), "INVALID_INPUT");
    expectErrorBody(await post("/api/auth/sign-in/email", { email: "pas-un-email", password: who.password }), "INVALID_INPUT");
    expectErrorBody(await post("/api/auth/sign-in/email", {}), "INVALID_INPUT");
  });

  it("AC5 — chaque connexion reussie ouvre une nouvelle session, utilisable", async () => {
    const who = newIdentity("ac5-sessions");
    const up = await signUp(who);
    const a = await signIn(who);
    const b = await signIn(who);
    expect(new Set([up.token, a.token, b.token]).size).toBe(3);
    expect(await count("SELECT count(*)::int AS n FROM sessions WHERE user_id = $1", [await userIdOf(who.email)])).toBe(3);
    expect(sessionUserOf(await getSession(b.cookie))?.email).toBe(who.email);
  });

  it("AC5 — le limiteur ecrit en base : une connexion laisse une ligne rate_limits pour /sign-in/email", async () => {
    const who = newIdentity("ac5-limiteur");
    await signUp(who);
    await signIn(who, {}, { resetLimiter: false });
    const lignes = await rows<{ key: string; count: number }>("SELECT key, count FROM rate_limits WHERE key LIKE '%/sign-in/email'");
    expect(lignes).toHaveLength(1);
    expect(lignes[0]?.count).toBeGreaterThanOrEqual(1);
  });
});
