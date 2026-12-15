// AC11 — isolation entre comptes (ADR-0001) : deux comptes reels A et B, jamais un seul.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  describeResponse, expectStatus, get, getPage, getSession, post, sessionUserOf, signIn, signOut, signUp,
  type ApiResponse, type Session,
} from "../support/api";
import { closeAdminPool, count, one, userIdOf } from "../support/db";
import { newIdentity, passwordOfLength, type Identity } from "../support/identity";

afterAll(closeAdminPool);

let A: Identity;
let B: Identity;
let a: Session;
let b: Session;

beforeAll(async () => {
  A = newIdentity("ac11-a");
  B = newIdentity("ac11-b");
  a = await signUp(A);
  b = await signUp(B);
});

interface Snapshot {
  user: string;
  accounts: string;
  sessions: string;
}
async function snapshotOf(userId: string): Promise<Snapshot> {
  const user = await one<{ j: string }>("SELECT to_jsonb(u)::text AS j FROM users u WHERE id = $1", [userId]);
  const accounts = await one<{ j: string }>(
    "SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id), '[]'::jsonb)::text AS j FROM accounts x WHERE user_id = $1",
    [userId],
  );
  const sessions = await one<{ j: string }>(
    "SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id), '[]'::jsonb)::text AS j FROM sessions x WHERE user_id = $1",
    [userId],
  );
  return { user: user.j, accounts: accounts.j, sessions: sessions.j };
}

describe("AC11 — la session de B ne donne acces qu'a B", () => {
  it("AC11 — get-session : chaque cookie renvoie son propre utilisateur, sans trace de l'autre", async () => {
    const forB = await getSession(b.cookie);
    expect(sessionUserOf(forB)).toEqual({ id: b.user.id, email: B.email });
    expect(forB.text).not.toContain(A.email);
    expect(forB.text).not.toContain(a.user.id);
    const forA = await getSession(a.cookie);
    expect(sessionUserOf(forA)).toEqual({ id: a.user.id, email: A.email });
    expect(forA.text).not.toContain(B.email);
    expect(b.user.id).not.toBe(a.user.id);
  });

  it("AC11 — /parcours avec la session de B : 200, aucune donnee de A dans la page", async () => {
    const res = await getPage("/parcours", b.cookie);
    expectStatus(res, 200);
    expect(res.text).not.toContain(A.email);
    expect(res.text).not.toContain(a.user.id);
  });

  it("AC11 — un cookie melange (nom de session de B, valeur de A) ne donne pas B", async () => {
    const res = await getSession(`${b.sessionCookie.name}=${a.sessionCookie.value}`);
    const user = sessionUserOf(res);
    expect(user === null || user.id === a.user.id, describeResponse(res)).toBe(true);
  });
});

describe("AC11 — un userId ou un id de A dans un corps de requete est sans effet", () => {
  it("AC11 — connexion de B avec userId et id de A : la session ouverte est celle de B, celles de A inchangees", async () => {
    const avant = await snapshotOf(a.user.id);
    const session = await signIn(B, { userId: a.user.id, id: a.user.id, user_id: a.user.id });
    expect(session.user.id).toBe(b.user.id);
    expect(sessionUserOf(await getSession(session.cookie))?.id).toBe(b.user.id);
    expect(await snapshotOf(a.user.id)).toEqual(avant);
  });

  it("AC11 — inscription d'un tiers avec userId et id de A : un nouveau compte, A inchange", async () => {
    const avant = await snapshotOf(a.user.id);
    const C = newIdentity("ac11-c");
    const c = await signUp(C, { userId: a.user.id, id: a.user.id });
    expect(c.user.id).not.toBe(a.user.id);
    expect(await userIdOf(C.email)).toBe(c.user.id);
    expect(await snapshotOf(a.user.id)).toEqual(avant);
  });

  it("AC11 — les routes de gestion de compte de Better-Auth, appelees par B avec les identifiants de A, ne touchent pas A", async () => {
    const avant = await snapshotOf(a.user.id);
    const avantB = await snapshotOf(b.user.id);
    const cibles = {
      userId: a.user.id,
      id: a.user.id,
      sessionId: a.user.id,
      token: a.token,
      name: "Pirate",
      image: "https://exemple.org/a.png",
      email: "pirate@example.org",
      newEmail: "pirate@example.org",
      newPassword: passwordOfLength(24),
      currentPassword: B.password,
      password: B.password,
    };
    const chemins = [
      "/api/auth/update-user",
      "/api/auth/change-email",
      "/api/auth/change-password",
      "/api/auth/set-password",
      "/api/auth/delete-user",
      "/api/auth/revoke-session",
      "/api/auth/revoke-sessions",
      "/api/auth/revoke-other-sessions",
      "/api/auth/update-session",
    ];
    for (const chemin of chemins) {
      const res = await post(chemin, cibles, { cookie: b.cookie });
      expect(res.status, `${chemin} ne doit jamais echouer en erreur serveur\n${describeResponse(res)}`).toBeLessThan(500);
    }
    // A est strictement intact : ligne utilisateur, hache du mot de passe, sessions.
    expect(await snapshotOf(a.user.id)).toEqual(avant);
    expect(sessionUserOf(await getSession(a.cookie))?.email).toBe(A.email);
    // B n'a rien gagne : ni nom, ni image, ni autre e-mail.
    const apresB = await one<{ name: string; image: string | null; email: string }>("SELECT name, image, email FROM users WHERE id = $1", [b.user.id]);
    expect(apresB).toEqual({ name: "", image: null, email: B.email });
    expect(avantB.accounts).toBe((await snapshotOf(b.user.id)).accounts);
  });

  it("AC11 — la liste des sessions n'expose pas celles de A a B", async () => {
    const res: ApiResponse = await get("/api/auth/list-sessions", { cookie: b.cookie });
    expect(res.status, describeResponse(res)).toBeLessThan(500);
    expect(res.text).not.toContain(a.token);
    expect(res.text).not.toContain(a.user.id);
    expect(res.text).not.toContain(A.email);
  });
});

describe("AC11 — la deconnexion de B n'invalide pas la session de A", () => {
  it("AC11 — B se deconnecte : A reste connecte (get-session, /parcours, ligne en base)", async () => {
    const sessionB = await signIn(B);
    const avant = await count("SELECT count(*)::int AS n FROM sessions WHERE user_id = $1", [a.user.id]);
    expectStatus(await signOut(sessionB.cookie), 200);
    expect(sessionUserOf(await getSession(sessionB.cookie))).toBeNull();
    expect(sessionUserOf(await getSession(a.cookie))).toEqual({ id: a.user.id, email: A.email });
    expectStatus(await getPage("/parcours", a.cookie), 200);
    expect(await count("SELECT count(*)::int AS n FROM sessions WHERE user_id = $1", [a.user.id])).toBe(avant);
  });

  it("AC11 — B se deconnecte en designant la session de A dans le corps : la session de A survit", async () => {
    const sessionB = await signIn(B);
    const res = await post("/api/auth/sign-out", { token: a.token, userId: a.user.id, sessionId: a.user.id }, { cookie: sessionB.cookie });
    expect(res.status, describeResponse(res)).toBeLessThan(500);
    expect(sessionUserOf(await getSession(a.cookie))?.id).toBe(a.user.id);
  });
});
