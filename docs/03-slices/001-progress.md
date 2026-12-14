# 001 — journal d'avancement

Tenu par l'implementeur apres **chaque commit**. C'est ce fichier, pas la conversation, qui permet de reprendre apres une interruption.

## Etat
- Statut : tests ecrits (jamais executes : aucune application ni dependance)
- Branche : slice/001-compte-mise-en-ligne
- Dernier commit : `9a8188f` test(slice-001): ecrire les tests des criteres AC1 a AC14
- Prochaine etape : l'humain complete `.env.test.local` d'apres `.env.test.example` (geste humain) ; puis `/saas-factory:implement`.

## Attendus des tests pour l'implementation (rapport de `test-writer`)
- Modules : `apps/web/src/lib/uuidv7.ts` (`uuidv7(): string`) ; `apps/web/src/lib/env.ts` (`ServerEnv`, `ServerEnvResult`, `parseServerEnv(source)`, `loadServerEnv(source?)` qui leve une `Error` nommant la variable, jamais sa valeur ; `DEPLOY_TARGET` dans `vercel` | `test-proxy`, `vercel` exige `VERCEL=1`).
- Contrats importes depuis `docs/02-architecture/api-contracts/` : `zod` doit s'y resoudre (dependance racine ou alias).
- `vitest.config.ts` : `globalSetup` = usine puis `tests/support/proxy-global-setup.ts` ; `fileParallelism: false` ; `include: ["tests/**/*.test.ts"]`.
- `playwright.config.ts` : `testDir: "tests/e2e"`, `workers: 1`, `globalSetup: "./tests/e2e/global-setup.ts"` (base, serveur, mandataire), aucun `webServer`. Projet en ESM (`"type": "module"`). Chromium.
- Mandataire de test : `TEST_PROXY_PORT` facultatif (defaut : port de `TEST_APP_BASE_URL` + 1) ; il reecrit Host, Origin, Referer et Location.
- Interface : libelles « E-mail » et « Mot de passe », une seule case a cocher sur `/inscription`, boutons « Creer… / S'inscrire », « Se connecter », « Se deconnecter » ; avertissement contenant « conseil en investissement » et « tout le capital » ; erreurs dans `role="alert"`.
- Corps d'inscription et de connexion stricts : `{ user: { id, email, ageConfirmedAt } }` seul, le `token` natif de Better-Auth retire.

## Couches
- [ ] Migration
- [ ] Acces donnees
- [ ] Logique metier
- [ ] API
- [ ] UI
- [ ] Suite complete verte + `pnpm run check`

## Blocages

## Decisions
- Activation differee : `.gates/current-slice` n'est ecrit qu'apres validation du contrat par l'humain, parce qu'une fois la tranche active son perimetre est gele (`gate-check.sh`) et ne pourrait plus suivre une correction du contrat. Ecart assume au rituel de `/slice`, qui active avant les tests (D-049).
- Vercel Authentication « All Deployments » : disponible sur l'offre Hobby d'apres https://vercel.com/docs/deployment-protection (mise a jour le 2026-09-15, lue le 2026-12-14) ; « Standard Protection » ne protege pas les domaines de production. L'arret prevu par la consigne pour ce cas n'a pas lieu d'etre.
- Tests (hypotheses de `test-writer`, retenues par l'orchestrateur, sans effet produit) :
  - toute la suite HTTP passe par le mandataire (une requete sans IP est refusee, AC6) ; les helpers POST vident `rate_limits` avant chaque appel, sauf dans les tests du limiteur ; seuls les tests « sans IP » visent le serveur directement ;
  - requete sans IP : le limiteur « ferme » par une cle commune ou un refus (ADR-0005) ; le test exige au plus tard la 4e tentative en 429 `RATE_LIMITED`, jamais de 5xx, aucun compte cree ;
  - le `token` de session n'apparait pas dans le corps JSON d'inscription ni de connexion (il reste dans le cookie `HttpOnly`) : les sorties respectent `SignUpOutput` / `SignInOutput` sans champ en plus ;
  - routes Better-Auth hors V1 (`update-user`, `change-email`, `change-password`, etc.) : prouvees sans effet sur un autre compte et jamais en 5xx ; leur liste exacte (desactivees ou neutralisees) sera consignee a l'implementation ;
  - AC10 « visible sans action » : avertissement visible, ni replie (`<details>`), ni cache (`hidden`, `aria-hidden`) ; pas d'exigence de position dans le premier ecran ;
  - parties d'AC14 hors suite : gitleaks et build de CI avec `ci/build.env`, prouves par la CI et la fiche de preuves.
- Faux positif gitleaks sur un mot de passe litteral de test : remplace par le generateur `passwordOfLength`, sans exception ajoutee a gitleaks.
