# 001 — journal d'avancement

Tenu par l'implementeur apres **chaque commit**. C'est ce fichier, pas la conversation, qui permet de reprendre apres une interruption.

## Etat
- Statut : implementation faite ; **bloquee** sur deux tests a corriger par `test-writer` (voir Blocages)
- Branche : slice/001-compte-mise-en-ligne
- Dernier commit : voir `git log --oneline origin/main..HEAD` (commit du journal apres `ef94aca`)
- Prochaine etape : correction des deux tests AC3/AC6 par `test-writer` (validation humaine), puis `pnpm test` complet (Vitest puis Playwright) ; decision humaine sur la licence MPL-2.0 (ADR-0007) ; relecteurs, cloture.

## Attendus des tests pour l'implementation (rapport de `test-writer`)
- Modules : `apps/web/src/lib/uuidv7.ts` (`uuidv7(): string`) ; `apps/web/src/lib/env.ts` (`ServerEnv`, `ServerEnvResult`, `parseServerEnv(source)`, `loadServerEnv(source?)` qui leve une `Error` nommant la variable, jamais sa valeur ; `DEPLOY_TARGET` dans `vercel` | `test-proxy`, `vercel` exige `VERCEL=1`).
- Contrats importes depuis `docs/02-architecture/api-contracts/` : `zod` doit s'y resoudre (dependance racine ou alias).
- `vitest.config.ts` : `globalSetup` = usine puis `tests/support/proxy-global-setup.ts` ; `fileParallelism: false` ; `include: ["tests/**/*.test.ts"]`.
- `playwright.config.ts` : `testDir: "tests/e2e"`, `workers: 1`, `globalSetup: "./tests/e2e/global-setup.ts"` (base, serveur, mandataire), aucun `webServer`. Projet en ESM (`"type": "module"`). Chromium.
- Mandataire de test : `TEST_PROXY_PORT` facultatif (defaut : port de `TEST_APP_BASE_URL` + 1) ; il reecrit Host, Origin, Referer et Location.
- Interface : libelles « E-mail » et « Mot de passe », une seule case a cocher sur `/inscription`, boutons « Creer… / S'inscrire », « Se connecter », « Se deconnecter » ; avertissement contenant « conseil en investissement » et « tout le capital » ; erreurs dans `role="alert"`.
- Corps d'inscription et de connexion stricts : `{ user: { id, email, ageConfirmedAt } }` seul, le `token` natif de Better-Auth retire.

