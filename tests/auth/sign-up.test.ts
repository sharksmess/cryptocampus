// AC1 (inscription nominale), AC2 (refus de formulaire), AC3 (doublon, concurrence), AC4 (donnees minimales).
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  cookiesOf, describeResponse, expectErrorBody, expectNoSecretKeys, expectStatus, getSession, parseBody,
  post, sessionCookieOf, sessionUserOf, signIn, signUp, signUpBody,
} from "../support/api";
import { SignUpOutput } from "../support/contracts";
import { closeAdminPool, count, one, resetRateLimits, rows } from "../support/db";
import { newIdentity, passwordOfLength } from "../support/identity";
import { UUID_V7 } from "../support/uuid";

afterAll(closeAdminPool);

interface UserRow {
  id: string;
  name: string;
  email: string;
  email_verified: boolean;
  image: string | null;
  age_declared: boolean;
  age_declared_at: Date;
}
const userByEmail = (email: string) =>
  one<UserRow>("SELECT id, name, email, email_verified, image, age_declared, age_declared_at FROM users WHERE email = $1", [email]);
const usersCount = (email: string) => count("SELECT count(*)::int AS n FROM users WHERE email = $1", [email]);
const accountsCount = (email: string) =>
  count("SELECT count(*)::int AS n FROM accounts a JOIN users u ON u.id = a.user_id WHERE u.email = $1", [email]);

const GENERIC_REJECTION = "Inscription impossible avec ces informations. Si tu as deja un compte, connecte-toi.";
const stripAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "");

describe("AC1 — inscription nominale", () => {
  it("AC1 — e-mail valide, mot de passe de 12 caracteres, ageConfirmed true : 200, SignUpOutput, cookie HttpOnly Secure SameSite=Lax", async () => {
    const who = newIdentity("ac1", 12);
    expect(who.password).toHaveLength(12);
    const res = await post("/api/auth/sign-up/email", signUpBody(who));
    expectStatus(res, 200);
    const out = parseBody(SignUpOutput, res);
    expect(out.user.email).toBe(who.email);
    expect(Object.keys(res.json as object), describeResponse(res)).toEqual(["user"]);
    expect(Object.keys(out.user).sort(), describeResponse(res)).toEqual(["ageConfirmedAt", "email", "id"]);
    expectNoSecretKeys(res);

    const cookie = sessionCookieOf(res);
    expect(cookie, `cookie de session absent : ${JSON.stringify(res.setCookies)}`).toBeDefined();
    expect(cookie?.raw).toMatch(/;\s*HttpOnly/i);
    expect(cookie?.raw).toMatch(/;\s*Secure/i);
    expect(cookie?.raw).toMatch(/;\s*SameSite=Lax/i);
  });

  it("AC1 — le compte est cree avec age_declared = true et age_declared_at pose par le serveur", async () => {
    const who = newIdentity("ac1-age");
    const before = Date.now();
    const session = await signUp(who);
    const after = Date.now();
    const user = await userByEmail(who.email);
    expect(user.id).toBe(session.user.id);
    expect(user.age_declared).toBe(true);
    expect(user.email_verified).toBe(false);
    const declared = user.age_declared_at.getTime();
    expect(declared).toBeGreaterThanOrEqual(before - 5_000);
    expect(declared).toBeLessThanOrEqual(after + 5_000);
    expect(Math.abs(Date.parse(session.user.ageConfirmedAt) - declared)).toBeLessThanOrEqual(1);
  });

  it("AC1 — un horodatage envoye par le client est ignore", async () => {
    const who = newIdentity("ac1-horodatage");
    const ancien = "2000-01-01T00:00:00.000Z";
    const session = await signUp(who, { ageConfirmedAt: ancien, ageDeclaredAt: ancien, age_declared_at: ancien, ageDeclared: true });
    const user = await userByEmail(who.email);
    expect(Math.abs(user.age_declared_at.getTime() - Date.now())).toBeLessThan(60_000);
    expect(Date.parse(session.user.ageConfirmedAt)).toBeGreaterThan(Date.parse(ancien) + 86_400_000);
  });

  it("AC1 — la session ouverte par l'inscription est utilisable (get-session renvoie l'utilisateur)", async () => {
    const who = newIdentity("ac1-session");
    const session = await signUp(who);
    expect(sessionUserOf(await getSession(session.cookie))).toEqual({ id: session.user.id, email: who.email });
  });

  it("AC1 — e-mail en casse mixte et entoure d'espaces : enregistre normalise (minuscules, sans espaces)", async () => {
    const who = newIdentity("ac1-casse");
    const session = await signUp({ email: `  ${who.email.toUpperCase()}  `, password: who.password });
    expect(session.user.email).toBe(who.email);
    expect((await userByEmail(who.email)).id).toBe(session.user.id);
  });
});

