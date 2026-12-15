# Relecture de code — tranche 001

## 2026-12-14 — premier passage, rapport de `code-reviewer` (tel quel)

# Relecture de code, tranche 001 (`slice/001-compte-mise-en-ligne`, 17 commits, `git diff main...HEAD`)

Je n'ai pas lancé `pnpm test`, comme demandé. J'ai lu le contrat, le journal, `CLAUDE.md`, `.claude/rules/*`, le registre (D-047 à D-063), l'ADR-0007, l'écart d'ERD, le runbook et le script de migration de production. J'ai lu tout le code de `apps/web/src`, les tests `tests/auth`, `tests/db`, `tests/env`, `tests/deploy` et `tests/e2e`, et le code de Better-Auth 1.7.30 installé dans `node_modules` pour vérifier les comportements dont dépend la tranche.

## Vérifications demandées
- **Commit b66e563 (D-062)** : aucune assertion n'est affaiblie. Le diff ajoute seulement `await resetRateLimits()` en tête de trois tests et l'import correspondant :
  - `tests/auth/sign-up.test.ts:178`
  - `tests/auth/rate-limit.test.ts:46`
  - `tests/auth/rate-limit.test.ts:94`
  
  Les appels gardent `resetLimiter: false`, et la limite de 3 reste exigée. Seul défaut, mineur : le commentaire « Remise à zéro une seule fois avant la rafale » se trouve maintenant après le `Promise.all` (`sign-up.test.ts:182`).
- **Aucun `any`**, aucune suppression de vérification de type (`@ts-ignore`, `eslint-disable`) et aucun `// TODO` dans les fichiers `.ts`, `.tsx` et `.mjs` du diff.
- **Les `throw` du code livré sont des invariants ou du démarrage**, pas des erreurs métier attendues : `env.ts:99`, `drizzle.config.ts:12`. Une exception mineure (`SignOutButton.tsx:22`) est en S-2.
- **Les entrées externes passent par un schéma** :
  - les corps : `SignUpInput` et `SignInInput` des contrats, importés sans copie ;
  - l'environnement : `env.ts` et `drizzle.config.ts` ;
  - les réponses natives de Better-Auth : `NativeAuthBody`, `NativeSession`.
  
  Exception mineure : le client lit `ErrorBody` à la main (S-2).
- **Couverture AC1 à AC14** : chaque critère a au moins un test qui échouerait avec une implémentation vide ou fausse. Les assertions portent sur la base, pas sur des mocks : codes exacts, lignes créées par le test seulement, corps strictement identiques pour AC3 et AC5, droits réels par `has_table_privilege` et `pg_stat_activity`.
  - Il reste deux trous de preuve (A-4).
  - Les parties d'AC14 hors suite (gitleaks, build de CI) sont prouvées hors suite, ce qui est annoncé dans le journal.

## Constats

### A CORRIGER

**A-1. Une inscription concurrente écrit l'e-mail dans les journaux, et une panne de base est présentée comme un e-mail déjà inscrit.**
- **Emplacement** : `apps/web/src/lib/auth.ts:108` (`logger: { level: "warn" }`) et `apps/web/src/lib/auth-route.ts:105-109` et `:121` (`SIGN_UP_EXISTING_CODES` contient `FAILED_TO_CREATE_USER` ; tout 422 devient `SIGN_UP_REJECTED`).
- **Constat** : dans `better-auth/dist/api/routes/sign-up.mjs:236-238`, tout échec non-`APIError` de `createUser` fait deux choses :
  - il appelle `logger.error("Failed to create user", e)` ;
  - il renvoie 422 `FAILED_TO_CREATE_USER`.
  
  Le niveau `error` passe le seuil `warn`. Le logger de `@better-auth/core` (`env/logger.mjs`) fait `console.error(message, ...args)`, donc il imprime l'erreur Postgres complète. Pour une violation d'unicité, elle contient `Key (email)=(…) already exists` et les paramètres de la requête.
- **Conséquences** :
  1. La course d'AC3 écrit l'adresse dans les journaux Vercel. Cela contredit D-059 et le commentaire `auth.ts:107`, qui justifient le niveau `warn` précisément pour ne pas journaliser l'e-mail d'une inscription en double.
  2. Une indisponibilité de la base pendant une inscription remonte `400 SIGN_UP_REJECTED` (« Si tu as déjà un compte, connecte-toi ») au lieu de `500 INTERNAL`. L'utilisateur est induit en erreur, et l'incident est invisible dans les statuts HTTP.
