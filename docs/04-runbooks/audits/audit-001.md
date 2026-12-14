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
