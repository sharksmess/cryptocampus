// Client HTTP des tests et assertions sur le contrat.
//
// Toutes les requetes passent par le MANDATAIRE de test par defaut (target "proxy") : sans lui
// le serveur ne recoit aucun `x-forwarded-for` et le limiteur refuse la requete (AC6). Le
// serveur direct (target "direct") ne sert qu'aux tests « sans IP ».
//
// Messages d'echec : le VRAI statut et le corps brut COMPLET, toujours. Le corps est lu en
// texte puis interprete en JSON ; une erreur d'interpretation est conservee, jamais avalee.
import { expect } from "vitest";
import type { PublicUser } from "./contracts";
import { ErrorBody, errorStatus, SignInOutput, SignUpOutput, type ErrorCode } from "./contracts";
import { resetRateLimits } from "./db";
import { appBaseUrl, proxyBaseUrl } from "./env";
import type { Identity } from "./identity";

export type Target = "proxy" | "direct";

export interface ApiResponse {
  readonly method: string;
  readonly url: string;
  readonly status: number;
  readonly headers: Headers;
  /** Corps brut complet. */
  readonly text: string;
  /** Corps interprete ; `undefined` si ce n'est pas du JSON (voir `jsonError`). */
  readonly json: unknown;
  readonly jsonError: string | undefined;
  readonly setCookies: readonly string[];
}

export interface RequestOptions {
  readonly target?: Target;
  readonly headers?: Readonly<Record<string, string>>;
  /** En-tete Cookie complet (`nom=valeur; nom2=valeur2`). */
  readonly cookie?: string;
  /** Vider `rate_limits` avant la requete. Defaut : vrai pour POST, faux pour GET. */
  readonly resetLimiter?: boolean;
  /** Corps envoye tel quel (JSON invalide, par exemple) a la place de `JSON.stringify(body)`. */
  readonly rawBody?: string;
  /** Suivre les redirections. Defaut : non (on veut voir le 307). */
  readonly followRedirects?: boolean;
}

export function describeResponse(res: ApiResponse): string {
  return `${res.method} ${res.url} -> HTTP ${res.status}\ncorps brut complet : ${res.text === "" ? "(vide)" : res.text}`;
}

function interpret(text: string): { json: unknown; error: string | undefined } {
  if (text === "") return { json: undefined, error: "corps vide" };
  try {
    return { json: JSON.parse(text) as unknown, error: undefined };
  } catch (e) {
    return { json: undefined, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function request(method: "GET" | "POST", path: string, body: unknown, options: RequestOptions = {}): Promise<ApiResponse> {
  const target = options.target ?? "proxy";
  if (options.resetLimiter ?? method === "POST") await resetRateLimits();
  const base = target === "proxy" ? proxyBaseUrl() : appBaseUrl();
  const headers: Record<string, string> = { ...options.headers };
  // Un navigateur envoie l'origine de la page : on fait de meme (controle d'origine de Better-Auth).
  headers.origin ??= base;
  if (options.cookie !== undefined) headers.cookie = options.cookie;
  let payload: string | undefined;
  if (method === "POST") {
    headers["content-type"] ??= "application/json";
    payload = options.rawBody ?? JSON.stringify(body);
  }
  const url = `${base}${path}`;
  const response = await fetch(url, {
    method,
    headers,
    body: payload,
    redirect: options.followRedirects ? "follow" : "manual",
  });
  const text = await response.text();
  const parsed = interpret(text);
  return {
    method,
    url,
    status: response.status,
    headers: response.headers,
    text,
    json: parsed.json,
    jsonError: parsed.error,
    setCookies: response.headers.getSetCookie(),
  };
}

export const post = (path: string, body: unknown, options?: RequestOptions) => request("POST", path, body, options);
export const get = (path: string, options?: RequestOptions) => request("GET", path, undefined, options);

// --- Assertions sur le contrat -------------------------------------------------------------

export function expectStatus(res: ApiResponse, status: number): void {
  expect(res.status, describeResponse(res)).toBe(status);
}

interface Parser<T> {
  safeParse(input: unknown): { success: true; data: T } | { success: false; error: { issues: unknown } };
}

/** Valide le corps par un schema du contrat ; l'echec affiche les anomalies ET le corps brut. */
export function parseBody<T>(schema: Parser<T>, res: ApiResponse): T {
  const parsed = schema.safeParse(res.json);
  if (!parsed.success) {
    throw new Error(
      `corps non conforme au contrat : ${JSON.stringify(parsed.error.issues)}\n(interpretation JSON : ${res.jsonError ?? "ok"})\n${describeResponse(res)}`,
    );
  }
  return parsed.data;
}

/** Statut de `errorStatus`, corps conforme a `ErrorBody`, code attendu. Renvoie l'erreur. */
export function expectErrorBody(res: ApiResponse, code: ErrorCode): ErrorBody["error"] {
  expect(res.status, describeResponse(res)).toBe(errorStatus[code]);
  const body = parseBody(ErrorBody, res);
  expect(body.error.code, describeResponse(res)).toBe(code);
  return body.error;
}

export function asRecord(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${what} : objet attendu, recu ${JSON.stringify(value)}`);
  }
  return value as Record<string, unknown>;
}

/** Aucune cle `password`, hache ou jeton dans la reponse, a aucune profondeur. */
export function expectNoSecretKeys(res: ApiResponse): void {
  const forbidden = /^(password|passwordhash|hash|token|secret|access_?token|refresh_?token|id_?token)$/i;
  const walk = (value: unknown, path: string): void => {
    if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}[${i}]`));
    else if (typeof value === "object" && value !== null) {
      for (const [k, v] of Object.entries(value)) {
        expect(forbidden.test(k), `cle interdite "${path}.${k}" dans la reponse\n${describeResponse(res)}`).toBe(false);
        walk(v, `${path}.${k}`);
      }
    }
  };
  walk(res.json, "$");
}

