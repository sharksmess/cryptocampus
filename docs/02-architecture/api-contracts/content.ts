/**
 * Contrat du contenu des lecons (US-05 a US-11). Pas une route : le format des fichiers
 * `content/lessons/<slug>.ts` du depot (ADR-0004). Chaque fichier exporte un objet valide
 * par `Lesson` ; un test du depot charge toutes les lecons et echoue si l'une ne passe pas
 * (CA-11.1), et emet un avertissement si `verifiedAt` a plus d'un an (CA-11.2).
 *
 * Le serveur calcule le score du quiz a partir de ce contenu (CA-09.3) : `correctChoiceId`
 * n'est jamais envoye au client avant la soumission.
 */
import { z } from "zod";
import { contentSlug } from "./common";

/** Organismes admis comme source (CA-11.3). `autre` exige une justification. */
export const SourceKind = z.enum([
  "amf",
  "esma",
  "banque-de-france",
  "documentation-protocole",
  "autre",
]);

export const Source = z
  .object({
    title: z.string().min(1),
    organization: z.string().min(1),
    url: z.string().url().startsWith("https://"),
    kind: SourceKind,
    /** Obligatoire si `kind` = `autre` (CA-11.3). */
    justification: z.string().min(1).optional(),
  })
  .refine((s) => s.kind !== "autre" || s.justification !== undefined, {
    message: "une source hors liste admise doit etre justifiee",
    path: ["justification"],
  });

/** Texte de la mascotte : tutoiement (D-010, CA-05.4). Relu par `content-reviewer`. */
export const MascotLine = z.string().min(1).max(280);

/** Elements interactifs, un par lecon en V1 (D-006). Etat purement local au navigateur. */
export const Interactive = z.discriminatedUnion("kind", [
  /** L1 (US-06) : chaine de blocs a completer ; modifier un bloc invalide les suivants. */
  z.object({
    kind: z.literal("ajoute-un-bloc"),
    initialBlocks: z.array(z.object({ data: z.string().min(1).max(60) })).min(2).max(5),
  }),
  /** L2 (US-07) : phrase de recuperation FICTIVE a remettre dans l'ordre. */
  z.object({
    kind: z.literal("phrase-fictive"),
    /** Mots dans l'ordre juste ; affiches melanges. Jamais issus d'un vrai portefeuille (CA-07.4). */
    words: z.array(z.string().min(1).max(20)).min(6).max(12),
  }),
  /** L3 (US-08) : « arnaque ou pas ? », au moins 5 faux messages ; score non enregistre (H-08). */
  z.object({
    kind: z.literal("arnaque-ou-pas"),
    messages: z
      .array(
        z.object({
          id: contentSlug,
          sender: z.string().min(1),
          body: z.string().min(1),
          isScam: z.boolean(),
          /** Indices expliques apres la reponse (CA-08.2). */
          explanation: z.string().min(1),
        }),
      )
      .min(5),
  }),
]);

export const Screen = z.object({
  id: contentSlug,
  title: z.string().min(1),
  body: z.string().min(1),
  mascot: MascotLine.optional(),
  /** Alternative textuelle de tout visuel porteur de sens (CA-12.3). */
  visualAlt: z.string().min(1).optional(),
  /** Present sur l'ecran qui porte l'element interactif. */
  interactive: Interactive.optional(),
});

export const QuizQuestion = z
  .object({
    id: contentSlug,
    prompt: z.string().min(1),
    choices: z
      .array(z.object({ id: contentSlug, label: z.string().min(1) }))
      .min(2)
      .max(5),
    correctChoiceId: contentSlug,
    explanation: z.string().min(1),
    mascotOnCorrect: MascotLine,
    mascotOnWrong: MascotLine,
  })
  .refine((q) => q.choices.some((c) => c.id === q.correctChoiceId), {
    message: "la bonne reponse doit etre l'un des choix",
    path: ["correctChoiceId"],
  });

export const Lesson = z.object({
  slug: contentSlug,
  title: z.string().min(1),
  order: z.number().int().positive(),
  durationMinutes: z.number().int().min(5).max(10),
  /** Date de verification du contenu, AAAA-MM-JJ (CA-11.1, CA-11.2). */
  verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sources: z.array(Source).min(1),
  screens: z.array(Screen).min(2),
  /** 5 questions par defaut (H-09), ajustable lecon par lecon. */
  quiz: z.array(QuizQuestion).min(3).max(10),
});
export type Lesson = z.infer<typeof Lesson>;

/** Question telle qu'envoyee au client avant soumission : sans bonne reponse ni explication. */
export const PublicQuizQuestion = z.object({
  id: contentSlug,
  prompt: z.string().min(1),
  choices: z.array(z.object({ id: contentSlug, label: z.string().min(1) })),
});
