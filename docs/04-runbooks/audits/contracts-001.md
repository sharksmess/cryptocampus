# Contrats — tranche 001

## 2026-12-14 — rapport de `contract-guardian` (tel quel)

Rapport contract-guardian, tranche 001 (`slice/001-compte-mise-en-ligne`, `git diff main...HEAD`). Lecture seule, aucun fichier ecrit, `pnpm test` non lance.

## Resultat
Aucune rupture. Premiere tranche : aucun contrat deploye avant elle. Le critere appliqué est donc la conformite au contrat ecrit (`docs/02-architecture/api-contracts/{auth,common}.ts` et ERD), plus la tracabilite des ecarts. Les fichiers de contrat n'ont pas ete modifies par la tranche (`git diff` vide sur `api-contracts/` et sur l'ADR-0005).

## Routes `/api/auth/*` (`apps/web/src/lib/auth-route.ts`)
- **Route et liste blanche.** `apps/web/src/app/api/auth/[...all]/route.ts:6-7` delegue a `handleAuthRequest`. La liste blanche est aux lignes 170-175 : sign-up, sign-in, sign-out, get-session. Tout autre chemin renvoie 404 sans corps (ligne 181). Cette reponse 404 n'est pas un `ErrorBody`, mais le contrat ne couvre que les routes listees.
- **Sign-up (lignes 101-115).** Conforme.
  - L'entree est validee par `SignUpInput` du contrat, importe via `@contracts/auth`. L'email est normalise (trim, minuscules) par le schema.
  - Echec de schema ou JSON illisible : 400 `INVALID_INPUT`, avec `fields` en noms seuls, jamais de valeur (lignes 38-46, 103, 105).
  - Adresse deja inscrite : 400 `SIGN_UP_REJECTED`, message unique (lignes 95-99, 113).
  - Sortie `{ user: { id, email, ageConfirmedAt } }` conforme a `SignUpOutput` / `PublicUser` (ligne 90). `ageConfirmedAt` vient de la base (`ageDeclaredAtOf`, `apps/web/src/db/account.ts:22-29`), donc horodatage serveur (CA-01.6). Le jeton reste dans le cookie, jamais dans le corps.
  - Le corps envoye a Better-Auth est reconstruit (ligne 108 : `name: ""`, `ageDeclared: true`), donc aucun champ client ne passe.
- **Sign-in (lignes 117-137).** Conforme. `SignInInput` est valide, 401 `INVALID_CREDENTIALS`, 429 `RATE_LIMITED`, sortie `SignInOutput`. La purge D-045 est faite apres succes et un echec de purge ne bloque pas la connexion.
- **Sign-out (lignes 139-146).** Conforme. Reponse `{ success: true }` conforme a `SignOutOutput`, corps client ignore. L'idempotence sans session (200) est declaree par le contrat et couverte par `tests/auth/sign-out.test.ts` (vert d'apres le resultat transmis).
- **ErrorCode et statuts.** `errorStatus` de `common.ts` est utilise tel quel (ligne 35). Les six codes ont un message francais (lignes 22-29). Les erreurs natives non mappees tombent en 400 `INVALID_INPUT` et les 5xx en 500 `INTERNAL`, sans fuite de detail.
- **Contrats importes, jamais copies.** `tests/support/contracts.ts` re-exporte les schemas de `docs/` sans copie, et les tests de sign-up, sign-in et sign-out les utilisent.

## Ecarts a la lettre des contrats ecrits (tous additifs, consignes)
1. **429 `RATE_LIMITED` sur `POST /sign-up/email`.** `auth.ts:35-41` ne liste que 400/400 pour cette route. `auth.ts` et le commentaire de `ErrorCode` (`common.ts:~41`, « limiteur de connexions ») n'ont pas ete mis a jour. Ajout d'un cas d'erreur, donc non cassant. Il est consigne par D-051 (decision humaine) et par la fiche de tranche `docs/03-slices/001-compte-mise-en-ligne.md:47` et `:61` (AC6). `apps/web/src/lib/auth.ts:92` configure la regle `/sign-up/email` a 3 par 15 minutes. Compatibilite : un client qui traite deja 429 en connexion n'est pas affecte. Recommandation : reporter 429 dans le commentaire de `SignUp` de `auth.ts` et dans `ErrorCode`.
2. **`GET /api/auth/get-session`** (`auth-route.ts:148-166`). Le contrat ne fixe pas cette forme. La route renvoie `null` (200) sans session, sinon `{ user: { id, email }, session: { expiresAt } }`, sans jeton, IP ni navigateur. L'ecart est consigne : fiche de tranche `:50`, journal `001-progress.md:41`, D-056. Contrairement a `PublicUser`, la reponse n'a pas `ageConfirmedAt`, et elle n'a pas de schema Zod partage dans `docs/`. Nouvelle surface, donc non cassante, mais la forme devient contractuelle des qu'un client la consomme. Recommandation : ajouter `SessionOutput` a `auth.ts` dans une tranche ulterieure.
3. **Corps invalide refuse avant le limiteur** (ne compte pas), D-058. Le contrat dit « 4e tentative » sans preciser. Consigne.
4. **Ordre de verification de la session sur sign-out** : le contrat mentionne « session valide » en tete de route mais 200 sans session dans l'idempotence. Le code suit l'idempotence, ce qui est coherent.