describe("AC2 — refus de formulaire : 400 INVALID_INPUT, champs nommes, aucune ligne creee", () => {
  interface Case {
    readonly name: string;
    readonly body: (who: { email: string; password: string }) => Record<string, unknown>;
    readonly field: string;
  }
  const cases: readonly Case[] = [
    { name: "case d'age absente", body: (w) => ({ email: w.email, password: w.password }), field: "ageConfirmed" },
    { name: "ageConfirmed false", body: (w) => ({ ...w, ageConfirmed: false }), field: "ageConfirmed" },
    { name: "ageConfirmed \"true\" (chaine)", body: (w) => ({ ...w, ageConfirmed: "true" }), field: "ageConfirmed" },
    { name: "ageConfirmed null", body: (w) => ({ ...w, ageConfirmed: null }), field: "ageConfirmed" },
    { name: "mot de passe de 11 caracteres", body: (w) => ({ ...w, password: passwordOfLength(11), ageConfirmed: true }), field: "password" },
    { name: "mot de passe de 129 caracteres", body: (w) => ({ ...w, password: passwordOfLength(129), ageConfirmed: true }), field: "password" },
    { name: "mot de passe vide", body: (w) => ({ ...w, password: "", ageConfirmed: true }), field: "password" },
    { name: "mot de passe non textuel", body: (w) => ({ ...w, password: 123456789012, ageConfirmed: true }), field: "password" },
    { name: "e-mail mal forme", body: (w) => ({ ...w, email: "pas-un-email", ageConfirmed: true }), field: "email" },
    { name: "e-mail sans partie locale", body: (w) => ({ ...w, email: "@example.org", ageConfirmed: true }), field: "email" },
    { name: "e-mail absent", body: (w) => ({ password: w.password, ageConfirmed: true }), field: "email" },
  ];

  it.each(cases)("AC2 — $name", async (c) => {
    const who = newIdentity("ac2");
    const body = c.body(who);
    const res = await post("/api/auth/sign-up/email", body);
    const error = expectErrorBody(res, "INVALID_INPUT");
    expect(error.fields, describeResponse(res)).toContain(c.field);
    expect(/[a-zA-Z]/.test(error.message)).toBe(true);
    // Message en francais : aucune phrase d'erreur anglaise de bibliotheque.
    expect(error.message, describeResponse(res)).not.toMatch(/\b(invalid|required|must|should|expected)\b/i);
    // Jamais la valeur saisie, ni dans le message ni dans les champs.
    for (const v of [who.password, who.email, String(body.email ?? ""), String(body.password ?? "")]) {
      if (v.length < 6) continue;
      expect(res.text, "valeur saisie renvoyee").not.toContain(v);
    }
    expect(await usersCount(who.email)).toBe(0);
    expect(await accountsCount(who.email)).toBe(0);
  });

  it("AC2 — plusieurs champs fautifs : tous sont nommes", async () => {
    const res = await post("/api/auth/sign-up/email", { email: "pas-un-email", password: "court", ageConfirmed: false });
    const error = expectErrorBody(res, "INVALID_INPUT");
    expect([...(error.fields ?? [])].sort(), describeResponse(res)).toEqual(["ageConfirmed", "email", "password"]);
  });

  it("AC2 — corps qui n'est pas du JSON, ou objet vide : 400 INVALID_INPUT conforme a ErrorBody", async () => {
    expectErrorBody(await post("/api/auth/sign-up/email", undefined, { rawBody: "{pas du json" }), "INVALID_INPUT");
    expectErrorBody(await post("/api/auth/sign-up/email", {}), "INVALID_INPUT");
  });

  it("AC2 — borne haute : un mot de passe de 128 caracteres est accepte", async () => {
    const who = newIdentity("ac2-128", 128);
    expect(who.password).toHaveLength(128);
    expectStatus(await post("/api/auth/sign-up/email", signUpBody(who)), 200);
    expect(await usersCount(who.email)).toBe(1);
  });
});

