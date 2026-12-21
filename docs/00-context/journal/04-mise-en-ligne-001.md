# 04 — Mise en ligne privee de la tranche 001 verifiee

- **Dates** : 2026-12-15 au 2026-12-21
- **Objectif** : prouver sur le domaine de production que la tranche 001 tourne dans la bonne region, reste privee, garde son limiteur et n'utilise qu'un role applicatif sans privilege.

## Ce qui a ete fait
- Gestes humains du runbook `docs/04-runbooks/mise-en-ligne.md` (etapes 1 a 6) : migrations de production, mot de passe et verification du role `cryptocampus_app` sur Neon, projet Vercel, previsualisations desactivees, variables Production, protection d'acces.
- Fusion de la PR #4 par l'humain (commit `c2bb3a3` sur `main`), deploiement de `main` par Vercel, statut Ready.
- Verifications de l'etape 7, faites par l'humain le 2026-12-21 : region `fra1`, acces prive, limiteur, role applicatif, parcours complet. Toutes PASS, consignees dans la fiche de preuves, section « Complements ».
- Runbook precise : lecture de `x-vercel-id` dans les en-tetes de reponse, et compteur du limiteur deja entame par les connexions reussies.

## Decisions
- D-074 : mise en ligne validee ; le resultat `401 429 429 429` du limiteur est retenu comme preuve (humain). Le detail est dans `docs/DECISIONS.md`.

## Preuves
Fiche `docs/04-runbooks/evidence/001.md`, section « Complements », sous-section « Verifications en ligne apres fusion » ; PR #4 ; PR `docs/mise-en-ligne-001`.

## Incidents
- La ligne `x-vercel-id` des en-tetes d'indicateurs precoces est illisible (sans region). Le `429` du limiteur est arrive des le 2e essai, parce que le compteur etait deja entame (FRICTION).

## Etat a la fin
Tranche 001 en ligne et privee sur `https://cryptocampus.vercel.app`, verifiee sur preuves. Constats reportes au backlog inchanges (`DEPLOY_TARGET` declaratif, schema `SessionOutput`, index de purge, style client).

## Etape suivante
Fusion de cette PR `docs/` par l'humain ; puis ouverture de la tranche 002 `lecon-quiz-progression`.
