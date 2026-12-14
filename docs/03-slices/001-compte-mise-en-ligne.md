# 001 — Compte, connexion et mise en ligne privee

Statut : **contrat valide par l'humain le 2026-12-14** (D-050), avec ses reponses a Q-1, Q-2 et Q-3 (D-051 a D-053) ; tranche menee avec l'humain (D-047). Redige le 2026-12-14 depuis le PRD (US-01, US-02, US-03.1, US-03.2, US-10, US-12, US-13), les contrats `auth.ts` et `common.ts`, l'ERD, ADR-0001, ADR-0003, ADR-0005, ADR-0006 et `docs/04-runbooks/consigne-tranche-001.md`.

## Capacite
En tant qu'adulte debutant, je peux creer mon compte en declarant avoir 18 ans ou plus, me connecter et me deconnecter, afin de retrouver mon parcours ; et le site tourne en prive sur Vercel + Neon (UE), deploye a chaque fusion.

## Perimetre
- **Touche** :
  - application Next.js `apps/web` (App Router) : pages `/` (accueil), `/inscription`, `/connexion`, `/parcours` (vide, avec l'avertissement) ; route Better-Auth `/api/auth/[...all]` ; garde des pages protegees ;
  - Better-Auth (e-mail et mot de passe), hooks de validation Zod et de reecriture des erreurs, limiteur en base, purge a la connexion ;
  - schema Drizzle et migrations : `users`, `sessions`, `accounts`, `verifications`, `rate_limits` ; role `cryptocampus_app` et droits table par table (migration personnalisee) ;
  - generateur UUIDv7 interne (ADR-0006) ; schema des variables d'environnement ;
  - socle d'outillage : `package.json` racine, `pnpm-workspace.yaml`, `vitest.config.ts`, `playwright.config.ts`, script `check`, `apps/web/vercel.json` (`fra1`), etapes de la CI propres au projet (`ci:db-setup`, navigateur Playwright), environnement factice de `ci/build.env` ;
  - mandataire de test qui ecrase `X-Forwarded-For` (ADR-0005) ;
  - documentation : ADR-0007 (dependances de la V1), ERD (ecarts constates a l'installation), registre, journal, procedure de mise en ligne `docs/04-runbooks/mise-en-ligne.md`, script versionne de migration de production (sans secret).
- **NE touche PAS** :
  - table `lesson_progress`, module de progression, routes `/api/progress/*`, contenu des lecons, quiz, mascotte → tranche 002 et suivantes ;
  - le parcours n'affiche **aucune** lecon ni emplacement factice : un message d'attente et l'avertissement seulement → 002 ;
  - reinitialisation de mot de passe, verification d'adresse, tout envoi d'e-mail (H-03) → prealable a `release` ;
  - suppression de compte, pages legales, en-tetes de securite, limite de connexion par compte (D-022) → prealables a `release` ;
  - connexion par fournisseur tiers, second facteur, page de profil, modification d'e-mail ou de mot de passe → hors V1 ;
  - `stack.json` (gele), `tests/_factory/*` (outillage de l'usine, lu et utilise, jamais modifie), `.gates/*.approved`.

## Dependances
- Tranches devant etre closes avant celle-ci : aucune. Architecture approuvee (D-046).

## Contrat de donnees
Conforme a l'ERD, tables Better-Auth et limiteur seulement. Toute divergence constatee a l'installation de Better-Auth (nom d'option, champ en plus) met a jour l'ERD dans la meme PR.

| Table | Colonnes ajoutees / modifiees | Contraintes et index |
|---|---|---|
| `users` | creee : `id` uuid (UUIDv7), `name`, `email`, `email_verified`, `image`, `age_declared`, `age_declared_at`, `created_at`, `updated_at` | PK ; UNIQUE `email` ; CHECK `email = lower(email)`, `char_length(email) <= 254`, `name = ''`, `image IS NULL`, `age_declared = true` ; `age_declared_at` DEFAULT `now()` |
| `sessions` | creee : `id`, `user_id`, `token`, `expires_at`, `ip_address`, `user_agent`, `created_at`, `updated_at` | FK `users` ON DELETE CASCADE ; UNIQUE `token` ; index `user_id` ; CHECK `ip_address IS NULL`, `user_agent IS NULL` (D-043) |
| `accounts` | creee : colonnes Better-Auth (ERD) | FK `users` ON DELETE CASCADE ; CHECK `provider_id = 'credential'`, mot de passe obligatoire pour `credential` ; UNIQUE (`provider_id`, `account_id`) ; UNIQUE partiel (`user_id`) WHERE `provider_id = 'credential'` |
| `verifications` | creee, vide en V1 | index `identifier` ; aucune FK |
| `rate_limits` | creee : `id`, `key`, `count`, `last_request` (bigint, E-14) | UNIQUE `key` ; CHECK `count >= 0` ; aucune FK |
| role `cryptocampus_app` | migration personnalisee idempotente (ERD, Roles Postgres) | `LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE` ; droits : `users`, `accounts` SELECT/INSERT/UPDATE ; `sessions`, `verifications`, `rate_limits` SELECT/INSERT/UPDATE/DELETE ; aucun mot de passe en migration |

Les cinq tables entrent dans `TEST_RLS_EXEMPT_TABLES` (ADR-0001) ; `TEST_APP_ROLES=cryptocampus_app`.

## Contrat d'API
Schemas : `docs/02-architecture/api-contracts/auth.ts` et `common.ts`, importes tels quels par le code et les tests (aucune copie). Corps d'erreur : `ErrorBody`.

| Route | Methode | Entree | Sorties | Role minimal | Idempotent sur |
|---|---|---|---|---|---|
| `/api/auth/sign-up/email` | POST | `SignUpInput` (`email`, `password`, `ageConfirmed: true`) ; tout autre champ retire | 200 `SignUpOutput` + cookie de session ; 400 `INVALID_INPUT` ; 400 `SIGN_UP_REJECTED` ; 429 `RATE_LIMITED` (D-051) | visiteur | non (second appel : `SIGN_UP_REJECTED`) |
| `/api/auth/sign-in/email` | POST | `SignInInput` | 200 `SignInOutput` + cookie ; 400 `INVALID_INPUT` ; 401 `INVALID_CREDENTIALS` ; 429 `RATE_LIMITED` | visiteur | etat des donnees (nouvelle session a chaque succes) |
| `/api/auth/sign-out` | POST | aucune | 200 `SignOutOutput` | aucun (sans session : 200 sans effet) | oui |
| `/api/auth/get-session` | GET | cookie | session de l'utilisateur du cookie, ou `null` | aucun | oui (lecture) |
| autres chemins `/api/auth/*` exposes par Better-Auth | * | — | ceux qui ne servent pas la V1 (mise a jour d'utilisateur, changement d'e-mail, etc.) sont desactives ou neutralises ; la liste exacte est consignee dans le journal | — | — |
| `/parcours` | GET (page) | cookie | 200 ; sans session valide : 307 vers `/connexion` | apprenant | oui |

## Criteres d'acceptation
<!-- Format lu par scripts/close-slice.sh : « - [ ] AC1 — titre », coche « - [x] » une fois prouve. -->
- [ ] AC1 — Inscription nominale (CA-01.1, CA-01.6) : e-mail valide, mot de passe de 12 caracteres et `ageConfirmed: true` creent le compte et ouvrent une session (cookie `HttpOnly`, `Secure`, `SameSite=Lax`) ; `users.age_declared = true` et `age_declared_at` est pose par le serveur (un horodatage envoye par le client est ignore) ; dans le navigateur, l'utilisateur arrive sur `/parcours`.
- [ ] AC2 — Refus de formulaire (CA-01.2, CA-01.4) : case d'age absente, `false` ou `"true"` (chaine) ; e-mail mal forme ; mot de passe de 11 caracteres ou de plus de 128 → 400 `INVALID_INPUT`, message en francais, champs fautifs nommes sans leur valeur ; aucune ligne creee dans `users` ni `accounts`.
- [ ] AC3 — E-mail deja inscrit (CA-01.3), cas limites doublon et concurrence : une seconde inscription avec le meme e-mail, y compris en casse differente ou entoure d'espaces, renvoie 400 `SIGN_UP_REJECTED` avec un message qui ne dit pas que l'adresse existe ; deux inscriptions concurrentes avec le meme e-mail creent exactement un compte, l'autre recoit `SIGN_UP_REJECTED` (jamais 500). Message generique (D-051) : « Inscription impossible avec ces informations. Si tu as deja un compte, connecte-toi. » (accents compris a l'ecran). Limite connue et acceptee : sans e-mail, le refus revele qu'un compte existe ; il est freine par la limite d'inscription d'AC6.
- [ ] AC4 — Donnees minimales et secrets (CA-01.5, E-04, E-05, D-043, ADR-0006) : le mot de passe n'apparait en clair ni en base (`accounts.password` est un hache scrypt) ni dans aucune reponse ; `name`, `image`, `userId`, `id` envoyes par le client sont ignores (`users.name = ''`, `image` NULL) ; `sessions.ip_address` et `user_agent` sont NULL ; les identifiants des lignes Better-Auth sont des UUIDv7 ; le generateur UUIDv7 est teste (version, variante, unicite, ordre croissant).
- [ ] AC5 — Connexion (CA-02.1, CA-02.2) : bons identifiants → 200 et cookie de session, l'e-mail etant insensible a la casse ; mauvais mot de passe et e-mail inconnu → 401 `INVALID_CREDENTIALS`, corps strictement identiques.
- [ ] AC6 — Limiteur par IP (CA-02.3, ADR-0005, D-022, D-042, D-051), par le mandataire qui ecrase `X-Forwarded-For` comme Vercel : 3 tentatives de connexion depuis une meme IP passent le limiteur, la 4e recoit 429 `RATE_LIMITED`, y compris avec un `X-Forwarded-For` different a chaque essai ; **meme regle pour l'inscription** (`/sign-up/email` : 3 par IP sur 15 minutes, la 4e en 429, meme mecanisme, compteur distinct de celui de la connexion) ; une fois la fenetre de 15 minutes ecoulee (horodatage recule en base), une tentative passe a nouveau ; une requete sans IP determinable est refusee, jamais exemptee du limiteur ; le limiteur est actif (`enabled: true`, stockage en base) dans la configuration de test.
- [ ] AC7 — Purge a la connexion (D-045) : une connexion supprime les lignes `rate_limits` de plus de 24 heures et les sessions expirees depuis plus de 30 jours ; les lignes plus recentes et les sessions actives sont conservees.
- [ ] AC8 — Deconnexion (CA-02.4) : la session est supprimee en base ; l'ancien cookie sur `/parcours` redirige (307) vers `/connexion` et `get-session` renvoie `null` ; une deconnexion sans session renvoie 200 sans effet.
- [ ] AC9 — Pages protegees (CA-03.1) : `/parcours` sans cookie, avec un cookie forge ou avec une session expiree redirige (307) vers `/connexion`. *(CA-03.2 : aucune route de donnees n'existe en 001 ; il est couvert par la tranche 002, qui cree la premiere.)*
- [ ] AC10 — Exigences transverses des pages (US-10, US-12, CA-12.6) : sur `/`, `/inscription`, `/connexion` et `/parcours`, l'avertissement (contenu pedagogique, pas un conseil en investissement ; crypto-actifs risques, perte possible de tout le capital) est visible a 360 px sans action ; aucun defilement horizontal a 360 px ; zero violation axe WCAG 2.1 AA ; le parcours inscription → parcours → deconnexion → connexion se fait au clavier seul ; textes en francais accentue ; messages d'erreur annonces aux lecteurs d'ecran.
- [ ] AC11 — **Isolation tenant (entre comptes, ADR-0001)** : avec deux comptes reels A et B, la session de B ne donne acces qu'a B (`get-session`, `/parcours`) ; un `userId` ou un `id` de A place dans un corps de requete est sans effet ; la deconnexion de B n'invalide pas la session de A ; aucune route n'accepte d'identifiant utilisateur en entree.
- [ ] AC12 — Base et role applicatif (D-038, ERD) : les migrations creent les cinq tables avec leurs contraintes (une insertion directe qui viole un CHECK echoue) ; `cryptocampus_app` a exactement les attributs et droits du contrat de donnees (`db-catalog.test.ts` vert avec les cinq tables exemptees) ; le serveur de test se connecte sous `cryptocampus_app`, jamais sous le role proprietaire.
- [ ] AC13 — Environnement valide (CLAUDE.md, ADR-0005) : le serveur refuse de demarrer si une variable requise manque ou est invalide (`DATABASE_URL`, `BETTER_AUTH_SECRET` de moins de 32 caracteres, `BETTER_AUTH_URL`, cible de deploiement absente ou inconnue) ; le message nomme la variable, jamais sa valeur ; la cible `vercel` n'est acceptee que sur Vercel.
- [ ] AC14 — Mise en ligne preparee (CA-13.1, CA-13.3, CA-13.4) : `apps/web/vercel.json` regle `regions: ["fra1"]` (test) ; aucun secret dans le depot (gitleaks en CI) ; l'etape Build de la CI passe avec le seul environnement factice de `ci/build.env` ; la procedure de mise en ligne et le script de migration de production sont versionnes, sans secret.

## Verifications apres fusion (fiche de preuves, section « Complements »)
Faites sur le deploiement de production, apres la fusion par l'humain, et consignees par une branche `docs/` livree par `ship-branch.sh` (consigne, « Fin de tranche ») :
1. **Region** : `fra1` effective, relevee par l'humain (en-tete `x-vercel-id` ou tableau de bord). Ecart = arret.
2. **Acces prive** (CA-13.2) : Vercel Authentication sur « All Deployments » (disponible sur Hobby d'apres la documentation Vercel mise a jour le 2026-09-15) ; en navigation privee, le domaine de production demande une connexion Vercel avant toute page.
3. **Limiteur en production** : 3 connexions, la 4e en `429`, avec un `X-Forwarded-For` force different a chaque essai.
4. **Role applicatif sur Neon** : requete de controle dans l'editeur SQL de Neon, `cryptocampus_app` non membre de `neon_superuser`, sans `BYPASSRLS`.
5. **Parcours complet** : inscription, parcours, deconnexion, connexion sur le domaine de production.

## Anti-regression
- Outillage de l'usine : `tests/_factory/db-catalog.test.ts` reste vert (role, exemptions RLS, `SECURITY DEFINER`).
- Contrats : `contract-guardian` compare la tranche a `auth.ts` et `common.ts`, qui ne sont pas modifies.
- Aucune tranche anterieure : premiere tranche du projet.

## Gestes humains prevus (arrets)
Chacun est demande dans un rapport : but, etapes ecran par ecran avec le **nom** des variables et l'endroit ou trouver leur valeur, verification sans secret.
1. Avant les tests : completer `.env.test.local` (nouvelles cles `TEST_APP_ROLES`, `TEST_RLS_EXEMPT_TABLES`, `TEST_SERVER_ENV_*`, role applicatif de test) ; les noms sont donnes, jamais les valeurs.
2. Avant la fusion : sur Neon, definir le mot de passe de `cryptocampus_app` ; jouer les migrations de production (Q-2) ; verifier le role.
3. Avant la fusion : sur Vercel, relier le depot (dossier racine `apps/web`), saisir les variables secretes (dont `BETTER_AUTH_SECRET` de production genere par l'humain, distinct de celui des tests), activer Vercel Authentication « All Deployments ».
4. Apres la fusion : verifications en ligne ci-dessus.

## Commandes d'echafaudage prevues
Elles creent des fichiers par le shell, hors du controle du hook : `git status` est relu apres chacune.
- `pnpm add` / `pnpm add -D` (versions lues dans le registre a l'instant, `latest` stable ; Next.js sans avis connu au seuil modere) : `package.json`, `pnpm-lock.yaml`, `node_modules/` ;
- `pnpm db:generate` (et `drizzle-kit generate --custom` pour le role) : `apps/web/drizzle/` ;
- `pnpm exec playwright install chromium` : navigateur hors depot.
Pas de `create-next-app` : les fichiers de l'application sont ecrits un par un, dans le perimetre.

## Notes d'implementation
- **Dependances** (ADR-0007 dans la tranche, au registre) : `next`, `react`, `react-dom`, `better-auth`, `drizzle-orm`, `pg`, `zod` ; developpement : `drizzle-kit`, `typescript`, `@types/*`, `vitest`, `@playwright/test`, `@axe-core/playwright`, `eslint` et sa configuration Next. Pilote `pg` (deja utilise par l'outillage de test de l'usine) sur la chaine *pooled* de Neon ; option a evaluer dans l'ADR : `@neondatabase/serverless`.
- **IP client** : lue dans `x-forwarded-for` (`advanced.ipAddress.ipAddressHeaders`). Better-Auth saute le limiteur quand il ne trouve pas d'IP : un hook ferme ce cas (AC6).
- **Limiteur et suite de tests** : toutes les connexions de la suite partagent l'IP du mandataire ; les tests remettent `rate_limits` a zero par la connexion d'administration entre deux cas, jamais en desactivant le limiteur.
- **Cookies** : `useSecureCookies` force a vrai, y compris en test (`localhost` est un contexte securise pour les navigateurs).
- **Cible de deploiement** : variable explicite (`DEPLOY_TARGET`, valeurs `vercel` ou `test-proxy`), validee par Zod au demarrage ; `vercel` exige `VERCEL=1`, pose par la plateforme.
- **Contrats importes depuis `docs/`** : la resolution de `zod` depuis `docs/02-architecture/api-contracts/` et la transpilation par Next sont reglees a l'installation et notees au journal.
- **Duree de session** : valeur par defaut de Better-Auth, notee au registre (ADR-0005, point 4).
- **Purge** (D-045) : hook apres connexion, deux requetes `DELETE` bornees, sous `cryptocampus_app`.
- Pieges connus de l'usine : `better-auth` saute son controle d'origine quand il se croit « en test » (Signet ; `buildServerEnv` retire `TEST`/`VITEST`) ; `next-env.d.ts` non versionne ; fichiers `.env*` de `apps/web` (regle `nextjs.md`).

## Reponses de l'humain (2026-12-14)
- **Q-1 → (b)** (D-051) : message generique et limite de 3 inscriptions par IP sur 15 minutes, meme mecanisme que la connexion.
- **Q-2 → oui** (D-052) : migrations de production lancees par l'humain depuis son poste, avant la fusion, par `scripts/db-migrate-prod.ps1`. La chaine d'administration est saisie par `Read-Host -AsSecureString` (absente de l'historique de PowerShell), jamais affichee, jamais ecrite sur le disque, et retiree de la memoire du processus a la fin. Migrations additives uniquement ; toute suppression passe par une decision humaine.
- **Q-3 → confirme** (D-053) : `/`, `/inscription`, `/connexion`, `/parcours`.
- Liste des fichiers (`.gates/scope-001.txt`) validee.

## Questions soumises a l'humain avec ce contrat (historique)
- **Q-1 — Inscription et existence d'un compte.** Sans e-mail envoye (H-03), une inscription qui echoue sur une adresse deja inscrite revele forcement l'existence du compte (une adresse libre, elle, reussit) : CA-01.3 ne peut garantir que l'absence de mention explicite. Options : (a) accepter cette limite, message generique (« Inscription impossible avec ces informations. Si tu as deja un compte, connecte-toi. ») et l'inscrire au registre ; (b) en plus, limiter l'inscription par IP comme la connexion (3 par 15 minutes), ce qui freine l'enumeration en masse. Recommandation : **(b)**, meme mecanisme que la connexion, sans cout pour un usage normal.
- **Q-2 — Migrations de production.** Proposition : l'humain les joue **avant la fusion**, depuis son poste, par un script versionne (`scripts/db-migrate-prod.ps1`) qui lui demande la chaine d'administration de Neon en saisie masquee et ne l'ecrit nulle part ; l'application ne tourne jamais avec cette chaine. Migrations additives seulement, pour qu'une PR refusee ne casse pas la version en ligne. Option ecartee : migration lancee par le build Vercel (la chaine d'administration vivrait chez Vercel).
- **Q-3 — Adresses des pages.** `/`, `/inscription`, `/connexion` (deja fixee par le contrat), `/parcours`. A confirmer ou corriger.
