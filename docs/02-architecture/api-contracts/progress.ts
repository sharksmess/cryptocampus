/**
 * US-04 (voir mon parcours), US-09 (faire le quiz d'une lecon).
 *
 * Role minimal : apprenant (session valide). Sans session : 401 UNAUTHENTICATED (CA-03.2).
 * Isolation (ADR-0001) : l'utilisateur est celui de la session ; aucun identifiant
 * utilisateur n'est lu dans l'URL, la query ou le corps (CA-03.3).
 */
import { z } from "zod";
import { contentSlug } from "./common";

/** Etat d'une lecon dans le parcours (CA-04.1). */
export const LessonProgress = z.object({
  lessonSlug: contentSlug,
  title: z.string().min(1),
  /** Ordre conseille, 1 = premiere (D-009, CA-04.1). */
  order: z.number().int().positive(),
  durationMinutes: z.number().int().min(5).max(10),
  status: z.enum(["a-faire", "terminee"]),
  /** Meilleur score au quiz ; null si jamais soumis (affiche « — »). */
  bestScore: z.number().int().nonnegative().nullable(),
  /** Nombre de questions du quiz (H-09 : 5 par defaut). */
  questionCount: z.number().int().positive(),
});
export type LessonProgress = z.infer<typeof LessonProgress>;

/**
 * GET /api/progress
 * Idempotence : oui, lecture seule.
 * Sortie : les lecons du contenu, triees par `order`, fusionnees avec la progression de
 * l'utilisateur de session ; un nouveau compte voit tout « a-faire » (CA-04.3).
 * Erreurs : 401 UNAUTHENTICATED.
 */
export const GetProgressOutput = z.object({
  lessons: z.array(LessonProgress),
});
export type GetProgressOutput = z.infer<typeof GetProgressOutput>;

/** Parametre de route des routes de quiz. */
export const LessonParams = z.object({ lessonSlug: contentSlug });

/**
 * POST /api/lessons/{lessonSlug}/quiz/submissions
 *
 * Entree : une reponse par question du quiz, chacune exactement une fois (CA-09.1).
 * Tout champ inconnu (`score`, `userId`...) est retire par le schema et jamais lu (CA-09.3).
 *
 * Effet : score calcule cote serveur a partir du contenu du depot (CA-09.3) ; la lecon passe
 * « terminee » a la premiere soumission (CA-09.4) ; le meilleur score n'est remplace que
 * par un score strictement superieur, en une ecriture atomique (CA-09.5).
 *
 * Idempotence : oui sur l'etat. Rejouer la meme soumission laisse la progression inchangee
 * (meilleur score = max). Pas de cle d'idempotence : aucun effet cumulatif.
 *
 * Erreurs :
 *  - 400 INVALID_INPUT : corps hors schema ; lecon, question ou choix inexistant dans le
 *    contenu ; question manquante ou en double (CA-09.1, CA-09.6). Progression inchangee.
 *  - 401 UNAUTHENTICATED.
 */
export const SubmitQuizInput = z
  .object({
    answers: z
      .array(
        z.object({
          questionId: contentSlug,
          choiceId: contentSlug,
        }),
      )
      .min(1)
      .max(20),
  })
  .refine(
    (v) => new Set(v.answers.map((a) => a.questionId)).size === v.answers.length,
    { message: "une question a recu plusieurs reponses", path: ["answers"] },
  );
export type SubmitQuizInput = z.infer<typeof SubmitQuizInput>;

/** Correction d'une question, affichee que la reponse soit juste ou fausse (CA-09.2). */
export const QuestionCorrection = z.object({
  questionId: contentSlug,
  chosenChoiceId: contentSlug,
  correctChoiceId: contentSlug,
  isCorrect: z.boolean(),
  explanation: z.string().min(1),
});

export const SubmitQuizOutput = z.object({
  lessonSlug: contentSlug,
  /** Score de cette soumission. */
  score: z.number().int().nonnegative(),
  total: z.number().int().positive(),
  /** Meilleur score enregistre apres cette soumission (>= score). */
  bestScore: z.number().int().nonnegative(),
  status: z.literal("terminee"),
  corrections: z.array(QuestionCorrection),
});
export type SubmitQuizOutput = z.infer<typeof SubmitQuizOutput>;
