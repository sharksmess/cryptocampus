# 01 — PRD de la V1 redige et approuve

- **Dates** : 2026-12-14
- **Objectif** : fixer ce que la premiere version fait et ne fait pas, avant toute architecture.

## Ce qui a ete fait
- PRD V1 redige depuis la note de cadrage et les reponses de l'humain : 3 lecons interactives avec quiz, compte obligatoire, progression, mise en ligne privee des la tranche 001 (commit `1d3d681`).
- Hypotheses H-01 a H-10 soumises a l'humain : mot de passe porte a 12 caracteres, les autres validees (commit `d47029f`).
- Gate PRD pose par l'humain, approbation versionnee (commit `27e208a`).

## Decisions
- D-006 a D-010 : perimetre (3 lecons), compte obligatoire, public 18+, regles de progression, mascotte et tutoiement (humain).
- D-011 : hypotheses H-01 a H-10 (orchestrateur) ; D-012 : mot de passe de 12 caracteres (humain) ; D-013 : H-02 a H-10 validees (humain).
- D-014 : gate PRD approuve (humain).

## Preuves
`docs/01-product/PRD.md`, `.gates/01-prd.approved`, commits ci-dessus ; livres dans la PR `docs/cadrage` avec l'architecture.

## Incidents
Le hook `block-dangerous` refuse toute commande qui mentionne `.gates` avec une redirection : l'approbation se versionne par un `git add` seul, sans autre commande enchainee. Comportement voulu, sans contournement.

## Etat a la fin
PRD approuve ; phase 2 ouverte.

## Etape suivante
Architecture (entree 02).
