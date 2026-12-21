# Journal des frictions

Une ligne **des que quelque chose grince**, pas en fin de projet. Une friction
notee trois jours plus tard a perdu son contexte et la solution qu'on avait en
tete sur le moment. C'est la matiere premiere de `/retro`.

Ce qui merite une entree : un hook qui bloque a tort, une skill dont les
instructions sont ambigues, une etape qu'il a fallu faire a la main, un agent
qui a derive, un gabarit incomplet, une decision qu'on a du reprendre.

| Date | Ou | Ce qui s'est passe | Contournement | Se reproduira ? |
|---|---|---|---|---|
| 2026-12-14 | architecture, delegation a `db-architect` | L'orchestrateur a transmis au sous-agent une cle « par compte » pour le limiteur avant que l'humain tranche (D-022 : IP seule) ; premiere version de l'ERD a reprendre | Message correctif au sous-agent, ERD revise | peut-etre : ne transmettre a un sous-agent que des points tranches, marquer les autres « a trancher » |
| 2026-12-14 | hook `block-dangerous`, versionnement du gate PRD | Commande qui enchainait une ecriture redirigee et `git add .gates/...` refusee ; puis une ecriture d'ERD par heredoc refusee parce que son texte citait la commande d'approbation du gate | `git add` seul ; edition par l'outil d'edition plutot que par le shell | oui : le hook filtre le texte de la commande, pas l'intention ; ecrire la doc avec l'outil d'edition |
| 2026-12-14 | `.claude/skills/architect` | La skill reference `references/stacks/<profile>.md`, absent du projet (seulement dans `C:\dev\saas-factory`) | Lecture dans le depot de l'usine | oui, a remonter a l'usine (copier la reference du profil a l'installation) |
| 2026-12-14 | `gates.ps1`, gel du socle | Le gate d'architecture reecrit tout `stack.json` via `ConvertTo-Json` (indentation a 4 espaces, alignements, `test` eclate sur plusieurs lignes) : un diff de 15 lignes pour un seul champ change (`frozenAt`) | Aucun : la remise en forme est refusee par le hook `gate-check` (fichier gele), `stack.json` est versionne tel que le gate l'a ecrit | oui, a remonter a l'usine (modifier seulement la ligne `frozenAt`) |
| 2026-12-14 | pre-commit gitleaks, tests 001 | `generic-api-key` sur un mot de passe litteral ecrit par `test-writer` (`newPassword: "mot-de-passe-…"`) : commit des tests refuse | Valeur remplacee par le generateur `passwordOfLength` ; aucune exception gitleaks | oui : `test-writer` doit generer les mots de passe de test, jamais les ecrire en dur (a remonter a l'usine) |
| 2026-12-14 | tests 001, limiteur | Deux tests (AC3 concurrence, AC6 inscriptions) supposaient le limiteur d'inscription vide sans le remettre a zero ; ecrits avant toute implementation, ils n'avaient jamais tourne. L'implementeur s'est arrete sans toucher aux tests (134/136) | Correctif d'etat initial par `test-writer` (b66e563, D-062), aucune assertion modifiee | oui : un test qui depend d'un etat partage (limiteur, compteur) le pose lui-meme en tete, sans compter sur l'ordre des tests (a remonter a l'usine) |
| 2026-12-15 | outillage, `tests/` | Aucun formateur dans le projet et ESLint ne couvre que `apps/web` : rien ne controle la mise en forme ni le lint de `tests/` (defaut releve a la main, relecture 001 S-6 et S-B) | Correction a la main | oui, a remonter a l'usine (etendre le lint a `tests/`, ou ajouter un formateur par ADR) |
| 2026-12-15 | orchestration, reprise de la tranche 001 | Apres une interruption (credits epuises), l'orchestrateur a lance une nouvelle passe de correctifs alors que l'ancienne, relancee par message, tournait encore : deux implementeurs ont ecrit les memes fichiers et la suite a pu tourner deux fois sur la base partagee | Ancienne passe arretee par l'humain ; la nouvelle a relu en entier les fichiers non committes avant tout commit (D-072) | oui : avant de relancer un sous-agent, verifier qu'aucun autre ne tourne sur la tranche (et l'arreter), pas seulement `git status` |
| 2026-12-14 | orchestration, outillage | `python` absent du poste (alias Microsoft Store) : une edition de documentation par script a echoue | Outil d'edition | oui : ne pas supposer Python sur le poste Windows |
| 2026-12-21 | verifications en ligne 001, runbook `mise-en-ligne.md` etape 7 | Region : la ligne `x-vercel-id` des en-tetes d'indicateurs precoces est opaque, sans region, et seule celle des en-tetes de reponse se lit. Limiteur : `429` des le 2e essai, parce que le compteur contenait deja les connexions reussies de la verification du parcours | Lecture des en-tetes de reponse ; resultat du limiteur interprete et accepte par l'humain (D-074) ; runbook precise | oui pour toute mise en ligne : le gabarit de runbook de l'usine devrait le dire (a remonter a l'usine) |

<!-- Exemple :
| 2026-09-18 | /slice 012 | Le perimetre ne couvrait pas apps/web/lib/auth.ts, l'implementeur s'est bloque | Elargi le scope a la main | oui, /slice doit inclure les fichiers partages touches par une route |
-->
