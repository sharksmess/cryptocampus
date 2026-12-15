/**
 * Traduction d'un refus d'inscription de Better-Auth en code d'erreur du contrat (D-070).
 *
 * `SIGN_UP_REJECTED` seulement si l'adresse est deja inscrite : code natif
 * `USER_ALREADY_EXISTS*`, ou `FAILED_TO_CREATE_USER` (Better-Auth le renvoie pour toute erreur
 * de creation : course sur l'index unique, mais aussi panne de base) quand une relecture en base
 * confirme que l'adresse existe. Sinon `INTERNAL` : une panne n'est jamais presentee comme un
 * compte existant. Module sans dependance au contrat d'API pour etre teste seul
 * (`tests/auth/sign-up-refusal.test.ts`) ; appele par `auth-route.ts` pour un refus qui n'est
 * ni un 429 ni un 5xx.
 */
import { z } from "zod";
import { emailIsRegistered } from "../db/account";

export type SignUpRefusalCode = "SIGN_UP_REJECTED" | "INTERNAL" | "INVALID_INPUT";

/** Codes Better-Auth d'une inscription refusee parce que l'adresse est deja inscrite. */
const SIGN_UP_EXISTING_CODES: ReadonlySet<string> = new Set(["USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"]);

const NativeError = z.object({ code: z.string() });

async function nativeErrorCode(response: Response): Promise<string | undefined> {
  const parsed = NativeError.safeParse(await response.json().catch(() => null));
  return parsed.success ? parsed.data.code : undefined;
}

/**
 * Code du contrat pour un refus natif d'inscription. `email` est l'adresse deja normalisee par
 * le schema du contrat (`Email`) ; le resultat de la relecture ne sort jamais tel quel.
 */
export async function signUpRefusalCode(native: Response, email: string): Promise<SignUpRefusalCode> {
  const code = await nativeErrorCode(native);
  if (code !== undefined && SIGN_UP_EXISTING_CODES.has(code)) return "SIGN_UP_REJECTED";
  if (code === "FAILED_TO_CREATE_USER") return (await emailIsRegistered(email)) ? "SIGN_UP_REJECTED" : "INTERNAL";
  if (native.status === 422) return "INTERNAL";
  return "INVALID_INPUT";
}