describe("AC3 — e-mail deja inscrit : SIGN_UP_REJECTED, doublon et concurrence", () => {
  it("AC3 — seconde inscription du meme e-mail : 400 SIGN_UP_REJECTED, message generique qui ne dit pas que l'adresse existe", async () => {
    const who = newIdentity("ac3");
    await signUp(who);
    const autre = { email: who.email, password: passwordOfLength(20) };
    const res = await post("/api/auth/sign-up/email", signUpBody(autre));
    const error = expectErrorBody(res, "SIGN_UP_REJECTED");
    expect(stripAccents(error.message), describeResponse(res)).toBe(GENERIC_REJECTION);
    expect(error.message).not.toMatch(/existe|exist|already|deja (inscrit|utilis)|utilis/i);
    expect(error.fields).toBeUndefined();
    expect(await usersCount(who.email)).toBe(1);
    expect(await accountsCount(who.email)).toBe(1);
    // Le refus ne change pas le mot de passe du compte d'origine.
    await signIn(who);
    expectStatus(await post("/api/auth/sign-in/email", autre), 401);
  });

  it("AC3 — meme e-mail en casse differente ou entoure d'espaces : meme refus, corps strictement identique", async () => {
    const who = newIdentity("ac3-casse");
    await signUp(who);
    const exact = await post("/api/auth/sign-up/email", signUpBody(who));
    const majuscules = await post("/api/auth/sign-up/email", signUpBody({ ...who, email: who.email.toUpperCase() }));
    const espaces = await post("/api/auth/sign-up/email", signUpBody({ ...who, email: `  ${who.email}\t` }));
    for (const res of [exact, majuscules, espaces]) expectErrorBody(res, "SIGN_UP_REJECTED");
    expect(majuscules.text).toBe(exact.text);
    expect(espaces.text).toBe(exact.text);
    expect(await usersCount(who.email)).toBe(1);
  });

  it("AC3 — trois inscriptions concurrentes du meme e-mail : exactement un compte, les autres SIGN_UP_REJECTED, jamais 500", async () => {
    const who = newIdentity("ac3-concurrence");
    // Remise a zero une seule fois avant la rafale : trois requetes passent le limiteur (max 3).
    await resetRateLimits();
    const results = await Promise.all(
      [0, 1, 2].map(() => post("/api/auth/sign-up/email", signUpBody(who), { resetLimiter: false })),
    );
    const statuses = results.map((r) => r.status);
    for (const r of results) expect(r.status, describeResponse(r)).toBeLessThan(500);
    expect(statuses.filter((s) => s === 200), JSON.stringify(results.map(describeResponse))).toHaveLength(1);
    const rejected = results.filter((r) => r.status !== 200);
    expect(rejected).toHaveLength(2);
    for (const r of rejected) expectErrorBody(r, "SIGN_UP_REJECTED");
    expect(await usersCount(who.email)).toBe(1);
    expect(await accountsCount(who.email)).toBe(1);
  });
});

