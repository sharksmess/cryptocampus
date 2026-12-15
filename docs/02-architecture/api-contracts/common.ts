/**
 * Contrats communs a toutes les routes de cryptocampus.
 *
 * Source de verite des formes d'entree et de sortie (profil nextjs-drizzle-postgres) :
 * les Route Handlers et les tests importent ces schemas ; `contract-guardian` compare
 * chaque tranche a ces fichiers. Toute rupture passe par une nouvelle version du contrat
 * et une ligne au registre des decisions.
 *
 * Isolation (ADR-0001) : aucun schema d'entree ne contient d'identifiant utilisateur.
 * L'utilisateur vient uniquement de la session cote serveur. Les objets d'entree sont
 * en mode `strip` (defaut Zod) : un champ inconnu, `userId` ou `score` compris, est
 * retire avant usage, jamais lu (CA-03.3, CA-09.3).
 */
import { z } from "zod";

/** Identifiant stable defini dans les fichiers de contenu du depot (lecon, question, choix). */
export const contentSlug = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "identifiant de contenu invalide");

/** Roles. Un seul en V1 (PRD, modele de roles). */
export const Role = z.enum(["apprenant"]);
export type Role = z.infer<typeof Role>;

/**
 * Codes d'erreur metier. Le corps d'erreur ne revele jamais l'existence d'une ressource
 * d'un autre utilisateur ni d'un compte (CA-01.3, CA-02.2, regle nextjs.md).
 */
export const ErrorCode = z.enum([
  /** 400 : entree invalide (schema) ou reference de contenu inexistante (CA-09.6). */
  "INVALID_INPUT",
  /** 401 : pas de session valide (CA-03.2). */
  "UNAUTHENTICATED",
  /** 400 : inscription refusee, message identique quel que soit le motif d'existence (CA-01.3). */
  "SIGN_UP_REJECTED",
  /** 401 : identifiants refuses, message identique pour e-mail inconnu ou mauvais mot de passe (CA-02.2). */
  "INVALID_CREDENTIALS",
  /** 429 : limiteur de connexions (CA-02.3) et d'inscriptions (D-051). */
  "RATE_LIMITED",
  /** 500 : erreur inattendue ; aucun detail interne ni secret dans le message. */
  "INTERNAL",
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

/** Corps de toute reponse d'erreur. `message` est en francais, destine a l'apprenant (CA-12.6). */
export const ErrorBody = z.object({
  error: z.object({
    code: ErrorCode,
    message: z.string().min(1),
    /** Champs fautifs, pour INVALID_INPUT seulement ; jamais de valeur saisie renvoyee. */
    fields: z.array(z.string()).optional(),
  }),
});
export type ErrorBody = z.infer<typeof ErrorBody>;

/** Correspondance code d'erreur -> statut HTTP. Unique, importee par les routes et les tests. */
export const errorStatus: Record<ErrorCode, number> = {
  INVALID_INPUT: 400,
  UNAUTHENTICATED: 401,
  SIGN_UP_REJECTED: 400,
  INVALID_CREDENTIALS: 401,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};