## Couches
- [x] Outillage : echafaudage `043c9f5`, configurations `3632a71`, dependances et ADR-0007 `ef94aca`
- [x] Migration : `45fe9eb` (schema, `0000` generee, `0001` role et droits, UUIDv7, ERD)
- [x] Acces donnees : `df8488e` (client `cryptocampus_app`, lecture `age_declared_at`, purge ; schema d'environnement)
- [x] Logique metier : `a434bfa` (Better-Auth, route enveloppe, session)
- [x] API : `3cb14e3` (`/api/auth/[...all]`, `proxy.ts`)
- [x] UI : `f898db6` (quatre pages, formulaires, avertissement)
- [x] Mise en ligne : `c681c97` (`scripts/db-migrate-prod.ps1`, `docs/04-runbooks/mise-en-ligne.md`)
- [ ] Suite complete verte + `pnpm run check` : check vert ; Vitest 134/136 (2 tests en defaut, Blocages) ; Playwright 20/20 ; build de CI (`ci/build.env`) vert ; `pnpm audit --prod --audit-level=moderate` propre

Logs : `.logs/check-2.log`, `.logs/test-full-1.log` (Vitest, `pnpm test` s'arrete avant Playwright), `.logs/test-e2e-1.log` (Playwright seul), `.logs/ci-build.log`, `.logs/audit.log`.

## Blocages
- **Deux tests supposent un limiteur d'inscription vide sans le vider** (a corriger par `test-writer`, l'implementeur ne modifie aucun test) :
  - `tests/auth/sign-up.test.ts`, « AC3 — trois inscriptions concurrentes » : les trois requetes portent `{ resetLimiter: false }`, alors que le commentaire dit « Remise a zero une seule fois avant la rafale ». Aucune remise a zero n'a donc lieu : le test precedent (AC3 casse) laisse le compteur `/sign-up/email` a 1 (sa derniere requete vide puis compte). La rafale fait 2, 3, puis 429 : resultat observe 200 + `SIGN_UP_REJECTED` + `RATE_LIMITED`. Correction suggeree : `await resetRateLimits()` avant le `Promise.all`.
  - `tests/auth/rate-limit.test.ts`, « AC6 — 3 inscriptions passent, la 4e recoit 429 » : tous les appels sont `NO_RESET` ; le test precedent (« la cle du limiteur ») a fait un `signUp` (compteur d'inscription a 1). La 3e inscription recoit donc 429 (ligne 47). Correction suggeree : remise a zero en tete du test (ou `resetLimiter: true` sur le premier appel). Le test voisin « meme regle pour l'inscription : fenetre ecoulee » ne passe que par effet de bord : le test qui le precede recule les horodatages de 30 minutes, et Better-Auth supprime alors les lignes plus vieilles que 15 minutes, dont le compteur d'inscription ; il gagnerait la meme remise a zero explicite.
  Aucune implementation conforme ne peut les satisfaire : D-051 exige que toute inscription compte, refusee ou reussie. Les autres tests passent ; Playwright (20/20) n'est pas lance par `pnpm test` tant que Vitest echoue (`vitest run && playwright test`).

## Decisions de l'implementeur (tranche 001)
- **Route enveloppe** plutot que `hooks.before` de Better-Auth (le contrat `auth.ts` admet les deux) : `apps/web/src/lib/auth-route.ts` valide l'entree par `SignUpInput` / `SignInInput` avant Better-Auth, ne lui transmet qu'un corps reconstruit (`{ name: "", email, password, ageDeclared: true }` ; `{ email, password }`), et reecrit chaque reponse (`{ user: PublicUser }`, `{ success: true }`, `ErrorBody`). Raison : controle total du corps de sortie (jeton retire) et des codes, sans dependre de la semantique interne des hooks. Ecarte : hooks `before`/`after` (reecriture de la reponse native plus fragile d'une version a l'autre).
- **Routes Better-Auth hors V1** : la route enveloppe est une **liste blanche** (`POST /sign-up/email`, `POST /sign-in/email`, `POST /sign-out`, `GET /get-session`) ; tout autre chemin ou methode sous `/api/auth/*` renvoie **404 sans corps**. En defense en profondeur, `disabledPaths` desactive dans Better-Auth 1.7.30 : `/account-info`, `/callback/:id`, `/change-email`, `/change-password`, `/delete-user`, `/delete-user/callback`, `/error`, `/get-access-token`, `/link-social`, `/list-accounts`, `/list-sessions`, `/ok`, `/refresh-token`, `/request-password-reset`, `/reset-password`, `/reset-password/:token`, `/revoke-other-sessions`, `/revoke-session`, `/revoke-sessions`, `/send-verification-email`, `/sign-in/social`, `/unlink-account`, `/update-session`, `/update-user`, `/verify-email`, `/verify-password` (releve dans `better-auth/dist/api/routes`). `/set-password` n'est pas une route HTTP dans cette version (404 par la liste blanche).
- **`get-session`** renvoie `{ user: { id, email }, session: { expiresAt } }` ou `null` : ni jeton, ni IP, ni navigateur, ni nom (le contrat ne fixe pas cette forme ; AC4 interdit toute cle `token` dans une reponse).
- **Erreurs non prevues par `ErrorCode`** : un refus Better-Auth en 4xx autre que ceux du contrat (403 du controle d'origine, par exemple) devient `400 INVALID_INPUT` ; un 5xx devient `500 INTERNAL` ; jamais de detail interne. Inscription : `422` ou codes `USER_ALREADY_EXISTS*` / `FAILED_TO_CREATE_USER` (course sur l'index unique) -> `SIGN_UP_REJECTED`.
- **Message de refus d'inscription** (D-051) servi accentue par l'API : « Inscription impossible avec ces informations. Si tu as déjà un compte, connecte-toi. » ; l'interface affiche le message de l'API. Messages `INVALID_INPUT` generiques en francais, champs nommes (`email`, `password`, `ageConfirmed`) sans valeur ; corps non JSON : `INVALID_INPUT` sans `fields`.
- **Validation avant limiteur** : un corps hors schema est refuse sans atteindre Better-Auth, donc sans compter dans le limiteur. Raison : aucune requete en base pour une entree invalide ; l'enumeration (D-051) passe forcement par des corps valides, qui comptent. Ecarte : limiteur avant validation (ecriture en base pour chaque requete malformee).
- **Requete sans IP** : Better-Auth 1.7.30 ne saute plus le limiteur ; il utilise une cle commune `no-trusted-ip|<chemin>` (constate dans `api/rate-limiter`, prouve par AC6 « sans IP »). Aucun hook supplementaire n'est donc ecrit (le contrat en prevoyait un pour une version qui sautait le limiteur).
- **Limiteur atomique** : en 1.7.30, le stockage en base consomme par increment conditionnel (`incrementOne`) ; la limite « compteur non atomique » de l'ERD ne vaut plus (ERD, ecarts).
- **Adaptateur en `transaction: true`** : utilisateur et compte `credential` crees ensemble ; une inscription concurrente perd sur l'index unique et recoit `SIGN_UP_REJECTED`. Ecarte : sans transaction (utilisateur orphelin possible si la creation du compte echoue).
- **Purge (D-045)** : dans la route enveloppe, apres une connexion reussie, avant la reponse (`apps/web/src/db/account.ts`). Un echec de purge est journalise (nom de l'erreur seulement) et ne refuse pas la connexion ; elle est rejouee a la suivante.
- **Journal de Better-Auth au niveau `warn`** : au niveau `info`, Better-Auth ecrit l'e-mail d'une inscription en double. Telemetrie Better-Auth desactivee.
- **Duree de session** (D-066, remplace D-057) : 7 jours **fixes** a compter de la connexion, jamais prolongee a l'usage. `session: { expiresIn: 7 jours, disableSessionRefresh: true }` dans `auth.ts` (couvre `/api/auth/get-session` comme les lectures serveur), et `query: { disableRefresh: true }` dans `session.ts` (lectures de `proxy.ts`, du gabarit et de `/parcours`), releve dans `better-auth/dist/api/routes/session.mjs` (1.7.30). Avant ce correctif, une lecture serveur prolongeait la ligne en base sans que le cookie suive (relecture A-2). Test : `tests/auth/session-duration.test.ts`.
- **Garde de `/parcours`** : `apps/web/src/proxy.ts` (convention Next 16, ex-`middleware.ts`) verifie la session **en base** et redirige en 307 ; la page refait le controle (`redirect`). Le gabarit lit aussi la session pour afficher « Se déconnecter » ou les liens de connexion.
- **Validation de l'environnement au demarrage** : `next.config.ts` appelle `loadServerEnv()` (build, `next start`, `next typegen`), et `getDb()` / `getAuth()` le rappellent a la premiere utilisation (fonctions Vercel). `ci/build.env` porte quatre valeurs inventees (caracteres repetes pour le secret). Ecarte : `instrumentation.ts` (hors perimetre de fichiers).
- **Migrations dans `apps/web/src/db/migrations/`** (perimetre de code de la tranche) plutot que `apps/web/drizzle/` ; droits dans la migration personnalisee `0001` ; creation du role compatible Neon (ERD, « Ecarts constates »).
- **CI** : les variables de test non secretes sont dans `tests/support/ci-env.ts` (chargees par `vitest.config.ts` et `playwright.config.ts` seulement si `CI=true` et `.env.test.local` absent) ; le mot de passe du role applicatif est celui de la base jetable du workflow (`PGPASSWORD`), l'URL du role ne contient aucun identifiant. `ci:db-setup` installe Chromium (`playwright install --with-deps chromium`) : aucune autre preparation de base n'est necessaire, les migrations creent le role. Ecarte : fichier `ci/test.env` (refuse par le garde de lecture des fichiers `*.env`), modification de `ci.yml` (fichier de l'usine).
- **`pnpm test`** = `vitest run && playwright test` : chaque suite recree la base et reconstruit le serveur (globalSetup de l'usine), dans cet ordre.
- **Dependances** : ADR-0007 (versions, licences, retrogradations TypeScript 6.0.3 et ESLint 9.39.5 constatees par `pnpm peers check`, `@types/node` aligne sur Node 24, `overrides` d'esbuild pour GHSA-67mh-4wv8-2f99). Licence MPL-2.0 de `@axe-core/playwright` : acceptee par l'humain pour les tests seulement (D-054).
- **Navigation apres connexion et deconnexion** : `router.push` puis `router.refresh` (regle ESLint de Next), pour que l'en-tete relise la session.
- **`.gitignore`** : ajout de `test-results/` et `playwright-report/` (sorties de Playwright).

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
- Correctif de l'etat initial de deux tests (defaut du test, pas du code, commit b66e563) : AC3 concurrence (`sign-up.test.ts`) et AC6 inscriptions (`rate-limit.test.ts`) supposaient le limiteur vide ; `resetRateLimits()` ajoute en tete (et, par explicitation, en tete du test AC6 de fenetre d'inscription). Aucune assertion modifiee ; D-051 : toute inscription compte.