describe("AC4 — donnees minimales et secrets", () => {
  it("AC4 — le mot de passe n'est ni en clair en base (hache scrypt) ni dans aucune reponse", async () => {
    const who = newIdentity("ac4-secret");
    const up = await signUp(who);
    const inn = await signIn(who);
    const sess = await getSession(inn.cookie);
    const account = await one<{ password: string | null; provider_id: string; account_id: string }>(
      "SELECT a.password, a.provider_id, a.account_id FROM accounts a JOIN users u ON u.id = a.user_id WHERE u.email = $1",
      [who.email],
    );
    expect(account.provider_id).toBe("credential");
    expect(account.password).not.toBeNull();
    const hash = account.password ?? "";
    expect(hash).not.toBe(who.password);
    expect(hash).not.toContain(who.password);
    // Format scrypt de Better-Auth : sel et cle en hexadecimal separes par « : ».
    expect(hash).toMatch(/^[0-9a-f]+:[0-9a-f]+$/i);
    for (const res of [up.res, inn.res, sess]) {
      expect(res.text, "mot de passe en clair dans une reponse").not.toContain(who.password);
      expect(res.text, "hache dans une reponse").not.toContain(hash);
      expectNoSecretKeys(res);
    }
  });

  it("AC4 — name, image, userId et id envoyes par le client sont ignores", async () => {
    const who = newIdentity("ac4-ignores");
    const idForge = randomUUID();
    const session = await signUp(who, { name: "Pirate", image: "https://exemple.org/a.png", userId: idForge, id: idForge });
    const user = await userByEmail(who.email);
    expect(user.name).toBe("");
    expect(user.image).toBeNull();
    expect(user.id).not.toBe(idForge);
    expect(session.user.id).toBe(user.id);
    expect(await count("SELECT count(*)::int AS n FROM users WHERE id = $1", [idForge])).toBe(0);
  });

  it("AC4 — sessions.ip_address et user_agent restent NULL, meme avec un User-Agent et un X-Forwarded-For fournis", async () => {
    const who = newIdentity("ac4-ip");
    const headers = { "user-agent": "navigateur-de-test/1.0", "x-forwarded-for": "203.0.113.50" };
    await signUp(who, {}, { headers });
    await signIn(who, {}, { headers });
    const id = (await userByEmail(who.email)).id;
    expect(await count("SELECT count(*)::int AS n FROM sessions WHERE user_id = $1", [id])).toBe(2);
    expect(
      await count("SELECT count(*)::int AS n FROM sessions WHERE user_id = $1 AND (ip_address IS NOT NULL OR user_agent IS NOT NULL)", [id]),
    ).toBe(0);
  });

  it("AC4 — les identifiants des lignes Better-Auth sont des UUIDv7 (users, accounts, sessions, rate_limits)", async () => {
    const who = newIdentity("ac4-uuid");
    const session = await signUp(who, {}, { resetLimiter: true });
    const user = await userByEmail(who.email);
    expect(user.id).toMatch(UUID_V7);
    expect(session.user.id).toMatch(UUID_V7);
    const accounts = await rows<{ id: string }>("SELECT id::text AS id FROM accounts WHERE user_id = $1", [user.id]);
    const sessions = await rows<{ id: string }>("SELECT id::text AS id FROM sessions WHERE user_id = $1", [user.id]);
    const limits = await rows<{ id: string }>("SELECT id::text AS id FROM rate_limits WHERE key LIKE '%/sign-up/email'");
    expect(accounts).toHaveLength(1);
    expect(sessions).toHaveLength(1);
    expect(limits.length).toBeGreaterThanOrEqual(1);
    for (const r of [...accounts, ...sessions, ...limits]) expect(r.id).toMatch(UUID_V7);
  });

  it("AC4 — le cookie de session reste lie a l hote (aucun attribut Domain)", async () => {
    const res = (await signUp(newIdentity("ac4-cookie"))).res;
    for (const c of cookiesOf(res)) expect(c.raw).not.toMatch(/;\s*Domain=/i);
  });
});
