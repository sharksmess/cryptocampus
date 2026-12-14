import { randomUUID } from "node:crypto";

export interface Identity {
  readonly email: string;
  readonly password: string;
}

/**
 * Mot de passe de longueur exacte `length`, unique (jamais un secret reel).
 * Les 4 premiers caracteres sont fixes, le reste est aleatoire : 12 caracteres = 8 aleatoires.
 */
export function passwordOfLength(length: number): string {
  const random = randomUUID().replaceAll("-", "");
  return `Aa1-${random}${random}${random}${random}${random}`.slice(0, length);
}

/** E-mail unique par appel (jamais d'e-mail partage entre deux tests) et mot de passe de 36 caracteres. */
export function newIdentity(prefix = "u", passwordLength = 36): Identity {
  const id = randomUUID().replaceAll("-", "");
  return { email: `${prefix}-${id}@example.org`, password: passwordOfLength(passwordLength) };
}