## ERD et schema Drizzle (`apps/web/src/db/schema.ts`, migrations `0000` et `0001`)
- **Tables et colonnes.** `users`, `sessions`, `accounts`, `verifications` et `rate_limits` correspondent colonne par colonne a l'ERD (types, `timestamptz`, NOT NULL, defauts, nullabilite, UUIDv7). Les contraintes CHECK, index uniques, index partiel `accounts_user_credential_key` et FK en cascade sont conformes. `rate_limits.last_request` est en bigint (E-14).
- **Absence de rupture de schema.** Les migrations `0000` et `0001` sont les premieres de l'historique et aucune colonne existante n'est modifiee ni supprimee. Les droits de `0001` suivent la section « Roles Postgres » de l'ERD : pas de DELETE sur `users` et `accounts`, DELETE sur `sessions`, `verifications` et `rate_limits`.
- **Ecarts documentes dans l'ERD (section « Ecarts constates a l'installation »).** Ils sont coherents avec le code : emplacement des migrations, creation du role compatible Neon, noms des contraintes (verifies contre `schema.ts`), cle du limiteur `<ip>|<chemin>`, compteur atomique, inscription en transaction.
- **Ecart non consigne dans l'ERD (documentation obsolete, pas une rupture).**
  - L'ERD (colonne `users`, ~lignes 119-121) decrit un `hooks.before` sur `/sign-up/email` pour valider le corps et forcer `name`. Le code utilise une route enveloppe. Le choix est consigne en D-056 et dans `auth-route.ts:1-13`, mais le texte de l'ERD n'est pas mis a jour.
  - L'ERD (`rate_limits` et E-18) ne mentionne que la regle `/sign-in/email`. Or `apps/web/src/lib/auth.ts:92` ajoute `/sign-up/email` (D-051), sans mise a jour de l'ERD. Les deux sont purement documentaires et sans effet de schema.

## Types partages
`PublicUser`, `ErrorBody`, `ErrorCode` et `errorStatus` sont importes depuis `docs/02-architecture/api-contracts/` via l'alias `@contracts`. Aucune copie locale, aucun type elargi ou retreci.

## Compatibilite
Aucune rupture : pas d'ADR de migration requis. Les points 1 et 2 ci-dessus sont a reporter dans `auth.ts` et l'ERD (documentation) avant ou pendant la tranche suivante.

CONTRACTS: PASS

## 2026-12-15 — second passage, rapport de `contract-guardian` (tel quel)

Rapport contract-guardian, second passage, tranche 001 (`slice/001-compte-mise-en-ligne`). Lecture seule, `pnpm test` non lance. Resultats pris tels que transmis : Vitest 154/154, Playwright 21/21.

## Ecarts du premier passage
1. **429 `RATE_LIMITED` sur `/sign-up/email` : resolu.** `docs/02-architecture/api-contracts/auth.ts:38-39` le declare maintenant, et `common.ts` mentionne les inscriptions (D-051) dans le commentaire de `RATE_LIMITED`.
2. **ERD obsolete : resolu.**
   - L'ERD decrit la route enveloppe (D-056) a la place du `hooks.before`.
   - Il liste la regle `/sign-up/email` du limiteur (3 par 15 minutes) et la cle `/sign-up/email`.
   - La mention de la regle d'inscription dans E-18 n'est pas visible dans le diff : je ne l'ai pas verifiee.
3. **`GET /get-session` sans schema Zod partage : toujours ouvert.** Ce n'est pas une rupture. Le schema reste a ajouter dans une tranche ulterieure.

