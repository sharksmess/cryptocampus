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
