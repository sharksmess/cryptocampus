# ADR-0004 — Contenu des lecons : modules TypeScript valides par Zod, sans dependance de rendu

- **Statut** : accepte (decision de l'orchestrateur, D-018 ; choix d'outillage qui n'engage pas le produit)
- **Date** : 2026-12-14
- **Phase** : 2 (architecture)

## Contexte
Le contenu vit dans le depot, relu comme du code (note de cadrage section 4, PRD). Le serveur doit calculer le score du quiz a partir du contenu (CA-09.3) ; un controle automatique doit refuser une lecon sans source ni date (CA-11.1) ; `content-reviewer` (ADR-0002) doit pouvoir lire chaque lecon d'un bloc. Aucune dependance nouvelle sans ADR.

## Options envisagees
### Option A — Modules TypeScript `content/lessons/<slug>.ts`, valides par le schema `Lesson` (`api-contracts/content.ts`)
Aucune dependance de plus (Zod sert deja aux contrats). Typage a l'ecriture, validation a l'execution et dans un test du depot. Texte en chaines : mise en forme limitee (paragraphes, listes simples rendus par nos composants).
### Option B — MDX
Mise en forme riche et composants dans le texte. Cout : dependance et chaine de compilation (ADR), contenu et code meles, extraction du quiz pour le calcul serveur plus fragile.
### Option C — JSON ou YAML
Lisible, mais YAML exige une dependance ; JSON n'a pas de commentaires ni de typage a l'ecriture.

## Decision
**Option A.** Critere : zero dependance, une seule source typee pour le rendu et le calcul du score, validation mecanique de CA-11.1 et CA-11.2.

## Consequences acceptees
- La mise en forme du texte est pauvre (pas de gras ni de lien dans une phrase sans convention maison). Si une lecon en a besoin, une convention minimale est decidee dans sa tranche, ou cet ADR est rouvert pour MDX.
- Modifier une virgule d'une lecon est une PR, avec relecture de contenu (ADR-0002). C'est voulu.
- Les reponses justes sont dans le bundle serveur : le code client ne doit importer que des projections publiques (`PublicQuizQuestion`), jamais le module de contenu complet. Un test le verifie dans la tranche qui livre le quiz.

## Signal de reexamen
Une lecon qui a besoin de mise en forme riche, ou une demande de redaction du contenu par une personne qui ne code pas.
