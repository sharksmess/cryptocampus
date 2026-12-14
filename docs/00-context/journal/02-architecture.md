# 02 — Architecture de la V1, soumise au gate

- **Dates** : 2026-12-14
- **Objectif** : trancher isolation, hebergement, authentification, schema, contrats et decoupage avant la premiere ligne de code.

## Ce qui a ete fait
- Isolation `single-user` et relecture de contenu par un agent dedie, valide par l'humain (ADR-0001, ADR-0002 ; commit `d7fa8e2`).
- Comparatif de trois hebergeurs sur pages officielles (Vercel + Neon, Scalingo, Clever Cloud) ; Vercel + Neon retenu, region `fra1` (ADR-0003 ; commits `1a8dc42`, `0045100`).
- Contrats d'API en schemas Zod et format du contenu en modules TypeScript (ADR-0004 ; commit `fcafe3f`).
- Backlog V1 en 6 tranches et prealables a `release` (commit `89639e6`).
- Authentification : Better-Auth, limiteur par IP stocke en base ; CA-02.3 reformule par IP (ADR-0005 ; commit `a36b483`).
- ERD par `db-architect` : 6 tables, 18 decisions de schema, questions tranchees par l'humain ; identifiants UUIDv7 (ADR-0006 ; commit `9561b7f`).

## Decisions
- D-015, D-016 : isolation `single-user`, relecture de contenu (humain).
- D-017, D-021 : hebergement Vercel + Neon, region `fra1` (humain).
- D-018 a D-020 : format du contenu, contrats d'API, backlog (orchestrateur).
- D-022 : limiteur par IP seule, limite par compte ecartee en V1 et reportee avant `release` (humain) ; D-023 : authentification (orchestrateur).
- D-024 a D-041 : decisions de schema E-01 a E-18 (db-architect).
- D-042 a D-045 : fenetre de 15 min, sessions sans IP ni navigateur, progression gardee quand le contenu change, purge a la connexion (24 h pour le limiteur, 30 jours pour les sessions) (humain).

## Preuves
`docs/02-architecture/` (ADR-0001 a ADR-0006, ERD, `api-contracts/`), `docs/03-slices/000-backlog.md`, PR `docs/cadrage`.

## Incidents
- Ordre de travail : la consigne « limiteur par compte » transmise a `db-architect` avant la decision humaine D-022 a produit une premiere version de l'ERD a reprendre. Lecon : ne pas transmettre a un sous-agent une hypothese sur un point que l'humain n'a pas encore tranche.
- Le CA-02.3 du PRD approuve a ete reformule apres l'approbation (D-022) ; la formulation initiale reste visible dans le PRD.
- Prix de Scalingo et Clever Cloud illisibles sur leurs pages officielles : comparatif fait sans eux.

## Etat a la fin
Architecture approuvee par l'humain le 2026-12-14 (D-046) ; `stack.json` gele a cette date. Approbation versionnee dans la PR `docs/gate-architecture`. Aucune ligne de code.

## Etape suivante
Ouverture de la tranche 001 `compte-mise-en-ligne`, sur instruction de l'humain.
