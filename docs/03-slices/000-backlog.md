# Backlog des tranches — V1

Etabli a l'architecture le 2026-12-14 (D-020). Ordre : dependance technique, puis risque decroissant. Chaque tranche traverse toutes les couches pour une capacite complete, tient en une session, et part en ligne a sa fusion (US-13). Les fiches detaillees (`NNN-nom.md`, gabarit `docs/templates/SLICE.md`) sont ecrites a l'ouverture de chaque tranche par `/slice`.

Exigences transverses, verifiees dans **chaque** tranche qui touche une page : avertissement (US-10), accessibilite et 360 px (US-12), francais accentue (CA-12.6), isolation a deux comptes (ADR-0001) des qu'une donnee personnelle est lue ou ecrite.

| # | Tranche | Capacite | US / CA couverts | Risque principal traite | Depend de |
|---|---|---|---|---|---|
| 001 | `compte-mise-en-ligne` | Un adulte cree son compte (case 18+ horodatee), se connecte, se deconnecte ; les pages protegees le redirigent sans session ; le site tourne en prive sur Vercel + Neon (UE), deploye a chaque fusion | US-01, US-02 (limiteur CA-02.3 par IP, stocke en base, ADR-0005), US-03.1, US-03.2, US-13 ; page d'accueil et parcours vide avec avertissement | **Mise en ligne jamais faite par l'usine** ; limiteur et IP client (lecon Signet D-169) ; migrations en production | aucune |
| 002 | `lecon-quiz-progression` | L'apprenant ouvre L1 (texte, sources, date), passe son quiz, voit la correction, et retrouve sur son parcours « terminee » et son meilleur score | US-04, US-05 (hors mascotte), US-09, US-10, US-11 ; CA-03.3 ; contenu L1 sans element interactif ; controle du contenu (CA-11.1, CA-11.2) ; agent `content-reviewer` et premier verdict (ADR-0002) | Score calcule cote serveur et meilleur score atomique ; reponses justes jamais exposees au client ; premiere relecture de contenu | 001 |
| 003 | `mascotte` | La mascotte originale guide et commente, en tutoyant, sur les ecrans de lecon, le quiz et les elements interactifs | US-05.4, H-10 : proposition de nom, apparence et personnalite soumise a l'humain avant implementation | Ressemblance avec un personnage existant ; coherence du ton | 002 |
| 004 | `l1-ajoute-un-bloc` | L'apprenant ajoute un bloc a la chaine et voit qu'un bloc modifie invalide les suivants | US-06, US-12.2 (animations reduites), US-12.3 | **Interactivite sur mesure** accessible au clavier (PRD risque 3) ; premier element, il fixe le modele des deux suivants | 002 (003 si la mascotte commente l'element) |
| 005 | `l2-portefeuilles-et-cles` | L'apprenant suit L2 et remet dans l'ordre une phrase de recuperation fictive, puis passe son quiz | US-07, contenu L2 + quiz + verdict de relecture | Message de securite juste (« ne jamais saisir une vraie phrase ») ; glisser-deposer accessible | 004 |
| 006 | `l3-arnaques` | L'apprenant suit L3, joue a « arnaque ou pas ? » sur au moins 5 faux messages, puis passe son quiz | US-08, contenu L3 + quiz + verdict de relecture ; score de l'element non enregistre (H-08) | **Requalification en conseil** et faux messages ressemblant a une marque reelle (PRD risque 1, CA-08.4) | 004 |

Six tranches, dans la fourchette usuelle d'un MVP (4 a 6).

## Hors V1, prealables a la porte `release` (ouverture au public)
Tranches a ajouter et ordonner par l'humain avant `release` (PRD hors-perimetre, H-03, ADR-0003) : reinitialisation de mot de passe et service d'envoi d'e-mails (ADR), suppression de compte en libre-service, politique de confidentialite et mentions legales (dont hebergeur americain, ADR-0003), en-tetes de securite, reverification des conditions Vercel Hobby (usage non commercial) et passage en Pro si besoin, mesure du demarrage a froid de Neon face a l'objectif de 500 ms p95, relecture humaine des regles de la note de cadrage section 2 et avis juridique si doute, **decision humaine sur une limite de connexion par compte** (option 3 de Signet, ecartee en V1 par D-022 : un tiers qui connait un e-mail pourrait bloquer ce compte ; ADR-0005).

## Notes de decoupage
- **001 en premier** : c'est la plus risquee (mise en ligne, limiteur, deploiement) et tout le reste en depend. Le parcours y est une page vide qui n'affiche que l'avertissement : pas de lecon. Elle porte aussi : les tables Better-Auth et `rate_limits` de l'ERD, le role `cryptocampus_app` cree en SQL sur Neon (D-038), le generateur UUIDv7 (ADR-0006), le mandataire de test qui ecrase `X-Forwarded-For` (ADR-0005), la purge a la connexion (D-045), les sessions sans IP ni navigateur (D-043), la liste des tables exemptees de RLS pour `tests/_factory/db-catalog.test.ts` (ADR-0001), et la verification de la region `fra1` a la premiere mise en ligne (D-021).
- **002 avant la mascotte** : le moteur de lecon et le calcul de score portent plus de risque que la mascotte ; CA-05.4 est donc couvert par 003, qui branche la mascotte sur le moteur existant. 002 n'affiche aucun emplacement factice de mascotte.
- **L1 coupee en deux (002 et 004)** : le texte et le quiz de L1 servent a eprouver le moteur sans attendre l'element interactif, le plus couteux de la V1.
- **005 et 006 sont independantes** l'une de l'autre ; l'humain peut inverser leur ordre.

## Constats de relecture reportes (tranche 001)
Constats MINEUR et SUGGESTION des relecteurs de la tranche 001, non traites dans la tranche (rapports dans `docs/04-runbooks/audits/*-001.md`).
- **`DEPLOY_TARGET` declaratif** (audit m-1, relecture S-3) : la valeur `test-proxy` n'a aucun effet ; la rattacher a une condition verifiable (refus si `VERCEL` est pose) ou corriger ADR-0005 pour ne pas promettre un garde-fou.
- **Contrat `GET /api/auth/get-session`** (contrats, ecart 2) : ajouter un schema `SessionOutput` a `docs/02-architecture/api-contracts/auth.ts` avant qu'un client le consomme.
- **Lectures de session et purge** (relecture S-1) : `/parcours` lit la session trois fois ; la purge filtre `rate_limits.last_request` et `sessions.expires_at` sans index. Negligeable en V1, a noter dans l'ERD ou a indexer si la volumetrie grandit.
- **Style client** (relecture S-2) : `SignOutButton.tsx` leve une erreur pour un statut non 2xx attendu ; `components/fields.ts` relit `ErrorBody` a la main au lieu du schema des contrats.
- **`closeDb()` et singleton d'authentification** (relecture 001, 3e passage, S-A) : `closeDb()` laisse `getAuth()` sur un pool ferme ; reserver l'appel a la fin d'un fichier de test (commentaire) ou remettre aussi l'instance d'auth a zero.
- **Appel de `signUpRefusalCode` par la route** (relecture 001, 3e passage, S-C) : seule la regle de traduction est testee, pas son appel ; a couvrir si une panne de base devient simulable de bout en bout (D-070).
- **Commentaire de `restoreServerEnv`** (relecture 001, 3e passage, S-D) : preciser « restaure les variables serveur posees ».
