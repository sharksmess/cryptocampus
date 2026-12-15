/**
 * Route enveloppe de `/api/auth/*` (contrat `auth.ts` : « hook before ou route enveloppe »).
 *
 * Liste blanche : seules les quatre routes de la V1 atteignent Better-Auth ; tout autre chemin
 * ou methode renvoie 404 sans corps. Pour chacune :
 *  - l'entree est validee par le schema du contrat AVANT Better-Auth (400 INVALID_INPUT,
 *    message francais, champs nommes sans leur valeur) ; Better-Auth ne recoit qu'un corps
 *    reconstruit (aucun `name`, `image`, `userId`, `id`, horodatage venu du client) ;
 *  - la reponse native est reecrite : `SignUpOutput` / `SignInOutput` stricts (le `token` reste
 *    dans le cookie HttpOnly), erreurs au format `ErrorBody`, refus non revelateurs
 *    (CA-01.3, CA-02.2) ;
 *  - la connexion reussie declenche la purge (D-045).
 */
import { z } from "zod";
import { type PublicUser, SignInInput, SignUpInput } from "@contracts/auth";
import { type ErrorBody, type ErrorCode, errorStatus } from "@contracts/common";
import { ageDeclaredAtOf, emailIsRegistered, purgeOnSignIn } from "../db/account";
import { getAuth } from "./auth";

const AUTH_BASE_PATH = "/api/auth";

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  INVALID_INPUT: "Certaines informations ne conviennent pas. Corrige les champs indiqués puis recommence.",
  UNAUTHENTICATED: "Connecte-toi pour continuer.",
  SIGN_UP_REJECTED: "Inscription impossible avec ces informations. Si tu as déjà un compte, connecte-toi.",
  INVALID_CREDENTIALS: "E-mail ou mot de passe incorrect.",
  RATE_LIMITED: "Trop de tentatives depuis ta connexion. Réessaie dans quelques minutes.",
  INTERNAL: "Une erreur inattendue est survenue. Réessaie plus tard.",
};

function errorResponse(code: ErrorCode, fields?: readonly string[]): Response {
  const body: ErrorBody = {
    error: { code, message: ERROR_MESSAGES[code], ...(fields && fields.length > 0 ? { fields: [...fields] } : {}) },
  };
  return Response.json(body, { status: errorStatus[code] });
}

/** Champs fautifs : noms de premier niveau connus du schema, jamais de valeur. */
function fieldsOf(error: z.ZodError, known: readonly string[]): string[] {
  const names = new Set<string>();
  for (const issue of error.issues) {
    const head = issue.path[0];
    if (typeof head === "string" && known.includes(head)) names.add(head);
  }
  return [...names].sort();
}

type JsonRead = { ok: true; value: unknown } | { ok: false };

async function readJson(request: Request): Promise<JsonRead> {
  const text = await request.text();
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}

/** Appel a Better-Auth avec les en-tetes d'origine (cookie, origine, IP) et un corps reconstruit. */
async function delegate(request: Request, method: "GET" | "POST", body?: Record<string, unknown>): Promise<Response> {
  const headers = new Headers(request.headers);
  headers.delete("content-length");
  let payload: string | undefined;
  if (method === "POST") {
    headers.set("content-type", "application/json");
    payload = JSON.stringify(body ?? {});
  }
  return getAuth().handler(new Request(request.url, { method, headers, body: payload }));
}

function withCookiesOf(source: Response, target: Response): Response {
  for (const cookie of source.headers.getSetCookie()) target.headers.append("set-cookie", cookie);
  return target;
}

const NativeAuthBody = z.object({ user: z.object({ id: z.string().min(1), email: z.string().min(1) }) });

async function nativeErrorCode(response: Response): Promise<string | undefined> {
  const parsed = z.object({ code: z.string() }).safeParse(await response.json().catch(() => null));
  return parsed.success ? parsed.data.code : undefined;
}

/** Reponse native reussie -> `{ user: PublicUser }`, cookies conserves ; INTERNAL si l'invariant casse. */
async function publicUserResponse(native: Response): Promise<Response> {
  const parsed = NativeAuthBody.safeParse(await native.json().catch(() => null));
  if (!parsed.success) return errorResponse("INTERNAL");
  const { id, email } = parsed.data.user;
  const declaredAt = await ageDeclaredAtOf(id);
  if (declaredAt === null) return errorResponse("INTERNAL");
  const user: PublicUser = { id, email, ageConfirmedAt: declaredAt.toISOString() };
  return withCookiesOf(native, Response.json({ user }, { status: 200 }));
}

/** Codes Better-Auth d'une inscription refusee parce que l'adresse est deja inscrite. */
const SIGN_UP_EXISTING_CODES = new Set(["USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"]);

/**
 * Refus d'inscription (D-067) : `SIGN_UP_REJECTED` seulement si l'adresse existe. Better-Auth
 * renvoie `FAILED_TO_CREATE_USER` pour toute erreur de creation (course sur l'index unique, mais
 * aussi panne de base) : l'existence est alors relue en base ; sinon `INTERNAL`.
 */
