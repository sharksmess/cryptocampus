/**
 * Session de la requete courante, lue par Better-Auth depuis le cookie signe (ADR-0001 :
 * l'utilisateur vient uniquement de la session serveur). `null` sans session valide.
 */
import { getAuth } from "./auth";

export async function sessionUserIdOf(headers: Headers): Promise<string | null> {
  const session = await getAuth().api.getSession({ headers });
  return session?.user.id ?? null;
}
