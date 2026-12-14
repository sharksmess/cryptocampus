// AC6 — limiteur par IP (D-051). Tous les appels passent par le mandataire qui ecrase
// X-Forwarded-For ; seuls les tests « sans IP » visent le serveur directement.
import { afterAll, describe, expect, it } from "vitest";
import { describeResponse, expectErrorBody, expectStatus, post, signUpBody, signUp, type ApiResponse } from "../support/api";
import { adminPool, closeAdminPool, count, resetRateLimits, rows } from "../support/db";
import { newIdentity, passwordOfLength } from "../support/identity";

afterAll(closeAdminPool);

const NO_RESET = { resetLimiter: false } as const;
/** Un X-Forwarded-For different a chaque essai : le mandataire doit l'ecraser. */
const forged = (i: number) => ({ "x-forwarded-for": `203.0.113.${i + 10}` });

const signInWith = (who: { email: string; password: string }, i: number) =>
  post("/api/auth/sign-in/email", who, { ...NO_RESET, headers: forged(i) });
const signUpWith = (who: { email: string; password: string }, i: number) =>
  post("/api/auth/sign-up/email", signUpBody(who), { ...NO_RESET, headers: forged(i) });

const isLimited = (res: ApiResponse) => res.status === 429;
const usersCount = (email: string) => count("SELECT count(*)::int AS n FROM users WHERE email = $1", [email]);

describe("AC6 — limiteur par IP, connexion", () => {
  it("AC6 — 3 connexions passent, la 4e recoit 429 RATE_LIMITED, malgre un X-Forwarded-For different a chaque essai", async () => {
    const who = newIdentity("ac6-connexion");
    await signUp(who);
    const mauvais = { email: who.email, password: passwordOfLength(20) };
    const first = [await signInWith(mauvais, 0), await signInWith(mauvais, 1), await signInWith(mauvais, 2)];
    for (const r of first) expectErrorBody(r, "INVALID_CREDENTIALS"); // passe le limiteur, refuse par les identifiants
    const fourth = await signInWith(who, 3); // bons identifiants : le limiteur compte tout
    expectErrorBody(fourth, "RATE_LIMITED");
    expect(fourth.setCookies.filter((c) => /session_token/.test(c))).toEqual([]);
  });

  it("AC6 — la cle du limiteur est l'adresse de la connexion : un autre X-Forwarded-For ne remet rien a zero", async () => {
    const who = newIdentity("ac6-cle");
    await signUp(who);
    for (let i = 0; i < 3; i++) expectStatus(await signInWith(who, i), 200);
    expect(isLimited(await signInWith(who, 99))).toBe(true);
    const lignes = await rows<{ key: string }>("SELECT key FROM rate_limits WHERE key LIKE '%/sign-in/email'");
    expect(lignes).toHaveLength(1);
  });
});

describe("AC6 — limiteur par IP, inscription (D-051)", () => {
  it("AC6 — 3 inscriptions passent, la 4e recoit 429 RATE_LIMITED et ne cree aucun compte", async () => {
    await resetRateLimits();
    const people = [0, 1, 2, 3].map((i) => newIdentity(`ac6-inscription-${i}`));
    for (const [i, who] of people.slice(0, 3).entries()) expectStatus(await signUpWith(who, i), 200);
    const fourth = people[3] ?? newIdentity("ac6-inscription-3");
    expectErrorBody(await signUpWith(fourth, 3), "RATE_LIMITED");
    expect(await usersCount(fourth.email)).toBe(0);
  });
});

