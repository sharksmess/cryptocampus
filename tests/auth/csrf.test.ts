// Audit 001, m-2 (D-065) : inscription et connexion refusees depuis une autre origine, et tout
// corps qui n'est pas declare en JSON refuse par la route enveloppe, avant le limiteur ; ce refus vaut
// aussi pour `/sign-out` (D-069), qui laisse alors la session ouverte.
import http from "node:http";
import { afterAll, describe, expect, it } from "vitest";
import {
  describeResponse, expectErrorBody, expectStatus, getSession, post, sessionUserOf, signOut, signUp, signUpBody, type ApiResponse,
} from "../support/api";
import { closeAdminPool, count, resetRateLimits, userIdOf } from "../support/db";
import { proxyBaseUrl } from "../support/env";
import { newIdentity } from "../support/identity";

afterAll(closeAdminPool);

const FOREIGN_ORIGIN = "https://attaquant.example";
const CROSS_SITE_NAVIGATION = { "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };

const usersCount = (email: string) => count("SELECT count(*)::int AS n FROM users WHERE email = $1", [email]);
const sessionsCount = async (email: string) =>
  count("SELECT count(*)::int AS n FROM sessions WHERE user_id = $1", [await userIdOf(email)]);
const limiterRows = (path: string) => count("SELECT count(*)::int AS n FROM rate_limits WHERE key LIKE $1", [`%${path}`]);

/**
 * POST par `node:http`, derriere le mandataire. `fetch` de Node (undici) remplace toujours
 * `Sec-Fetch-Mode` par `cors` : il ne peut pas simuler une navigation de formulaire. Ici les
 * en-tetes partent tels quels, comme ceux d'un navigateur qui soumet un formulaire inter-sites.
 */
async function rawPost(path: string, body: unknown, headers: Readonly<Record<string, string>>): Promise<ApiResponse> {
  await resetRateLimits();
  const url = `${proxyBaseUrl()}${path}`;
  const payload = JSON.stringify(body);
  return new Promise<ApiResponse>((resolve, reject) => {
    const req = http.request(
      url,
      { method: "POST", headers: { "content-type": "application/json", "content-length": Buffer.byteLength(payload), ...headers } },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let json: unknown;
          let jsonError: string | undefined;
          try {
            json = JSON.parse(text) as unknown;
          } catch (e) {
            jsonError = e instanceof Error ? e.message : String(e);
          }
          const responseHeaders = new Headers();
          for (const [name, value] of Object.entries(res.headers)) {
            if (typeof value === "string") responseHeaders.set(name, value);
            else if (Array.isArray(value)) for (const v of value) responseHeaders.append(name, v);
          }
          const setCookie = res.headers["set-cookie"] ?? [];
          resolve({ method: "POST", url, status: res.statusCode ?? 0, headers: responseHeaders, text, json, jsonError, setCookies: setCookie });
        });
        res.on("error", reject);
      },
    );
    req.on("error", reject);
    req.end(payload);
  });
}

function expectNoSessionCookie(res: ApiResponse): void {
  expect(res.setCookies.filter((c) => /session_token/.test(c)), describeResponse(res)).toEqual([]);
}

describe("D-065 — origine etrangere", () => {
  it("D-065 — inscription avec un Origin etranger : refusee, aucun compte, aucun cookie", async () => {
    const who = newIdentity("csrf-origine-inscription");
    const res = await post("/api/auth/sign-up/email", signUpBody(who), { headers: { origin: FOREIGN_ORIGIN } });
    expectErrorBody(res, "INVALID_INPUT");
    expectNoSessionCookie(res);
    expect(await usersCount(who.email)).toBe(0);
  });

  it("D-065 — connexion avec un Origin etranger : refusee, aucune session ouverte", async () => {
    const who = newIdentity("csrf-origine-connexion");
    await signUp(who);
    const avant = await sessionsCount(who.email);
    const res = await post("/api/auth/sign-in/email", who, { headers: { origin: FOREIGN_ORIGIN } });
    expectErrorBody(res, "INVALID_INPUT");
    expectNoSessionCookie(res);
    expect(await sessionsCount(who.email)).toBe(avant);
  });

  it("D-065 — inscription en navigation inter-sites (Sec-Fetch-Site cross-site, Sec-Fetch-Mode navigate) : refusee", async () => {
    const who = newIdentity("csrf-navigation-inscription");
    const res = await rawPost("/api/auth/sign-up/email", signUpBody(who), { origin: proxyBaseUrl(), ...CROSS_SITE_NAVIGATION });
    expectErrorBody(res, "INVALID_INPUT");
    expectNoSessionCookie(res);
    expect(await usersCount(who.email)).toBe(0);
  });

  it("D-065 — connexion en navigation inter-sites : refusee, aucune session ouverte", async () => {
    const who = newIdentity("csrf-navigation-connexion");
    await signUp(who);
    const avant = await sessionsCount(who.email);
    const res = await rawPost("/api/auth/sign-in/email", who, { origin: proxyBaseUrl(), ...CROSS_SITE_NAVIGATION });
    expectErrorBody(res, "INVALID_INPUT");
    expectNoSessionCookie(res);
    expect(await sessionsCount(who.email)).toBe(avant);
  });
});