- **Direction** :
  - Brancher `logger.log` sur une fonction qui ne journalise que le niveau, le message et le nom de l'erreur, comme le reste de la route.
  - Mapper vers `SIGN_UP_REJECTED` seulement les cas d'existence : `USER_ALREADY_EXISTS*`, ou `FAILED_TO_CREATE_USER` après relecture en base qui confirme l'existence de l'adresse. Le reste doit aller en `INTERNAL`.
  - Ajouter un test qui vérifie que la sortie du serveur ne contient pas l'e-mail pendant la rafale d'AC3.
  - Ce point concerne aussi `security-auditor` (données personnelles dans les journaux).

**A-2. La durée de session réelle ne correspond pas à D-057 ni au journal.**
- **Emplacement** :
  - `apps/web/src/lib/session.ts:8` (`getAuth().api.getSession({ headers })`, sans `disableRefresh`), appelé par `proxy.ts`, `layout.tsx` et `parcours/page.tsx` ;
  - `docs/DECISIONS.md` D-057 ;
  - `docs/03-slices/001-progress.md`, ligne « Durée de session ».
- **Constat** : dans `session.mjs:181-215`, après `updateAge` (1 jour), `getSession` fait un `UPDATE sessions SET expires_at = now()+7j` puis pose le cookie sur le contexte. Cet appel est fait côté serveur, sans réponse renvoyée : le nouveau cookie est perdu. Aucun composant client n'appelle `/api/auth/get-session`.
- **Conséquences** :
  - Le journal affirme que les pages lisent la session « sans la prolonger » : c'est faux, la ligne est prolongée en base.
  - D-057 annonce « 7 jours prolongés à l'usage » : c'est faux côté navigateur. Le cookie expire 7 jours après la connexion, quel que soit l'usage, et la ligne en base survit au cookie.
  - Un auditeur qui lit le registre se fait une idée inexacte de la durée de session (ADR-0005, point 4).
- **Direction** : choisir un comportement et l'écrire.
  - Soit passer `query: { disableRefresh: true }` dans les lectures serveur et corriger D-057 en « 7 jours fixes ».
  - Soit faire réémettre le cookie par une route ou un appel avec en-têtes de retour.
  
  Dans les deux cas, ajouter un test : une session vieillie de plus d'un jour, puis vérifier `expires_at` et l'en-tête `Set-Cookie`.

**A-3. Le journal de tranche est périmé.**
- **Emplacement** : `docs/03-slices/001-progress.md`, section « État » et dernière case de « Couches ».
- **Constat** : il indique encore « bloquée sur deux tests », « Vitest 134/136 » et « Prochaine étape : correction des deux tests ». Or b66e563 est committé, la suite est verte (136/136 et 20/20, `.logs/test-full-2.log`) et D-054 a tranché la licence.
- **Conséquence** : la règle `git.md` (mettre à jour le journal après chaque commit) n'est pas respectée. Un lecteur externe conclut à une tranche bloquée.
- **Direction** :
  - Mettre l'état à jour : statut, dernier commit `76dedbe`, résultats `test-full-2` et `check-2`.
  - Cocher la dernière couche.
  - Cocher AC1 à AC14 dans le contrat si `close-slice.sh` ne le fait pas lui-même.

**A-4. Deux parties de critères ne sont prouvées que de façon indirecte.**
- **AC13, « le serveur refuse de démarrer »** (`tests/env/server-env.test.ts`) : seule la fonction `parseServerEnv` / `loadServerEnv` est testée. Rien ne prouve que `next build` ou `next start` échouent réellement : un retrait de l'appel dans `next.config.ts:7` passerait la suite.
  - Direction : ajouter un test, ou une étape de CI, qui lance `next build` (ou `next typegen`) avec `BETTER_AUTH_SECRET` trop court, attend un code non nul et un message qui nomme la variable sans la valeur. À défaut, consigner l'exception dans la fiche de preuves.
- **AC10, « messages d'erreur annoncés aux lecteurs d'écran »** : seul le formulaire de connexion est testé en refus (`pages.spec.ts:53`). L'inscription n'est couverte que par AC3 (`parcours-clavier.spec.ts:45`), et l'erreur `INVALID_INPUT` avec liste de champs (`SignUpForm.tsx:73-85`) n'a aucun test. C'est un coût faible ; sinon, à mettre au backlog.

### SUGGESTION

