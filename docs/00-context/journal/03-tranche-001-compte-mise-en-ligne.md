# 03 — Tranche 001 `compte-mise-en-ligne` : compte, connexion, mise en ligne preparee

- **Dates** : 2026-12-14 au 2026-12-15
- **Objectif** : qu'un adulte cree son compte, se connecte et se deconnecte, que les pages protegees le redirigent sans session, et que la mise en ligne Vercel + Neon soit prete, sans secret dans le depot.

## Ce qui a ete fait
- Tests AC1 a AC14 ecrits avant le code (`9a8188f`), puis implementation couche par couche : outillage (`043c9f5`, `3632a71`, `ef94aca`), migration (`45fe9eb`), acces donnees (`df8488e`), Better-Auth et route enveloppe (`a434bfa`), API et garde (`3cb14e3`), pages (`f898db6`), procedure de mise en ligne et script de migration de production (`c681c97`).
- Deux tests corriges dans leur etat initial (limiteur non remis a zero), sans assertion modifiee (`b66e563`, D-062).
- Premier passage des relecteurs : audit de securite FAIL (M-1). Correctifs : previsualisations Vercel desactivees (`152fd47`), refus des corps non JSON et tests d'origine croisee (`425cb35`), session fixe de 7 jours (`aab923b`), journal Better-Auth sans e-mail et panne en `INTERNAL` (`74eb58a`), preuves directes d'AC13 et AC10 (`e7a9ab6`), ERD et contrats alignes (`7b4be9e`).
- Deuxieme passage : trois PASS. Correctifs N-1, N-2 et suggestions (`3295bf4` a `034b6c8`). Troisieme passage sur le delta : PASS.

## Decisions
- D-047 a D-053 : conduite de la tranche avec l'humain, comptes Vercel et Neon, contrat et perimetre, refus d'inscription generique et limite par IP, migrations de production depuis le poste, adresses des pages (humain, avant les tests).
- D-054 : licence MPL-2.0 de `@axe-core/playwright` acceptee pour les tests seulement (humain).
- D-055 a D-061 : dependances, route enveloppe a liste blanche, validation avant limiteur, journal, migrations, variables de CI (implementeur).
- D-064 : previsualisations Vercel desactivees, variables pour Production seulement (humain) ; D-068 : double barriere (implementeur).
- D-065 : origine croisee et non-JSON corriges dans la tranche (humain) ; D-069 (implementeur).
- D-066 : session fixe de 7 jours, remplace D-057 (humain).
- D-062, D-067, D-072, D-073 : correctif des tests, traitement des constats, reprise apres interruption (orchestrateur) ; D-070, D-071 (implementeur).
- Le detail est dans `docs/DECISIONS.md`.

## Preuves
Fiche `docs/04-runbooks/evidence/001.md` (produite par `scripts/close-slice.sh`) ; rapports `docs/04-runbooks/audits/audit-001.md`, `contracts-001.md`, `review-001.md` ; suite complete `.logs/test-full-6.log` (Vitest 163/163, Playwright 21/21) ; PR de la branche `slice/001-compte-mise-en-ligne`.

## Incidents
- Deux tests ecrits avant l'implementation supposaient le limiteur vide (FRICTION, D-062).
- Interruption de session (credits epuises) ; a la reprise, deux passes d'implementation ont tourne en parallele (FRICTION, D-072).
- `python` absent du poste (FRICTION).

## Etat a la fin
Tranche close sur preuves, PR ouverte, fusion a decider par l'humain. Pas encore en ligne : les gestes humains du runbook (Vercel, Neon, migrations de production, verifications) restent a faire. Constats reportes au backlog : `DEPLOY_TARGET` declaratif (audit m-1), schema `SessionOutput`, index de purge, style client.

## Etape suivante
Gestes humains de mise en ligne et fusion de la PR par l'humain ; puis ouverture de la tranche 002 `lecon-quiz-progression`.