describe("AC6 — compteurs distincts", () => {
  it("AC6 — 3 connexions epuisees : l'inscription passe encore (compteur distinct)", async () => {
    const existing = newIdentity("ac6-distinct-a");
    await signUp(existing);
    for (let i = 0; i < 3; i++) await signInWith(existing, i);
    expectErrorBody(await signInWith(existing, 4), "RATE_LIMITED");
    expectStatus(await signUpWith(newIdentity("ac6-distinct-b"), 5), 200);
  });

  it("AC6 — 3 inscriptions epuisees : la connexion passe encore, et les deux cles sont distinctes en base", async () => {
    const existing = newIdentity("ac6-distinct-c");
    await signUp(existing);
    await signUpWith(newIdentity("ac6-distinct-d"), 0);
    await signUpWith(newIdentity("ac6-distinct-e"), 1);
    expectErrorBody(await signUpWith(newIdentity("ac6-distinct-f"), 2), "RATE_LIMITED"); // signUp initial + d + e = 3 inscriptions ; f est la 4e
    expectStatus(await signInWith(existing, 3), 200);
    const cles = await rows<{ key: string; count: number }>("SELECT key, count FROM rate_limits ORDER BY key");
    expect(cles.some((c) => c.key.endsWith("/sign-in/email"))).toBe(true);
    expect(cles.some((c) => c.key.endsWith("/sign-up/email"))).toBe(true);
    expect(new Set(cles.map((c) => c.key)).size).toBe(cles.length);
  });
});

describe("AC6 — fenetre de 15 minutes", () => {
  it("AC6 — fenetre non ecoulee (14 minutes) : toujours 429 ; ecoulee (plus de 15 minutes) : la tentative passe", async () => {
    const who = newIdentity("ac6-fenetre");
    await signUp(who);
    for (let i = 0; i < 3; i++) expectStatus(await signInWith(who, i), 200);
    expectErrorBody(await signInWith(who, 3), "RATE_LIMITED");

    await recule(14 * 60_000);
    expectErrorBody(await signInWith(who, 4), "RATE_LIMITED");

    // Un refus peut rafraichir l'horodatage : on recule au-dela de la fenetre depuis l'etat courant.
    await recule(16 * 60_000);
    expectStatus(await signInWith(who, 5), 200);
  });

  it("AC6 — meme regle pour l'inscription : fenetre ecoulee, la 4e inscription passe", async () => {
    await resetRateLimits();
    const people = [0, 1, 2, 3].map((i) => newIdentity(`ac6-fenetre-inscription-${i}`));
    for (const [i, who] of people.slice(0, 3).entries()) expectStatus(await signUpWith(who, i), 200);
    const fourth = people[3] ?? newIdentity("ac6-fenetre-inscription-3");
    expectErrorBody(await signUpWith(fourth, 3), "RATE_LIMITED");
    await recule(16 * 60_000);
    expectStatus(await signUpWith(fourth, 4), 200);
  });
});

/** Recule l'horodatage `last_request` de toutes les lignes : equivaut a faire passer le temps. */
async function recule(ms: number): Promise<void> {
  await adminPool().query("UPDATE rate_limits SET last_request = last_request - $1::bigint", [ms]);
}

describe("AC6 — requete sans IP determinable (serveur appele directement, sans X-Forwarded-For)", () => {
  it("AC6 — connexion sans IP : jamais exemptee du limiteur, jamais 500 ; les 4e et 5e tentatives sont en 429 RATE_LIMITED", async () => {
    const who = newIdentity("ac6-sans-ip");
    await signUp(who);
    const results: ApiResponse[] = [];
    for (let i = 0; i < 5; i++) {
      results.push(await post("/api/auth/sign-in/email", who, { target: "direct", resetLimiter: i === 0 }));
    }
    for (const r of results) expect(r.status, describeResponse(r)).toBeLessThan(500);
    expectErrorBody(results[3] as ApiResponse, "RATE_LIMITED");
    expectErrorBody(results[4] as ApiResponse, "RATE_LIMITED");
  });

  it("AC6 — inscription sans IP : meme fermeture, et aucun compte cree par les tentatives refusees", async () => {
    const people = [0, 1, 2, 3, 4].map((i) => newIdentity(`ac6-sans-ip-inscription-${i}`));
    const results: ApiResponse[] = [];
    for (const [i, who] of people.entries()) {
      results.push(await post("/api/auth/sign-up/email", signUpBody(who), { target: "direct", resetLimiter: i === 0 }));
    }
    for (const r of results) expect(r.status, describeResponse(r)).toBeLessThan(500);
    expectErrorBody(results[3] as ApiResponse, "RATE_LIMITED");
    expectErrorBody(results[4] as ApiResponse, "RATE_LIMITED");
    for (const refused of people.slice(3)) expect(await usersCount(refused.email)).toBe(0);
  });
});
