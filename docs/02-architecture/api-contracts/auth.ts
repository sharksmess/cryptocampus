/**
 * US-01 (inscription), US-02 (connexion, deconnexion), US-03 (acces connecte).
 *
 * Les routes sont servies par Better-Auth sous `/api/auth/*` (stack.json). Ces schemas
 * fixent ce que l'application accepte et renvoie, quelle que soit la forme native de
 * Better-Auth : la tranche les applique avant de deleguer (hook `before` ou route
 * enveloppe), et les tests les verifient de bout en bout.
 *
 * Role minimal : aucun (visiteur) pour inscription et connexion ; session valide pour
 * la deconnexion et la session courante.
 */
import { z } from "zod";

/** E-mail normalise : espaces retires, minuscules. */
export const Email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .email("adresse e-mail invalide");

/** 12 caracteres minimum, aucune regle de composition (D-012, CA-01.1, CA-01.4). */
export const Password = z
  .string()
  .min(12, "le mot de passe doit contenir au moins 12 caracteres")
  .max(128);

/**
 * POST /api/auth/sign-up/email
 * Idempotence : non. Un second appel avec le meme e-mail renvoie SIGN_UP_REJECTED (CA-01.3).
 * Effet : cree l'utilisateur avec `ageConfirmedAt` = horodatage serveur (CA-01.6), ouvre
 * une session (cookie HttpOnly, Secure, SameSite=Lax) et la reponse mene au parcours.
 * Erreurs :
 *  - 400 INVALID_INPUT : e-mail mal forme, mot de passe < 12, case d'age absente ou false
 *    (CA-01.2, CA-01.4) ; aucun compte cree.
 *  - 400 SIGN_UP_REJECTED : e-mail deja inscrit ; message identique a tout autre refus lie
 *    a l'existence du compte (CA-01.3).
 *  - 429 RATE_LIMITED : 4e inscription depuis une meme IP client dans la fenetre du limiteur
 *    (3 par 15 minutes, refusees ou reussies, D-051) ; aucun compte cree.
 */
export const SignUpInput = z.object({
  email: Email,
  password: Password,
  /** Case « J'ai 18 ans ou plus ». Seule la valeur `true` est acceptee (D-008). */
  ageConfirmed: z.literal(true, { message: "tu dois confirmer avoir 18 ans ou plus" }),
});
export type SignUpInput = z.infer<typeof SignUpInput>;

/** Utilisateur tel que renvoye au client. Jamais de mot de passe ni de hachage (CA-01.5). */
export const PublicUser = z.object({
  id: z.string().min(1),
  email: z.string(),
  ageConfirmedAt: z.string().datetime({ offset: true }),
});
export type PublicUser = z.infer<typeof PublicUser>;

export const SignUpOutput = z.object({ user: PublicUser });

/**
 * POST /api/auth/sign-in/email
 * Idempotence : oui pour l'etat des donnees (ouvre une nouvelle session a chaque succes).
 * Erreurs :
 *  - 400 INVALID_INPUT : corps hors schema.
 *  - 401 INVALID_CREDENTIALS : e-mail inconnu ou mauvais mot de passe, meme message (CA-02.2).
 *  - 429 RATE_LIMITED : 4e tentative depuis une meme IP client dans la fenetre du limiteur,
 *    l'IP etant celle posee par Vercel, jamais un `X-Forwarded-For` forge (CA-02.3, ADR-0005,
 *    D-022). Aucune limite par compte en V1. Fenetre de 15 minutes (D-042).
 */
export const SignInInput = z.object({
  email: Email,
  /** Pas de longueur minimale a la connexion : un refus de forme revelerait la regle. */
  password: z.string().min(1).max(128),
});
export type SignInInput = z.infer<typeof SignInInput>;

export const SignInOutput = z.object({ user: PublicUser });

/**
 * POST /api/auth/sign-out
 * Idempotence : oui (sans session, renvoie 200 sans effet).
 * Effet : invalide la session en base ; l'ancien cookie ne donne plus acces (CA-02.4).
 * Erreurs :
 *  - 400 INVALID_INPUT : corps non JSON (type de contenu autre que `application/json`, D-069) ;
 *    la session reste ouverte.
 */
export const SignOutOutput = z.object({ success: z.literal(true) });

/**
 * Pages protegees (parcours, lecon, quiz) : sans session valide, redirection 307 vers
 * `/connexion` (CA-03.1). Routes de donnees : 401 UNAUTHENTICATED (CA-03.2).
 */
export const PROTECTED_PAGE_REDIRECT = "/connexion";