// --- Cookies -------------------------------------------------------------------------------

export interface ParsedCookie {
  readonly name: string;
  readonly value: string;
  readonly raw: string;
  readonly deleted: boolean;
}

export function parseSetCookie(raw: string): ParsedCookie {
  const [pair = "", ...attributes] = raw.split(";");
  const eq = pair.indexOf("=");
  const name = (eq === -1 ? pair : pair.slice(0, eq)).trim();
  const value = eq === -1 ? "" : pair.slice(eq + 1).trim();
  const deleted = value === "" || attributes.some((a) => /^\s*max-age\s*=\s*0\s*$/i.test(a));
  return { name, value, raw, deleted };
}

export function cookiesOf(res: ApiResponse): ParsedCookie[] {
  return res.setCookies.map(parseSetCookie);
}

/** Cookie de session pose par la reponse (nom contenant `session_token`). */
export function sessionCookieOf(res: ApiResponse): ParsedCookie | undefined {
  return cookiesOf(res).find((c) => /session_token/.test(c.name) && !c.deleted);
}

/** En-tete `Cookie` a renvoyer pour rejouer les cookies poses (hors cookies supprimes). */
export function cookieHeaderOf(res: ApiResponse): string {
  return cookiesOf(res)
    .filter((c) => !c.deleted)
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
}

// --- Parcours ------------------------------------------------------------------------------

export function signUpBody(who: Identity, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { email: who.email, password: who.password, ageConfirmed: true, ...extra };
}

export interface Session {
  readonly res: ApiResponse;
  readonly user: PublicUser;
  /** En-tete Cookie a rejouer. */
  readonly cookie: string;
  readonly sessionCookie: ParsedCookie;
  /** Jeton de session (partie avant le `.` de la valeur signee du cookie). */
  readonly token: string;
}

function toSession(res: ApiResponse, user: PublicUser): Session {
  const sessionCookie = sessionCookieOf(res);
  if (!sessionCookie) {
    throw new Error(`aucun cookie de session pose (set-cookie : ${JSON.stringify(res.setCookies)})\n${describeResponse(res)}`);
  }
  return {
    res,
    user,
    cookie: cookieHeaderOf(res),
    sessionCookie,
    token: decodeURIComponent(sessionCookie.value).split(".")[0] ?? "",
  };
}

export async function signUp(who: Identity, extra: Record<string, unknown> = {}, options?: RequestOptions): Promise<Session> {
  const res = await post("/api/auth/sign-up/email", signUpBody(who, extra), options);
  expectStatus(res, 200);
  return toSession(res, parseBody(SignUpOutput, res).user);
}

export async function signIn(who: Identity, extra: Record<string, unknown> = {}, options?: RequestOptions): Promise<Session> {
  const res = await post("/api/auth/sign-in/email", { email: who.email, password: who.password, ...extra }, options);
  expectStatus(res, 200);
  return toSession(res, parseBody(SignInOutput, res).user);
}

export const signOut = (cookie?: string, options?: RequestOptions) =>
  post("/api/auth/sign-out", {}, { ...options, ...(cookie === undefined ? {} : { cookie }) });

export const getSession = (cookie?: string, options?: RequestOptions) =>
  get("/api/auth/get-session", { ...options, ...(cookie === undefined ? {} : { cookie }) });

/** Utilisateur renvoye par `get-session`, ou `null` si la reponse est `null`. */
export function sessionUserOf(res: ApiResponse): { id: string; email: string } | null {
  expectStatus(res, 200);
  if (res.json === null) return null;
  const user = asRecord(asRecord(res.json, "get-session").user, "get-session.user");
  const { id, email } = user;
  if (typeof id !== "string" || typeof email !== "string") {
    throw new Error(`get-session.user sans id/email textuels\n${describeResponse(res)}`);
  }
  return { id, email };
}

export const getPage = (path: string, cookie?: string) =>
  get(path, { ...(cookie === undefined ? {} : { cookie }), headers: { accept: "text/html" } });

/** Le chemin d'une redirection, que `Location` soit relatif ou absolu. */
export function redirectPath(res: ApiResponse): string | undefined {
  const location = res.headers.get("location");
  return location === null ? undefined : new URL(location, "http://exemple.invalid").pathname;
}