describe("D-065 — type de contenu", () => {
  it("D-065 — inscription en text/plain avec un corps JSON valide : 400 INVALID_INPUT, aucun compte, limiteur intact", async () => {
    const who = newIdentity("csrf-texte-inscription");
    const res = await post("/api/auth/sign-up/email", signUpBody(who), { headers: { "content-type": "text/plain;charset=UTF-8" } });
    expectErrorBody(res, "INVALID_INPUT");
    expectNoSessionCookie(res);
    expect(await usersCount(who.email)).toBe(0);
    expect(await limiterRows("/sign-up/email"), "le refus ne doit pas compter dans le limiteur").toBe(0);
  });

  it("D-065 — connexion en text/plain : 400 INVALID_INPUT, aucune session ouverte", async () => {
    const who = newIdentity("csrf-texte-connexion");
    await signUp(who);
    const avant = await sessionsCount(who.email);
    const res = await post("/api/auth/sign-in/email", who, { headers: { "content-type": "text/plain" } });
    expectErrorBody(res, "INVALID_INPUT");
    expectNoSessionCookie(res);
    expect(await sessionsCount(who.email)).toBe(avant);
  });

  it("D-065 — formulaire HTML (application/x-www-form-urlencoded) : 400 INVALID_INPUT", async () => {
    const who = newIdentity("csrf-formulaire");
    const res = await post("/api/auth/sign-up/email", undefined, {
      headers: { "content-type": "application/x-www-form-urlencoded" },
      rawBody: new URLSearchParams({ email: who.email, password: who.password, ageConfirmed: "true" }).toString(),
    });
    expectErrorBody(res, "INVALID_INPUT");
    expect(await usersCount(who.email)).toBe(0);
  });

  it("D-065 — application/json avec parametre de jeu de caracteres : accepte", async () => {
    const who = newIdentity("csrf-json-charset");
    const res = await post("/api/auth/sign-up/email", signUpBody(who), { headers: { "content-type": "application/json; charset=utf-8" } });
    expectStatus(res, 200);
    expect(await usersCount(who.email)).toBe(1);
  });
});

describe("D-069 — type de contenu sur /sign-out", () => {
  const validSessions = (token: string) =>
    count("SELECT count(*)::int AS n FROM sessions WHERE token = $1 AND expires_at > now()", [token]);

  it("D-069 — deconnexion en text/plain avec une session ouverte : 400 INVALID_INPUT, session toujours valide en base", async () => {
    const session = await signUp(newIdentity("csrf-texte-deconnexion"));
    expect(await validSessions(session.token)).toBe(1);

    const res = await signOut(session.cookie, { headers: { "content-type": "text/plain;charset=UTF-8" }, rawBody: "{}" });
    expectErrorBody(res, "INVALID_INPUT");
    expect(res.setCookies, describeResponse(res)).toEqual([]);
    expect(await validSessions(session.token), "la session ne doit pas etre fermee").toBe(1);
    expect(sessionUserOf(await getSession(session.cookie))?.email).toBe(session.user.email);

    // Temoin : le meme cookie, en JSON, ferme bien la session.
    expectStatus(await signOut(session.cookie), 200);
    expect(await validSessions(session.token)).toBe(0);
  });
});