async function signUpRefusal(native: Response, email: string): Promise<Response> {
  const code = await nativeErrorCode(native);
  if (code !== undefined && SIGN_UP_EXISTING_CODES.has(code)) return errorResponse("SIGN_UP_REJECTED");
  if (code === "FAILED_TO_CREATE_USER") {
    return (await emailIsRegistered(email)) ? errorResponse("SIGN_UP_REJECTED") : errorResponse("INTERNAL");
  }
  if (native.status === 422) return errorResponse("INTERNAL");
  return errorResponse("INVALID_INPUT");
}

async function signUp(request: Request): Promise<Response> {
  const read = await readJson(request);
  if (!read.ok) return errorResponse("INVALID_INPUT");
  const input = SignUpInput.safeParse(read.value);
  if (!input.success) return errorResponse("INVALID_INPUT", fieldsOf(input.error, ["email", "password", "ageConfirmed"]));

  const { email, password } = input.data;
  const native = await delegate(request, "POST", { name: "", email, password, ageDeclared: true });
  if (native.ok) return publicUserResponse(native);
  if (native.status === 429) return errorResponse("RATE_LIMITED");
  if (native.status >= 500) return errorResponse("INTERNAL");
  return signUpRefusal(native, email);
}

async function signIn(request: Request): Promise<Response> {
  const read = await readJson(request);
  if (!read.ok) return errorResponse("INVALID_INPUT");
  const input = SignInInput.safeParse(read.value);
  if (!input.success) return errorResponse("INVALID_INPUT", fieldsOf(input.error, ["email", "password"]));

  const { email, password } = input.data;
  const native = await delegate(request, "POST", { email, password });
  if (native.status === 429) return errorResponse("RATE_LIMITED");
  if (native.status === 401) return errorResponse("INVALID_CREDENTIALS");
  if (native.status >= 500) return errorResponse("INTERNAL");
  if (!native.ok) return errorResponse("INVALID_INPUT");

  try {
    await purgeOnSignIn();
  } catch (error) {
    // La connexion reste valide ; la purge sera rejouee a la prochaine connexion.
    console.error("[auth] purge a la connexion en echec :", error instanceof Error ? error.name : "erreur inconnue");
  }
  return publicUserResponse(native);
}

async function signOut(request: Request): Promise<Response> {
  // Le corps du client est ignore : seule la session du cookie est fermee (AC11).
  const native = await delegate(request, "POST", {});
  if (native.status === 429) return errorResponse("RATE_LIMITED");
  if (native.status >= 500) return errorResponse("INTERNAL");
  if (!native.ok) return errorResponse("INVALID_INPUT");
  return withCookiesOf(native, Response.json({ success: true }, { status: 200 }));
}

const NativeSession = z.object({
  user: z.object({ id: z.string().min(1), email: z.string().min(1) }),
  session: z.object({ expiresAt: z.union([z.string(), z.date()]) }),
});

async function getSession(request: Request): Promise<Response> {
  const native = await delegate(request, "GET");
  if (native.status === 429) return errorResponse("RATE_LIMITED");
  if (native.status >= 500) return errorResponse("INTERNAL");
  if (!native.ok) return errorResponse("INVALID_INPUT");
  const raw: unknown = await native.json().catch(() => null);
  if (raw === null) return withCookiesOf(native, Response.json(null, { status: 200 }));
  const parsed = NativeSession.safeParse(raw);
  if (!parsed.success) return errorResponse("INTERNAL");
  const { user, session } = parsed.data;
  const expiresAt = session.expiresAt instanceof Date ? session.expiresAt.toISOString() : session.expiresAt;
  // Ni jeton, ni IP, ni navigateur : uniquement ce qui identifie l'utilisateur du cookie.
  return withCookiesOf(native, Response.json({ user: { id: user.id, email: user.email }, session: { expiresAt } }, { status: 200 }));
}

function isJson(request: Request): boolean {
  const mediaType = (request.headers.get("content-type") ?? "").split(";")[0] ?? "";
  return mediaType.trim().toLowerCase() === "application/json";
}

type Handler = (request: Request) => Promise<Response>;

const ROUTES: Readonly<Record<string, Handler>> = {
  "POST /sign-up/email": signUp,
  "POST /sign-in/email": signIn,
  "POST /sign-out": signOut,
  "GET /get-session": getSession,
};

export async function handleAuthRequest(request: Request): Promise<Response> {
  const { pathname } = new URL(request.url);
  const path = pathname.startsWith(`${AUTH_BASE_PATH}/`) ? pathname.slice(AUTH_BASE_PATH.length) : "";
  const handler = ROUTES[`${request.method} ${path}`];
  if (!handler) return new Response(null, { status: 404 });
  // Seul le JSON est accepte (D-065) : un formulaire tiers en text/plain ne passe pas, et le
  // refus a lieu avant Better-Auth, donc sans compter dans le limiteur (comme un corps invalide).
  if (request.method === "POST" && !isJson(request)) return errorResponse("INVALID_INPUT");
  try {
    return await handler(request);
  } catch (error) {
    console.error("[auth] erreur inattendue :", error instanceof Error ? error.name : "erreur inconnue");
    return errorResponse("INTERNAL");
  }
}