## Verification des changements demandes
- **Aucun schema modifie.** `git diff 6b1e84f..HEAD` sur `api-contracts/` ne montre que des commentaires : +2 lignes dans `auth.ts` (le 429) et 1 ligne dans `common.ts`. Les valeurs de `ErrorCode` et de `errorStatus`, ainsi que `SignUpInput`, `SignInInput`, `PublicUser` et `SignOutOutput`, sont intacts.
- **Refus du corps non JSON** (`apps/web/src/lib/auth-route.ts:177-181` et l'appel autour de la ligne 196, D-065 et D-069).
  - Tout POST de la liste blanche dont le media type n'est pas `application/json` recoit 400 `INVALID_INPUT`, avant Better-Auth et avant le limiteur. Le parametre `charset` est tolere.
  - Pour `/sign-up/email` et `/sign-in/email`, c'est un cas du 400 `INVALID_INPUT` (corps hors schema) deja declare. Pas de rupture.
- **`/sign-out` : nouvel ecart, additif et sans rupture.**
  - Le contrat (`auth.ts:78-83`) declare « Idempotence : oui (sans session, renvoie 200 sans effet) » et ne prevoit aucune erreur 400. Il est donc muet sur le cas ou le corps n'est pas JSON.
  - Le code renvoie desormais 400 `INVALID_INPUT` pour un POST sans `content-type: application/json`, avec ou sans session. C'est un nouveau cas d'erreur sur une route existante, pas une suppression : le code et le schema de sortie du chemin nominal ne changent pas.
  - Le seul client connu, `apps/web/src/components/SignOutButton.tsx:16-21`, envoie `content-type: application/json` et `body: "{}"`. Il n'est pas affecte. Je n'ai trouve aucun autre appelant dans `apps/`.
  - Aucune integration tierce ni client mobile n'existe : premiere tranche, rien de deploye avant. Aucune compatibilite a prevoir.
  - Recommandation : ajouter dans le commentaire de `SignOut` (`auth.ts`) la ligne « 400 INVALID_INPUT : corps non JSON ». C'est de la documentation.
  - Couverture : `tests/auth/csrf.test.ts:104-135` couvre le text/plain, le form-urlencoded et le `application/json; charset`. Ma recherche sur `sign-out` dans ce fichier ne renvoie rien, donc le 400 sur `/sign-out` n'a pas de test dedie. `sign-out.test.ts` couvre l'idempotence. Si D-069 doit etre prouve pour sign-out, c'est un manque de test, pas de contrat.
- **`SIGN_UP_REJECTED` restreint** (`auth-route.ts:94-110`, `db/account.ts`, D-070).
  - Les codes natifs `USER_ALREADY_EXISTS` donnent toujours 400 `SIGN_UP_REJECTED`.
  - `FAILED_TO_CREATE_USER` donne `SIGN_UP_REJECTED` si l'adresse existe en base, sinon 500 `INTERNAL`.
  - Un 422 natif donne desormais 500 `INTERNAL`. Avant, il donnait `SIGN_UP_REJECTED`.
  - Le contrat declare `SIGN_UP_REJECTED` uniquement pour « e-mail deja inscrit » (`auth.ts:36-37`) : le code s'y conforme mieux qu'avant. Le 500 `INTERNAL` est dans le contrat de `ErrorCode`. Pas de rupture.
  - `emailIsRegistered` relit seulement l'existence et n'expose rien tel quel.
  - Limite documentee en D-070 : le cas de panne sans adresse en base n'a pas de test.
- **Session fixe de 7 jours** (`auth.ts` : `expiresIn` 7 jours et `disableSessionRefresh`, avec `session.ts` en `disableRefresh`, D-066).
  - Aucun contrat d'API ni colonne n'est touche. Le grep `7 jours|expiresIn` ne trouve rien dans `docs/02-architecture`, donc l'ERD et l'API ne fixent pas de duree.
  - L'ADR-0005 point 4 est cite par D-066 et par D-057, remplacee. Je n'ai pas relu son texte : si la duree y est ecrite avec la prolongation, l'alignement est a verifier cote documentation.
  - L'ERD ne fixe pas de duree, il n'y a donc pas de rupture d'ERD.
- **Journal Better-Auth** (`auth-log.ts`, D-067 et D-070). Interne : aucune forme de reponse ni evenement consomme n'est touche.
- **ERD et schema de base.** `git diff` sur `apps/web/src/db` : seul `account.ts` change (une lecture ajoutee). Aucune migration, aucune colonne touchee.

## Conclusion
Aucune rupture. Les ecarts du premier passage sont resolus, sauf l'absence de schema pour `get-session` (non cassant). Un nouvel ecart additif : le 400 `INVALID_INPUT` sur `/sign-out` pour un corps non JSON, absent du commentaire de contrat. Documentation recommandee, sans ADR de migration.

CONTRACTS: PASS