**S-1. Plusieurs lectures de session par page, et une purge sans index.**
- **Lectures de session** : `/parcours` lit la session trois fois (`proxy.ts:11`, `layout.tsx:18`, `parcours/page.tsx:12`), soit trois requêtes en base par affichage.
- **Purge** : `purgeOnSignIn` (`db/account.ts:36-43`) filtre `rate_limits.last_request` et `sessions.expires_at`, qui n'ont pas d'index. Cela fait deux parcours complets de table à chaque connexion.
- C'est négligeable en V1. Une ligne dans l'ERD (« pas d'index, volumétrie V1 ») évitera de rediscuter le point.

**S-2. Deux écarts mineurs de style par rapport aux règles.**
- `SignOutButton.tsx:22` utilise `throw new Error` pour un résultat attendu (statut non 2xx). Une branche explicite suffit.
- `components/fields.ts:15-21` relit `ErrorBody` à la main, avec un cast. Le schéma `ErrorBody` des contrats existe et rendrait le client cohérent avec la règle « toute entrée externe passe par un schéma ».

**S-3. `DEPLOY_TARGET` est validé mais n'a aucun effet.**
- **Emplacement** : `apps/web/src/lib/env.ts`.
- **Constat** : la variable n'est lue nulle part ailleurs (vérifié par `git grep`). C'est une déclaration, pas un garde-fou : un `next start` exposé sans mandataire, avec `DEPLOY_TARGET=test-proxy`, fait confiance à n'importe quel `X-Forwarded-For`.
- **Direction** : l'écrire comme telle dans l'ADR-0005 ou le journal, pour qu'on ne la prenne pas pour une protection.

**S-4. Le runbook installe des variables pour les prévisualisations avant l'arbitrage de D-063.**
- **Emplacement** : `docs/04-runbooks/mise-en-ligne.md`, étape 5.
- **Constat** : l'étape fait saisir les variables pour « Production **et** Preview ». Une prévisualisation de branche non fusionnée tournerait donc sur la base et le secret de session de production. D-063 laisse l'usage des prévisualisations à l'arbitrage de l'humain.
- **Direction** : faire figurer cette conséquence dans l'arbitrage soumis à l'humain.

## Points vérifiés sans constat
- **Liste blanche de `/api/auth/*`** : 404 hors V1, plus `disabledPaths` en défense en profondeur.
- **Corps de sortie** : reconstruits, sans jeton.
- **Purge** : après une connexion réussie, et un échec de purge n'empêche pas la connexion.
- **Migration `0001`** : rôle idempotent, attributs réimposés, `ALTER DEFAULT PRIVILEGES` sans `FOR ROLE` ; colonnes nullables commentées ; `timestamptz` partout ; UUIDv7 partout.
- **Écarts d'installation** : consignés dans l'ERD.
- **Dépendances** : ADR-0007 complet, versions épinglées, `allowBuilds` et `overrides` commentés.
- **Script de production** : aucun secret, conforme à D-052.
- **Historique** : Conventional Commits, un commit par couche, tests écrits avant le code (`9a8188f`).

## Bilan
- **Solide** : la route enveloppe à liste blanche, le schéma et les droits Postgres, et des tests de bout en bout précis qui vérifient la base (isolation entre deux comptes réels, limiteur derrière un mandataire, corps identiques).
- **Fragile** : la configuration du journal de Better-Auth et la traduction des 422 (A-1), et l'écart entre la durée de session écrite au registre et le comportement réel (A-2).
- **Manquant** : un journal de tranche à jour (A-3), et une preuve de bout en bout du refus de démarrer (AC13) et de l'annonce des erreurs d'inscription (AC10) (A-4).

REVIEW: PASS

## 2026-12-15 — second passage, rapport de `code-reviewer` (tel quel)

# Relecture de code, tranche 001 : second passage

**Périmètre lu** :
- le diff `6b1e84f..HEAD` (8 commits, 20 fichiers) ;
- le registre D-057 à D-072, le journal `001-progress.md`, la section du backlog « Constats de relecture reportés » ;
- l'ERD (sections `users` et « Isolation »), ADR-0001 et ADR-0005 ;
- `SignUpForm.tsx` et `SignOutButton.tsx` ;
- le code installé de Better-Auth 1.7.30 (`api/routes/sign-up.mjs`, `api/routes/session.mjs`, `@better-auth/core/env/logger.mjs`) et `next/dist/cli/next-typegen.js`.

Je n'ai pas lancé `pnpm test` et n'ai écrit aucun fichier. J'ai vérifié les résultats annoncés dans `.logs/test-full-4.log` : 18 fichiers, 154/154 tests, puis 21/21 en Playwright.

## Statut des constats du premier passage

**A-1 (e-mail dans les journaux, panne présentée comme « déjà inscrit ») : résolu sur le fond, avec un reste non prouvé (N-2).**
- Le journal est sûr. `logger.mjs` appelle bien `options.log(level, message, ...args)` après le filtre de niveau. `sign-up.mjs:237` journalise « Failed to create user » sans condition, ce qui confirme le constat initial.
- `writeAuthLog` (`auth-log.ts:53-65`) n'écrit que le nom de l'erreur et son SQLSTATE, jamais `detail`, `parameters` ni le message de l'erreur. Les adresses dans le message sont masquées.
- La traduction des codes est correcte (`auth-route.ts:102-110`) :
  - `USER_ALREADY_EXISTS*` → `SIGN_UP_REJECTED` ;
  - `FAILED_TO_CREATE_USER` → relecture en base ;
  - tout autre 422 → `INTERNAL`.
- La relecture se fait après l'échec de l'index unique. L'insertion perdante attend la validation de la transaction gagnante, donc la ligne gagnante est visible au moment de la relecture : pas de course.
- La casse est cohérente : l'e-mail est mis en minuscules par `Email`, comme le fait Better-Auth (`sign-up.mjs:158`).
- Une panne pendant la relecture lève une exception, rattrapée par `handleAuthRequest` en `INTERNAL`.

**A-2 (durée de session) : résolu.**
- `disableSessionRefresh: true` est posé dans `auth.ts:82-85`, et `query: { disableRefresh: true }` dans `session.ts:8`. J'ai vérifié les deux options dans `session.mjs:172` et `:183`.
- Le test `session-duration.test.ts:515-532` est discriminant. Avec `expires_at = now+5j`, Better-Auth prolongerait la session (`expiresAt - 7j + 1j <= now`). Si l'option globale est retirée, `get-session` réémet le cookie et le test échoue.
- L'option de `session.ts` est redondante avec l'option globale. Ce n'est pas un défaut.

**A-3 (journal périmé) : résolu, avec de petits restes (S-4).**

**A-4 (preuves d'AC13 et d'AC10) : résolu.**
- AC13 :
  - `startup.test.ts` lance réellement Next dans un environnement réduit, sans les secrets de test ;
  - le témoin à 32 caractères écarte un échec sans rapport avec l'environnement, par exemple une commande introuvable.
- AC10 :
  - le formulaire est en `noValidate` (`SignUpForm.tsx:44`), donc le test passe bien par le serveur et le code `INVALID_INPUT` avec ses champs ;
  - l'ordre de la liste (`ageConfirmed`, `password`) correspond au tri de `fieldsOf`.

**S-1, S-2, S-3** : reportés au backlog (`000-backlog.md:29-32`). C'est conforme à D-067.

**S-4** : résolu par D-064 et D-068. Le runbook (étapes 4 et 5) et `vercel.json` sont cohérents, et l'ensemble est figé par `tests/deploy/previsualisations.test.ts`.

**Nouveaux tests** :
- `csrf.test.ts` est solide :
  - une implémentation sans contrôle d'origine ferait échouer les tests d'origine, puisque l'inscription réussirait ;
  - le passage par `node:http` pour `Sec-Fetch-*` est justifié et documenté ;
  - « limiteur intact » est prouvé par un comptage en base.
- `SignOutButton.tsx` envoie bien `application/json` : aucune régression de la déconnexion.

**Passe parallèle (D-072)** : je n'ai trouvé aucun reste incohérent dans le code ni dans les tests. Les fichiers repris se tiennent : imports, signatures et références croisées sont justes. Les seuls écarts sont documentaires (N-1, S-1, S-4).

## Constats

### A CORRIGER

**N-1. L'ERD contredit le nouvel accès par e-mail à `users`, alors que le code affirme que l'ERD le nomme.**
- **Emplacement** :
  - `apps/web/src/db/account.ts:2-11` et `:30-33` (`emailIsRegistered`) ;
  - `docs/02-architecture/ERD.md:264` (ligne `users` : « Notre code : `WHERE id = <utilisateur de session>`, jamais un identifiant venu de la requete ») ;
  - `docs/02-architecture/ERD.md:270` (« Exceptions nommees : lecture de `users.age_declared_at` et suppression de compte »).
- **Constat** :
  - `emailIsRegistered` interroge `users` avec un e-mail venu du corps de la requête. C'est par nature un accès avant authentification, sans utilisateur de session.
  - L'en-tête du module renvoie à « ERD « Isolation », exceptions nommees », mais l'ERD ne cite ni cet accès ni la purge (deux DELETE sur `sessions` et `rate_limits`, tables marquées « Better-Auth seul »).
  - Le commit `7b4be9e` (« ERD aligne sur le code ») n'a pas touché cette section.
- **Conséquences** :
  - Un auditeur qui lit ADR-0001 (règle 2) puis l'ERD conclut que notre code n'interroge `users` que par l'utilisateur de session : c'est faux.
  - D-070 décrit le comportement, mais pas comme une exception à la règle d'isolation de `CLAUDE.md`. Le prochain relecteur relèvera la même divergence.
- **Direction** : à faire dans la tranche, coût de quelques lignes.
  - Ajouter les deux exceptions à `ERD.md:270` et à la colonne « Filtre » des lignes `users`, `sessions` et `rate_limits` :
    - la lecture d'existence par e-mail normalisé, seulement après `FAILED_TO_CREATE_USER`, résultat jamais renvoyé tel quel ;
    - la purge D-045.
  - Référencer D-070 et D-045.

**N-2. Deux parties du correctif A-1 ne sont prouvées par aucun test.**
- **Emplacement** : `apps/web/src/lib/auth-route.ts:105-108`, `apps/web/src/lib/auth.ts:115` (`log: writeAuthLog`), `tests/auth/auth-log.test.ts`.
- **Constat** :
  - **Branche `INTERNAL`** : ni « `FAILED_TO_CREATE_USER` sans adresse en base » ni « autre 422 » n'est testé. Remettre l'ancien comportement (tout 422 → `SIGN_UP_REJECTED`) laisse toute la suite verte.
    - D-070 justifie ce trou par une « panne non simulable proprement ». C'est vrai pour une panne réelle, pas pour la règle de traduction : une réponse native fabriquée (422, `{ code: "FAILED_TO_CREATE_USER" }`) et une adresse neuve suffisent, en test unitaire contre la base de test.
    - La branche `SIGN_UP_REJECTED` après relecture n'est couverte que si la course d'AC3 aboutit à `FAILED_TO_CREATE_USER` plutôt qu'à `USER_ALREADY_EXISTS*` : la couverture est aléatoire.
  - **Branchement du journal** : `auth-log.test.ts` teste la fonction, pas son branchement. Retirer `log: writeAuthLog` de `auth.ts` laisse la suite verte et ramène exactement le défaut d'A-1.
- **Conséquence** : la protection des données personnelles dans les journaux et la distinction panne / compte existant reposent sur deux lignes qu'aucun test ne retient.
- **Direction** :
  - Extraire ou exporter la traduction des refus d'inscription et la tester sur des réponses fabriquées : les trois cas plus « 422 autre ».
  - Ajouter une assertion que l'instance Better-Auth est configurée avec `writeAuthLog`, par exemple en lisant ses options.
  - Si l'implémenteur y renonce, corriger la justification de D-070 : la limite porte sur la panne réelle, pas sur la règle.

### SUGGESTION

**S-1. Les références au registre dans le code renvoient à la décision de traitement (D-067), pas à la décision technique (D-070).**
- **Emplacement** : `auth-log.ts:2`, `auth-route.ts:98`, `account.ts:10`, `auth.ts:15`, `tests/auth/auth-log.test.ts`, en-têtes de `startup.test.ts` et `inscription-erreurs.spec.ts` (D-071 pour AC13).
- De même, `auth-route.ts:196` cite D-065 alors que l'extension à `/sign-out` est D-069.
- **Direction** : citer D-070, D-071 et D-069 là où le code applique ces décisions. Un lecteur qui suit D-067 ne trouve qu'une décision d'orchestration.

**S-2. ADR-0005, point 4, dit encore « Duree de session : valeur par defaut de Better-Auth ».**
- **Emplacement** : `docs/02-architecture/ADR/0005-authentification.md:30`.
- **Constat** : la durée de 7 jours est bien la valeur par défaut, mais l'absence de prolongation ne l'est pas (D-066). D-066 renvoie vers ce point, qui ne le reflète pas.
- **Direction** : ajouter « précisé par D-066 : 7 jours fixes, sans prolongation ».

**S-3. Le refus non JSON sur `/sign-out` (D-069) n'a pas de test.**
- **Emplacement** : `tests/auth/csrf.test.ts`, qui ne couvre que l'inscription et la connexion.
- **Direction** : ajouter un cas `text/plain` sur `/sign-out` qui vérifie que la session reste ouverte, ou retirer « `/sign-out` compris » de D-069.

**S-4. Restes de péremption dans le journal de tranche.**
- **Emplacement** : `docs/03-slices/001-progress.md`, sections « Etat » et « Couches ».
- **Constat** :
  - La « prochaine étape » cite le registre, déjà fait par `783f0f7`.
  - Les résultats renvoient à `.logs/test-full-3.log`, alors que la relance de référence (D-072) est `.logs/test-full-4.log`.
  - « Dernier commit de code : `7b4be9e` » désigne un commit de documentation.
- **Direction** : mettre l'état à jour avant `close-slice.sh`.

**S-5. La raison de D-071 est en partie inexacte.**
- **Constat** : `next typegen` écrit aussi dans `.next/types/` (`next-typegen.js:104-136`) pendant que le serveur de test sert `.next`. Ce sont des fichiers de types seulement, donc sans effet constaté, mais « n'écrit pas dans `.next` » est faux.
- **Direction** : préciser « n'écrit que `.next/types` ».

**S-6. Défaut de mise en forme.**
- **Emplacement** : `tests/e2e/inscription-erreurs.spec.ts:615` (`],{ useInnerText: true }`).
- **Constat** : le contrôle ne l'a pas relevé, donc le formateur ne couvre pas ce fichier ou ce motif.

## Historique
- Commits Conventional Commits, un par correctif (audit M-1, m-2 ; relecture A-2, A-1, A-4 ; documentation), avec le pourquoi dans le corps.
- Pour ces correctifs, tests et code sont dans le même commit. C'est acceptable pour des correctifs de clôture, mais l'ordre « tests d'abord » n'y est pas vérifiable.

## Bilan
- **Solide** :
  - session fixe prouvée par un test discriminant ;
  - journal Better-Auth réduit à des noms d'erreur ;
  - refus non JSON et origine étrangère prouvés de bout en bout, avec la base ;
  - preuves directes d'AC13 (lancement réel de Next et témoin) et d'AC10 (chemin serveur).
- **Fragile** : la traduction des refus d'inscription vers `INTERNAL` et le branchement de `writeAuthLog` ne sont retenus par aucun test (N-2).
- **Manquant** : l'exception d'isolation (lecture par e-mail, purge) dans l'ERD (N-1), et des alignements documentaires mineurs (ADR-0005, références D-070, D-071, D-069, journal).

REVIEW: PASS

## 2026-12-15 — troisieme passage (delta `a942cca..HEAD`), rapport de `code-reviewer` (tel quel)

# Relecture de code, tranche 001 : troisième passage (delta `a942cca..HEAD`)

**Ce que j'ai lu** : les 7 commits du delta (18 fichiers) ; les journaux `.logs/n2-mutation.log`, `.logs/n2-mutation-2.log`, `.logs/s3-mutation.log`, `.logs/test-full-5.log`, `.logs/test-full-6.log` et `.logs/check-5.log` ; `tests/_factory/env.ts` (`loadTestEnv`, `buildServerEnv`) ; `vitest.config.ts` ; `apps/web/src/db/account.ts` en entier ; la section « Isolation » de l'ERD ; D-067 à D-073 dans le registre ; le journal de tranche.

**Ce que je n'ai pas fait** : je n'ai pas lancé `pnpm test` ni écrit de fichier. Je n'ai lu aucun fichier `.env*` ni `*.local.ps1`.

**Résultats annoncés, vérifiés dans les logs** :
- `test-full-6` : Vitest 20 fichiers, 163/163 ; Playwright 21/21 ;
- `check-5` (15:31) : typecheck et lint, sans erreur, après le dernier commit de code `52da26d` (15:30).

## Statut des constats du second passage

**N-1 (exceptions d'isolation absentes de l'ERD) : résolu.**
- `ERD.md:263-273` nomme les deux exceptions, chacune avec son filtre exact :
  - la lecture d'existence par e-mail normalisé, seulement après `FAILED_TO_CREATE_USER` (D-070) ;
  - la purge (D-045).
- J'ai comparé l'ERD au code de `account.ts:31-53` :
  - `eq(users.email, email)` avec `limit 1` ;
  - `lt(rateLimits.lastRequest, now - 24 h)` ;
  - `lt(sessions.expiresAt, now() - 30 jours)` ;
  - `RETURNING id`, dont seule la longueur est gardée.
  L'ERD décrit exactement ce que fait le code.
- L'en-tête de `account.ts` renvoie maintenant à D-070.

**N-2 (traduction des refus et branchement du journal sans test) : résolu. Les tests échouent bien sur l'ancien comportement, j'ai lu les trois logs.**
- `n2-mutation.log` (ancien comportement « tout 422 → `SIGN_UP_REJECTED` », plus `log: writeAuthLog` retiré) : 4 échecs.
  - Cas « panne » et « autre 422 » : `expected 'SIGN_UP_REJECTED' to be 'INTERNAL'`.
  - Options de l'instance : `expected undefined to be [Function writeAuthLog]`.
  - Ligne de journal : la sortie reçue est la ligne brute de Better-Auth avec `detail` et `parameters`, donc avec l'e-mail. C'est exactement le défaut A-1, désormais retenu par un test.
- `n2-mutation-2.log` (codes natifs et relecture ignorés) : 3 échecs (deux `USER_ALREADY_EXISTS*`, adresse existante).
- Avec ces deux mutations, les deux sens de la relecture sont couverts. « Relecture toujours vraie » est détectée par le cas « panne » ; « toujours fausse » par le cas « adresse existante ».
- `auth-log-wiring.test.ts` passe par l'instance réelle : `getAuth().options.logger` et `(await getAuth().$context).logger`. Il ne passe pas par un mock. Les assertions sont exactes (`toEqual` sur la liste complète des appels à la console, toutes méthodes espionnées).
- `sign-up-refusal.test.ts` interroge la vraie base et contrôle ses préconditions (`usersCount` à 0 ou 1). Il couvre aussi le corps non JSON en 422.
- D-070 est corrigé : sa limite porte maintenant sur la panne réelle, pas sur la règle de traduction.

**Extraction `sign-up-refusal.ts` : le comportement ne change pas.**
- J'ai comparé ligne à ligne le `signUpRefusal` supprimé de `auth-route.ts` et le nouveau `signUpRefusalCode` :
  - même ensemble de codes ;
  - même ordre de tests ;
  - même parsing zod avec `.catch(() => null)` ;
  - même e-mail (sortie de `SignUpInput`, déjà normalisée) ;
  - mêmes trois issues.
- Seule différence : la fonction renvoie un code et `auth-route.ts:102` construit la réponse avec `errorResponse`. Le type `SignUpRefusalCode` est un sous-ensemble littéral d'`ErrorCode`. Toute divergence future serait attrapée par le typecheck à l'appel.
- La raison de l'extraction est écrite dans le journal (alias `@contracts` non résolu par Vitest), avec les options écartées.

**S-1 (références au registre dans le code) : résolu.**
- D-070 est cité dans `auth-log.ts`, `auth.ts:14` et `:114`, `auth-route.ts:101`, `sign-up-refusal.ts` et `auth-log.test.ts`.
- D-071 est cité dans `startup.test.ts`.
- D-069 est cité dans `auth-route.ts:175-176`.
- D-067 reste cité comme décision de traitement, ce qui est correct.

**S-2 (ADR-0005, point 4) : résolu** (`0005-authentification.md:30`, renvoi à D-057 et D-066).

**S-3 (refus non JSON sur `/sign-out` sans test) : résolu.**
- Le test `csrf.test.ts:144-161` vérifie, après l'envoi en `text/plain` :
  - 400 `INVALID_INPUT` ;
  - aucun `Set-Cookie` ;
  - la session toujours valide en base et par `get-session`.
- Un témoin JSON ferme ensuite la même session.
- `s3-mutation.log` le confirme : avec `/sign-out` exempté du contrôle, le test reçoit HTTP 200 et échoue.

**S-4 (journal de tranche périmé) : résolu.**
- L'état, les derniers commits et les logs sont à jour.
- Le journal cite `test-full-5.log` alors que l'orchestrateur prend `test-full-6.log` comme référence. Les deux sont verts et postérieurs au dernier commit de code : ce n'est pas un défaut.

**S-5 (raison de D-071 en partie inexacte) : résolu.** D-071 et le journal disent maintenant que `next typegen` écrit seulement sous `.next/types`.

**S-6 (défaut de mise en forme) : corrigé.** La cause est identifiée et écrite dans le journal et le commit `52da26d` : aucun formateur, et ESLint ne couvre que `apps/web`. Voir S-B.

**Commentaire de contrat `/sign-out` : fait.**
- `api-contracts/auth.ts:82-84` documente « 400 `INVALID_INPUT` : corps non JSON (D-069), la session reste ouverte ».
- Le test de S-3 prouve exactement cette phrase.

**Cohérence registre / journal / code : cohérente.**
- D-070 (mis à jour), D-071 et D-073 correspondent au journal (section « Correctifs du second passage ») et aux références dans le code.
- Les hachés de commits cités dans le journal (`3295bf4`, `4501447`, `69926a4`, `52da26d`) existent et ont le contenu annoncé.

## Constats

### BLOQUANT
Aucun.

### A CORRIGER
Aucun.

### SUGGESTION

**S-A. `closeDb()` laisse en place l'instance Better-Auth, qui garde le pool fermé.**
- **Emplacement** : `apps/web/src/db/client.ts:25-31` ; `apps/web/src/lib/auth.ts:74` et `:121` (`let instance`, construit sur `getDb()`).
- **Constat** :
  - `closeDb()` remet à zéro `database` et `pool`, mais pas le singleton `instance` d'`auth.ts`.
  - Après `closeDb()`, tout appel à `getAuth()` dans le même processus utilise un adaptateur Drizzle dont le pool est terminé. L'appel suivant échouerait alors sur « Cannot use a pool after calling end ».
- **Conséquence** : aujourd'hui aucune.
  - `closeDb()` n'est appelé qu'en `afterAll`.
  - Vitest 5 isole chaque fichier de test (réglage `isolate` par défaut, `fileParallelism: false`), donc aucun état ne passe d'un fichier à l'autre.
  - C'est un piège pour le prochain test qui appellerait `closeDb()` au milieu d'un fichier.
- **Direction** : dire dans le commentaire de `closeDb` qu'il est réservé à la fin d'un fichier de test et qu'il invalide `getAuth()`. Autre option : remettre aussi l'instance d'auth à zéro.

**S-B. La cause de S-6 (aucun contrôle sur `tests/`) n'est écrite que dans le journal de tranche.**
- **Emplacement** : `docs/03-slices/001-progress.md:82` ; rien dans `docs/04-runbooks/FRICTION.md`, ni dans le backlog, ni dans le registre.
- **Constat** : `tests/` n'est couvert ni par ESLint ni par un formateur. C'est un trou d'outillage qui concerne l'usine, pas cette tranche. La règle de documentation range ce type de constat dans FRICTION.
- **Conséquence** : le journal de tranche ne sera plus lu après la fusion, et le trou se reproduira sans trace.
- **Direction** : une entrée dans FRICTION, ou une ligne de backlog côté usine.

**S-C. L'appel de `signUpRefusalCode` par la route n'est retenu que par sa forme.**
- **Emplacement** : `apps/web/src/lib/auth-route.ts:102`.
- **Constat** : remplacer cet appel par `errorResponse("SIGN_UP_REJECTED")` laisserait la suite verte :
  - les tests HTTP d'inscription en double attendent `SIGN_UP_REJECTED` ;
  - le test unitaire teste la fonction, pas son appel.
  C'est la même nature de trou que le branchement du journal (N-2), mais il faut réécrire une ligne, pas la retirer. D-070 annonce déjà que « seule la règle de traduction est prouvée ».
- **Direction** : à garder au backlog si un jour une panne de base devient simulable de bout en bout. Aucun travail nécessaire dans cette tranche.

**S-D. Le commentaire de `restoreServerEnv` en promet un peu plus que ce qu'il fait.**
- **Emplacement** : `tests/support/server-env.ts:4-5`.
- **Constat** :
  - `useServerEnv` appelle `loadTestEnv()`, qui ajoute les variables `TEST_*` à `process.env`. `restoreServerEnv` ne restaure que les noms serveur.
  - Ce n'est donc pas « l'état d'origine » au sens strict. L'effet est nul : ces variables sont celles des tests, et chaque fichier tourne isolé.
- **Points solides** :
  - la sauvegarde et la restauration sont correctes, suppression des variables absentes au départ comprise ;
  - un garde (`if (saved) return`) évite d'écraser la sauvegarde ;
  - seules les variables du préfixe sont touchées et aucune valeur n'est affichée.
- **Direction** : préciser « restaure les variables serveur posées ».

**S-E. Historique : le commit `3295bf4` est typé `test` mais contient du code de production.**
- **Constat** : il contient l'extraction `sign-up-refusal.ts`, le remaniement d'`auth-route.ts` et `closeDb()`.
- **Pourquoi ce n'est pas grave** : le corps du message le dit clairement, et c'est un correctif de clôture où le test et le code qu'il rend testable vont ensemble. Un type `refactor` ou `fix` aurait mieux décrit le contenu.
- **Direction** : aucune action requise. Le commit de squash reprendra la description de la PR.

## Bilan
- **Solide** : N-2 est réellement fermé, avec des tests sur l'instance réelle et la vraie base, et des mutations dont j'ai lu les échecs. L'extraction est strictement équivalente. L'ERD décrit fidèlement les deux exceptions d'isolation. Le refus non JSON sur `/sign-out` est prouvé avec la base et le contrat est aligné.
- **Fragile** : `closeDb()` laisse le singleton `getAuth()` sur un pool fermé (S-A) ; l'appel de la traduction par la route n'est retenu par aucun test (S-C, limite déjà écrite dans D-070).
- **Manquant** : l'entrée FRICTION (ou backlog d'usine) pour l'absence de lint et de formateur sur `tests/` (S-B).

REVIEW: PASS
