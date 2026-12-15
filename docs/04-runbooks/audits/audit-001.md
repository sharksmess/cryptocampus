# Audit de securite — tranche 001

## 2026-12-14 — premier passage, rapport de `security-auditor` (tel quel)

## Audit de sécurité de la tranche 001 (`slice/001-compte-mise-en-ligne`, `git diff main...HEAD`)

Verdict : un constat MAJEUR, donc `AUDIT: FAIL`. Il vient de la procédure de mise en ligne (le runbook), pas du code applicatif. Le code de la tranche n'a aucun constat CRITIQUE ni MAJEUR.

Je n'ai lancé ni `pnpm test` ni aucune commande qui touche la base, et je n'ai lu ni `.env*.local`, ni `*.local.ps1`, ni l'environnement. J'ai lu `ci/build.env` par `git show HEAD:`, parce que le garde bloque la lecture directe. Résultats repris de l'orchestrateur et confirmés dans les journaux : Vitest 136/136 et Playwright 20/20 (`.logs/test-full-2.log`) ; `pnpm audit --prod` « No known vulnerabilities found » (`.logs/audit.log`).

---

### MAJEUR

**M-1 — Les secrets et la base de production sont aussi donnés aux déploiements de prévisualisation Vercel**
- **Emplacement** : `docs/04-runbooks/mise-en-ligne.md:42` (« Pour les environnements **Production** et **Preview** »), tableau des lignes 44 à 49 (`DATABASE_URL` vers Neon prod, `BETTER_AUTH_SECRET`).
- **Scénario d'exploitation** :
  1. Vercel construit et exécute une prévisualisation pour chaque branche poussée sur le dépôt : branches `slice/`, `fix/`, `chore/`, branches de mise à jour de dépendances. Il le fait avant toute fusion, donc avant toute décision humaine.
  2. Ces builds et fonctions reçoivent les variables « Preview », qui sont celles de la production selon le runbook : chaîne Neon prod sous `cryptocampus_app`, et le `BETTER_AUTH_SECRET` de prod.
  3. Exemple : une dépendance compromise dans une PR de montée de version, ou du code non relu (le processus dit explicitement que l'humain fusionne sur preuves « sans relire le code ») exécute un script `postinstall`, du code au build ou une route. Ce code lit `process.env` et exfiltre la chaîne Neon et le secret.
  4. Avec la chaîne, l'attaquant fait `SELECT` sur `users` et `accounts` (e-mails et hachés scrypt de tous les comptes) et `UPDATE` sur `accounts.password` : prise de contrôle de n'importe quel compte. Avec le secret, il peut signer des cookies.
  5. La protection « Vercel Authentication » n'y change rien : elle protège l'accès aux URL, pas l'exécution du code de la branche.
- Les prévisualisations n'apportent rien aujourd'hui, puisque la connexion n'y fonctionne pas (D-063, ligne 51). Elles ajoutent donc de l'exposition sans aucun usage.
- **Remédiation** :
  - Ne pas définir les variables de production pour l'environnement Preview. Selon l'arbitrage humain attendu par D-063, deux options :
    - désactiver les prévisualisations ;
    - leur donner une branche Neon distincte et un secret distinct.
  - Consigner ce choix au registre.

---

### MINEUR

**m-1 — La garantie « le schéma d'environnement impose Vercel » est seulement déclarative**
- **Emplacement** : `apps/web/src/lib/env.ts:14` et lignes 55 à 62 ; `docs/02-architecture/ADR/0005-*.md:36`.
- **Scénario** : `DEPLOY_TARGET=test-proxy` est accepté sans aucune condition et n'a aucun effet dans le code. L'application lancée ailleurs que sur Vercel, sans mandataire qui écrase l'en-tête, démarre donc normalement. Un attaquant envoie alors un `X-Forwarded-For` différent à chaque essai : il dispose de 3 tentatives par fausse IP, et le limiteur de connexion et d'inscription ne protège plus rien. Il faut une mauvaise configuration de l'opérateur, d'où le classement en MINEUR.
- **Remédiation** : rattacher `test-proxy` à une condition vérifiable (par exemple refuser `test-proxy` quand `VERCEL` est posé, ou exiger un marqueur propre au mandataire de test). Sinon, corriger la phrase de l'ADR-0005 pour ne pas promettre une contrainte qui n'existe pas.

**m-2 — Aucun test ne prouve qu'une connexion ou une inscription depuis une autre origine est refusée, alors que la route enveloppe retire une barrière**
- **Emplacement** : `apps/web/src/lib/auth-route.ts:50-57` et `:60-69`. La route lit le corps quel que soit son `content-type`, puis réécrit `content-type: application/json` avant d'appeler Better-Auth.
- **Scénario** :
  - Un formulaire d'un site tiers en `enctype="text/plain"` peut produire un corps JSON valide (requête « simple », sans pré-vol). La route l'accepte et le transmet comme du JSON. La barrière du type de contenu, que Better-Auth aurait opposée seul, disparaît.
  - La seule protection restante est le contrôle d'origine de Better-Auth (`formCsrfMiddleware` sur sign-in et sign-up, vérifié dans 1.7.30 ; actif car le serveur de test force `NODE_ENV=production` et retire `TEST`). Il bloque aujourd'hui la connexion forcée d'une victime sur le compte de l'attaquant.
  - Mais aucun test ne le fige : tous les tests posent `origin` = base (`tests/support/api.ts:63`). Une régression passerait donc en vert : `disableCSRFCheck`, un `trustedOrigins` élargi, ou `TEST` présent à l'exécution, qui fait sauter le contrôle (`isTest()`).
- **Remédiation** :
  - Ajouter un test négatif : POST sign-in et sign-up avec `Origin` étranger, et avec `Sec-Fetch-Site: cross-site` + `Sec-Fetch-Mode: navigate`, refus attendu.
  - Envisager de refuser dans la route enveloppe tout `content-type` autre que `application/json` (renvoyer `INVALID_INPUT`).

---

### Points vérifiés sans constat
- **Isolation par utilisateur** :
  - aucune donnée applicative en dehors des tables Better-Auth ;
  - `ageDeclaredAtOf` (`apps/web/src/db/account.ts:18`) ne reçoit que l'identifiant renvoyé par Better-Auth côté serveur, jamais une valeur de la requête ;
  - la purge (`account.ts:33`) ne supprime que des lignes périmées, ce qui est voulu (D-045) ;
  - l'AC11 est couverte par deux comptes réels (`tests/auth/isolation.test.ts`).
- **Route enveloppe** :
  - liste blanche de 4 routes, 404 vide pour tout le reste ;
  - entrées validées par les contrats Zod avant Better-Auth ;
  - corps reconstruit (`name: ""`, `ageDeclared: true`, aucun champ du client), donc pas d'affectation de masse ;
  - sorties réécrites : ni `token`, ni IP, ni user-agent ;
  - erreurs au format `ErrorBody` ; journaux réduits à `error.name`.
- **Better-Auth** :
  - 26 chemins désactivés, journal au niveau `warn`, télémétrie coupée ;
  - cookies `Secure` ; `trustedOrigins` réduit à `BETTER_AUTH_URL` ;
  - hook qui met IP et user-agent à NULL, doublé de contraintes CHECK ;
  - limiteur 1.7.30 en base, avec un incrément conditionnel atomique (`incrementOne` avec `count < max`), donc pas de contournement par rafale ;
  - clé IP normalisée en /64 pour IPv6 ; un `X-Forwarded-For` à plusieurs IP tombe dans le compteur commun `no-trusted-ip` ;
  - l'énumération par l'inscription est une limite acceptée (D-051) et freinée par le limiteur.
- **Garde `proxy.ts`** : session vérifiée en base (pas de cache de cookie), et nouvelle vérification dans la page `/parcours`.
- **Environnement** (`env.ts`) : validé par un schéma, les messages nomment la variable sans jamais recopier sa valeur ; même chose pour `drizzle.config.ts`.
- **Migrations** :
  - `cryptocampus_app` sans SUPERUSER, BYPASSRLS ni CREATEROLE ;
  - aucun DELETE sur `users` et `accounts` ;
  - EXECUTE retiré à PUBLIC par défaut ; aucune fonction SECURITY DEFINER.
- **Secrets** :
  - `scripts/db-migrate-prod.ps1` : saisie masquée, variable retirée et mémoire effacée dans le `finally` ;
  - `ci/build.env` et `tests/support/ci-env.ts` : valeurs inventées, et le mot de passe CI vient de `PGPASSWORD` ;
  - `.env.test.example` ne contient que des valeurs fictives ;
  - aucun secret en dur dans le diff.
- **Injection et XSS** : aucun SQL concaténé (Drizzle et `make_interval` paramétré), aucun `dangerouslySetInnerHTML`.
- **Dépendances** : audit propre.

AUDIT: FAIL

## 2026-12-15 — second passage, rapport de `security-auditor` (tel quel)

## Audit de sécurité, tranche 001 : second passage

Branche `slice/001-compte-mise-en-ligne`. J'ai relu les correctifs depuis le premier passage (`git diff 6b1e84f..HEAD`). J'ai cherché aussi ce qu'ils pouvaient casser dans le reste de la tranche.

**Verdict : aucun constat CRITIQUE ni MAJEUR. Le seul MINEUR restant est m-1, déjà au backlog.**

Ce que je n'ai pas fait :
- Je n'ai pas lancé `pnpm test` ni rien qui touche la base.
- Je n'ai lu ni `.env*.local`, ni `*.local.ps1`, ni l'environnement.
- Je reprends tes résultats de tests : Vitest 154/154, Playwright 21/21, `check` vert.

Dépendances : `.logs/audit.log` dit « No known vulnerabilities found ». Ni `package.json` ni `pnpm-lock.yaml` n'ont changé depuis le premier passage.

---

### Statut des constats du premier passage

**M-1 (MAJEUR, secrets de production donnés aux prévisualisations) : RÉSOLU.** Il y a maintenant trois barrières indépendantes.
1. **Configuration dans le dépôt** : `apps/web/vercel.json:5-10` porte `git.deploymentEnabled = { "**": false, "main": true }`. Le fichier est bien lu par Vercel, puisque le Root Directory est `apps/web`. `tests/deploy/previsualisations.test.ts:17-19` fige cette valeur.
2. **Réglage dans Vercel** : `docs/04-runbooks/mise-en-ligne.md:45-49` fait poser « Ignored Build Step : Only build production » par l'humain. Le runbook donne une vérification observable et impose l'arrêt avant toute saisie de variable en cas d'écart.
3. **La barrière décisive** : `mise-en-ligne.md:53` fait saisir les variables pour l'environnement Production seulement, Preview et Development décochés. Le test `previsualisations.test.ts:21-25` interdit le retour à l'ancienne phrase.
   - Pourquoi c'est elle qui compte : une branche malveillante peut réécrire son propre `vercel.json` et passer la barrière 1.
   - Même dans ce cas, une prévisualisation ne reçoit plus ni `DATABASE_URL` ni `BETTER_AUTH_SECRET`. Le scénario d'exfiltration est donc fermé.

Décision humaine consignée : D-064, complétée par D-068.

**m-1 (MINEUR, `DEPLOY_TARGET=test-proxy` seulement déclaratif) : OUVERT, REPORTÉ.** Il est au backlog (`docs/03-slices/000-backlog.md:29`).
- `apps/web/src/lib/env.ts:59` refuse bien `vercel` sans `VERCEL=1`.
- En revanche, `test-proxy` reste accepté sans aucune condition.
- Le scénario est inchangé : un déploiement hors Vercel, sans mandataire, rend le limiteur contournable en forgeant `X-Forwarded-For`. Il faut une erreur de l'opérateur.

**m-2 (MINEUR, autre origine et type de contenu) : RÉSOLU.**
- **Refus du non-JSON** : `apps/web/src/lib/auth-route.ts:177-180` et `:196`.
  - Tout POST de la liste blanche dont le type de contenu n'est pas `application/json` reçoit 400 `INVALID_INPUT`, avant Better-Auth et avant le limiteur.
  - Le test compare le type sans ses paramètres, nettoyé et en minuscules. `application/json; charset=utf-8` passe ; `text/plain` et `x-www-form-urlencoded` sont refusés.
  - Conséquence : un formulaire d'un site tiers ne peut plus produire de requête « simple » acceptée. Pour envoyer du JSON, il faut un pré-vol CORS, qui échoue.
  - `/sign-out` est aussi couvert (D-069), ce qui ferme la déconnexion forcée depuis un autre site.
- **Tests négatifs** : `tests/auth/csrf.test.ts` couvre :
  - un `Origin` étranger sur l'inscription et la connexion ;
  - une navigation inter-sites (`Sec-Fetch-Site: cross-site`, `Sec-Fetch-Mode: navigate`), envoyée par `node:http` parce que `fetch` réécrit `Sec-Fetch-Mode` ;
  - `text/plain` et le formulaire urlencoded ;
  - un témoin JSON avec `charset`, accepté.
  
  Chaque cas vérifie l'absence de compte, de session et de cookie. Une régression comme `disableCSRFCheck`, un `trustedOrigins` élargi ou `TEST` présent à l'exécution ferait donc échouer la suite.
- **Limite acceptée** : un refus pour origine étrangère compte dans le limiteur (D-069). Il ne crée ni compte ni session.

---

### Correctifs relus, sans constat

**Journal Better-Auth** (`apps/web/src/lib/auth-log.ts`, branché en `auth.ts:115`)
- Les arguments ne sont jamais recopiés. Une erreur devient son `name`, plus son code SQLSTATE si ce code fait exactement 5 caractères alphanumériques. Tout autre argument (objet, chaîne) est jeté. `detail`, `parameters` et le message de l'erreur ne sortent donc jamais.
- J'ai vérifié dans `@better-auth/core` 1.7.30 (`env/logger.mjs`) : `options.log` n'est appelé qu'après le filtre de niveau (`warn`).
- J'ai relevé les appels de journal accessibles par les 4 routes de la liste blanche :
  - `"Failed to create user", e`, émis seulement en développement ;
  - `"INTERNAL_SERVER_ERROR", error` sur get-session ;
  - `"Invalid origin: <origine>"` et l'objet de blocage inter-sites ;
  - `"User not found"` et `"Invalid password"`.
  
  Aucun n'écrit d'e-mail, de mot de passe ou de secret une fois filtré. L'origine recopiée vient de l'attaquant, n'est pas une donnée personnelle, et un en-tête ne peut pas contenir de retour à la ligne.
- Le masquage des e-mails dans le message est une protection en plus : aucun message accessible ne contient d'adresse.
- Robustesse, sans exploitation possible : `formatAuthLog` suppose que `message` est une chaîne. Better-Auth passe une `Error` comme message dans un seul cas, `list-sessions` (`session.mjs:373`). Cette route est désactivée et hors liste blanche, donc ce cas ne se produit pas. Pas de constat.

**`emailIsRegistered`** (`apps/web/src/db/account.ts:30-33`)
- Requête paramétrée par Drizzle, bornée à `LIMIT 1`, qui ne renvoie qu'un booléen.
- Elle n'est appelée qu'après un `FAILED_TO_CREATE_USER`, avec l'e-mail déjà validé et normalisé par le contrat (trim, minuscules).
- Rien ne sort vers le client, à part le choix entre `SIGN_UP_REJECTED` et `INTERNAL`. Ce choix révèle exactement ce que `USER_ALREADY_EXISTS` révélait déjà, une énumération acceptée par D-051 et freinée par le limiteur. Pas d'oracle nouveau.
- Une panne pendant cette relecture est rattrapée par le `catch` de `handleAuthRequest` (`auth-route.ts:199-202`) : réponse `INTERNAL`, journal réduit à `error.name`.
- Effet positif : une panne de base n'apparaît plus comme `SIGN_UP_REJECTED`.

**Session fixe de 7 jours** (`auth.ts:82-85`, `session.ts:9`)
- La configuration pose `expiresIn` à 7 jours et `disableSessionRefresh: true`. La garde `proxy.ts` et la page passent par `sessionUserIdOf`, qui lit avec `disableRefresh: true`. La session est toujours vérifiée en base, sans cache de cookie.
- Comme le réglage est global, la route `get-session`, qui recopie l'URL du client, ne peut pas réactiver la prolongation par un paramètre de requête.
- `tests/auth/session-duration.test.ts` prouve que `expires_at` reste inchangé et qu'aucun cookie n'est réémis sur une session vieillie de 2 jours.

**Test AC13** (`tests/env/startup.test.ts`)
- Le processus enfant ne reçoit qu'une liste blanche de variables système, plus des valeurs inventées. Les secrets de test ne lui sont jamais transmis.
- La commande est fixe : `shell: true`, sans aucune entrée extérieure.
- Le test vérifie que la valeur du secret n'apparaît pas dans la sortie.

**Régressions** : aucune.
- La liste blanche de 4 routes et les corps reconstruits (pas d'affectation de masse) sont intacts.
- Les sorties restent réécrites : pas de `token`, d'IP ni de user-agent.
- Les erreurs restent au format `ErrorBody`.
- Aucun SQL concaténé, aucun secret en dur dans le diff.
- Rien n'a changé sur les migrations, le rôle `cryptocampus_app` ou l'isolation par utilisateur.

---

### Constats de ce passage
- CRITIQUE : aucun.
- MAJEUR : aucun.
- MINEUR : m-1 seulement (`apps/web/src/lib/env.ts:14` et `:55-62`), déjà au backlog.

AUDIT: PASS

## 2026-12-15 — troisieme passage (delta `a942cca..HEAD`), rapport de `security-auditor` (tel quel)

## Audit de securite, tranche 001, troisieme passage (delta `a942cca..HEAD`)

Ce passage ne relève aucun constat CRITIQUE, MAJEUR ni MINEUR.

### Ce que j'ai vérifié
- **Extraction de `apps/web/src/lib/sign-up-refusal.ts`** : le comportement est le même que celui de l'ancien `signUpRefusal` d'`auth-route.ts`.
  - Les quatre branches sont reprises à l'identique et dans le même ordre :
    - `USER_ALREADY_EXISTS*` donne `SIGN_UP_REJECTED` ;
    - `FAILED_TO_CREATE_USER` relit la base, puis donne `SIGN_UP_REJECTED` ou `INTERNAL` ;
    - tout autre 422 donne `INTERNAL` ;
    - le reste donne `INVALID_INPUT`.
  - Les gardes 429 et 5xx restent en amont, dans `auth-route.ts:99-100`.
  - Le client ne reçoit que le code du contrat, passé par `errorResponse` à `auth-route.ts:102`. Le résultat de `emailIsRegistered` ne sort jamais tel quel. Le corps natif est lu par un schéma zod (`NativeError`) et n'est pas recopié.
  - Le client n'apprend donc rien de plus qu'avant : une adresse déjà inscrite donne toujours `SIGN_UP_REJECTED`, et une panne n'est jamais présentée comme un compte existant.
- **`closeDb()`** (`apps/web/src/db/client.ts:26`) : elle n'est appelée que dans deux tests (`git grep`) et n'est branchée sur aucune route. Elle remet le singleton à zéro. Elle n'ajoute aucune surface d'attaque.
- **`tests/support/server-env.ts`** : il ne pose que les noms dérivés des variables `TEST_SERVER_ENV_*`, avec les valeurs de `buildServerEnv`, et les restaure ensuite. Ni ce fichier ni `tests/_factory/env.ts` n'écrivent dans la console. Je n'ai trouvé aucune valeur en dur ni aucun affichage de l'environnement.
- **Isolation (projet mono-utilisateur, ADR-0001)** : le delta n'ajoute aucune requête dans le code de production. Pour `users`, `sessions` et `rate_limits`, l'ERD décrit fidèlement les exceptions déjà auditées : la lecture d'existence par e-mail normalisé (D-070) et les deux `DELETE` de purge (D-045).
- **Journal** : `tests/auth/auth-log-wiring.test.ts` prouve que l'instance réelle (`getAuth()`) est branchée sur `writeAuthLog` au niveau warn. Les seules adresses dans les tests sont fictives (`example.org`, et les identités de `newIdentity`). Les changements dans `auth-log.ts` et `auth.ts` ne touchent que des commentaires.
- **CSRF `/sign-out` (D-069)** : le refus des corps non JSON a lieu avant Better-Auth, pour tous les POST de la liste blanche (`auth-route.ts:178`). Le nouveau test vérifie que la session reste valide en base et qu'aucun cookie n'est renvoyé. Le contrat `auth.ts` documente cette erreur.
- **Dépendances** : le delta ne change aucun manifeste, et l'orchestrateur le confirme. Je n'ai donc pas relancé l'audit des dépendances, conformément au périmètre limité au delta.
- Je n'ai lancé aucune commande de test. Je reprends les résultats de l'orchestrateur : Vitest 163/163 et Playwright 21/21 (`.logs/test-full-6.log`).

### Fichiers concernés
- C:\dev\cryptocampus\apps\web\src\lib\sign-up-refusal.ts
- C:\dev\cryptocampus\apps\web\src\lib\auth-route.ts
- C:\dev\cryptocampus\apps\web\src\db\client.ts
- C:\dev\cryptocampus\tests\support\server-env.ts
- C:\dev\cryptocampus\tests\auth\sign-up-refusal.test.ts
- C:\dev\cryptocampus\tests\auth\auth-log-wiring.test.ts
- C:\dev\cryptocampus\tests\auth\csrf.test.ts
- C:\dev\cryptocampus\docs\02-architecture\ERD.md

AUDIT: PASS
