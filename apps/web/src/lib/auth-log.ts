/**
 * Journal de Better-Auth (D-070 ; relecture 001, A-1, traitee par D-067). Better-Auth passe
 * a son journal des erreurs brutes : une violation d'unicite Postgres y porte l'e-mail (`Key (email)=(...)`) et
 * les parametres de la requete. Cette fonction n'ecrit que le niveau, le message (adresses
 * e-mail masquees) et le nom (et code SQLSTATE) de chaque erreur, jamais son contenu.
 */
export type AuthLogLevel = "debug" | "info" | "warn" | "error";

const EMAIL_LIKE = /[^\s@<>"'`(),;:[\]]+@[^\s@<>"'`(),;:[\]]+/g;
const SQLSTATE = /^[0-9A-Z]{5}$/;

function describeArgument(value: unknown): string | null {
  if (value instanceof Error) {
    const code = (value as Error & { code?: unknown }).code;
    return typeof code === "string" && SQLSTATE.test(code) ? `${value.name} ${code}` : value.name;
  }
  return null;
}

/** Ligne de journal sans donnee personnelle : niveau, message masque, noms d'erreurs. */
export function formatAuthLog(level: AuthLogLevel, message: string, args: readonly unknown[]): string {
  const errors = args.map(describeArgument).filter((d): d is string => d !== null);
  const suffix = errors.length > 0 ? ` (${errors.join(", ")})` : "";
  return `[better-auth] ${level} : ${message.replace(EMAIL_LIKE, "<e-mail masque>")}${suffix}`;
}

/** Branchee sur `logger.log` de Better-Auth. */
export function writeAuthLog(level: AuthLogLevel, message: string, ...args: unknown[]): void {
  const line = formatAuthLog(level, message, args);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}
