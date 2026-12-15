// Relecture 001, N-2 (D-070) : traduction des refus d'inscription de Better-Auth, testee sur des
// reponses natives fabriquees, contre la base de test. Une panne n'est jamais presentee comme un
// compte existant : `SIGN_UP_REJECTED` seulement si l'adresse est deja inscrite.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb } from "../../apps/web/src/db/client";
import { signUpRefusalCode } from "../../apps/web/src/lib/sign-up-refusal";
import { signUp } from "../support/api";
import { closeAdminPool, count } from "../support/db";
import { newIdentity } from "../support/identity";
import { restoreServerEnv, useServerEnv } from "../support/server-env";

beforeAll(useServerEnv);

afterAll(async () => {
  await closeDb();
  restoreServerEnv();
  await closeAdminPool();
});

/** Reponse d'erreur native de Better-Auth : `{ code, message }` et son statut. */
function nativeRefusal(status: number, code: string): Response {
  return Response.json({ code, message: "refus natif fabrique" }, { status });
}

const usersCount = (email: string) => count("SELECT count(*)::int AS n FROM users WHERE email = $1", [email]);

describe("D-070 — traduction des refus d'inscription", () => {
  it("D-070 — USER_ALREADY_EXISTS : SIGN_UP_REJECTED", async () => {
    const neuve = newIdentity("refus-existe").email;
    expect(await signUpRefusalCode(nativeRefusal(422, "USER_ALREADY_EXISTS"), neuve)).toBe("SIGN_UP_REJECTED");
  });

  it("D-070 — USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL : SIGN_UP_REJECTED", async () => {
    const neuve = newIdentity("refus-existe-autre").email;
    expect(await signUpRefusalCode(nativeRefusal(422, "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"), neuve)).toBe("SIGN_UP_REJECTED");
  });

  it("D-070 — FAILED_TO_CREATE_USER et adresse deja inscrite en base : SIGN_UP_REJECTED", async () => {
    const who = newIdentity("refus-course");
    await signUp(who);
    expect(await usersCount(who.email)).toBe(1);
    expect(await signUpRefusalCode(nativeRefusal(422, "FAILED_TO_CREATE_USER"), who.email)).toBe("SIGN_UP_REJECTED");
  });

  it("D-070 — FAILED_TO_CREATE_USER et adresse absente de la base (panne) : INTERNAL", async () => {
    const neuve = newIdentity("refus-panne").email;
    expect(await usersCount(neuve)).toBe(0);
    expect(await signUpRefusalCode(nativeRefusal(422, "FAILED_TO_CREATE_USER"), neuve)).toBe("INTERNAL");
  });

  it("D-070 — tout autre 422 natif : INTERNAL, jamais SIGN_UP_REJECTED", async () => {
    const neuve = newIdentity("refus-autre").email;
    expect(await signUpRefusalCode(nativeRefusal(422, "UNPROCESSABLE_ENTITY"), neuve)).toBe("INTERNAL");
    expect(await signUpRefusalCode(new Response("pas du JSON", { status: 422 }), neuve)).toBe("INTERNAL");
  });
});
