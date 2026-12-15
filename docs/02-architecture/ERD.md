# ERD — cryptocampus

Version 1, redigee le 2026-12-14 par l'agent `db-architect` (phase 2, architecture). Statut : **proposition**, a valider avec le gate d'architecture. Les decisions E-01 a E-18 sont reportees au registre (D-024 a D-041) ; les questions Q-02 a Q-06 ont ete tranchees par l'humain le 2026-12-14 (D-042 a D-045, section « Questions tranchees ») ; Q-07 est la validation de ce document au gate d'architecture.

Sources : `stack.json` (Postgres, Drizzle, Better-Auth, `tenancy: single-user`), PRD V1 (Unite de compte, Donnees personnelles, US-01 a US-04, US-09, H-04, H-08, H-09), ADR-0001 (D-015), ADR-0003 (D-017 : Vercel, fonctions serverless en `fra1`, et Neon PostgreSQL en `aws-eu-central-1`), `.claude/rules/drizzle-postgres.md`.

**Consequences de l'hebergement sur le schema** (ADR-0003) :
- Fonctions serverless : aucune memoire partagee entre instances. **L'etat du limiteur de connexions vit en base** : table `rate_limits` du limiteur Better-Auth (`storage: "database"`), cle = adresse IP du client + chemin (D-022). Aucun limiteur par compte en V1 (D-022, option ecartee E-13).
- **La mise en veille de Neon (scale-to-zero) n'a aucun effet sur le schema** : elle ajoute une latence au premier acces apres inactivite, sans perte de donnees ni d'etat. Rien dans ce schema ne depend d'un etat de session Postgres (pas de `SET`, pas de RLS, pas de table temporaire, pas de verrou consultatif) : le passage par le pooler de connexions de Neon (mode transaction) est donc sans effet non plus.

## Perimetre de la base

**En base** : le compte (tables Better-Auth), la declaration d'age, la progression (une ligne par lecon terminee, avec le meilleur score), le limiteur de connexions.

**Hors base** (fichiers de contenu versionnes dans le depot) : lecons, ecrans, elements interactifs, questions, reponses, sources. La base ne reference le contenu que par le **slug de lecon** (`lesson_slug`). Les slugs de question et de reponse ne sont **jamais stockes** : aucune tentative n'est historisee (E-09), le serveur les valide contre le contenu puis ne garde que le score (CA-09.3, CA-09.6).

**Jamais en base** : date de naissance (D-008), nom, image, score de l'element interactif de L3 (H-08), position dans une lecon (H-04), detail des reponses d'une tentative.

## Conventions communes

- Noms de tables au pluriel, colonnes en `snake_case`. Cote Drizzle, les cles d'objet restent en camelCase (`emailVerified`) : l'adaptateur Better-Auth retrouve les champs par la cle Drizzle, la colonne SQL est libre (E-02).
- Cles primaires : `uuid`, valeur **UUIDv7** generee cote application par une fonction interne (E-03), pour nos tables comme pour celles de Better-Auth.
- Horodatages : `timestamptz` partout (`timestamp(..., { withTimezone: true })` en Drizzle). Seule exception : `rate_limits.last_request`, impose par Better-Auth (E-14).
- `NOT NULL` par defaut ; chaque colonne nullable est justifiee dans sa table.
- Toutes les contraintes (CHECK, UNIQUE, index partiels, FK) sont declarees dans le schema Drizzle (`check()`, `uniqueIndex().where()`, `references(..., { onDelete })`) et passent par `pnpm db:generate`. Seuls les roles et les droits (section « Roles Postgres ») passent par une migration personnalisee (`drizzle-kit generate --custom`).
- **Ne pas utiliser la sortie de `@better-auth/cli generate` telle quelle** : elle produit des `timestamp` sans fuseau, des `text` pour les identifiants et aucune des contraintes ci-dessous. Le schema Better-Auth est ecrit a la main d'apres ce document.

## Diagramme

```mermaid
erDiagram
    users ||--o{ sessions : "ouvre (ON DELETE CASCADE)"
    users ||--|| accounts : "a un identifiant mot de passe (ON DELETE CASCADE)"
    users ||--o{ lesson_progress : "termine (ON DELETE CASCADE)"

    users {
        uuid id PK "UUIDv7"
        text name "toujours '' (CHECK)"
        text email UK "minuscules (CHECK)"
        boolean email_verified "false en V1"
        text image "toujours NULL (CHECK)"
        boolean age_declared "CHECK = true"
        timestamptz age_declared_at "DEFAULT now()"
        timestamptz created_at
        timestamptz updated_at
    }
    sessions {
        uuid id PK "UUIDv7"
        uuid user_id FK
        text token UK
        timestamptz expires_at
        text ip_address "toujours NULL (D-043)"
        text user_agent "toujours NULL (D-043)"
        timestamptz created_at
        timestamptz updated_at
    }
    accounts {
        uuid id PK "UUIDv7"
        uuid user_id FK
        text account_id
        text provider_id "CHECK = 'credential'"
        text password "hache (scrypt Better-Auth)"
        text access_token "NULL en V1"
        text refresh_token "NULL en V1"
        text id_token "NULL en V1"
        timestamptz access_token_expires_at "NULL en V1"
        timestamptz refresh_token_expires_at "NULL en V1"
        text scope "NULL en V1"
        timestamptz created_at
        timestamptz updated_at
    }
    verifications {
        uuid id PK "UUIDv7"
        text identifier
        text value
        timestamptz expires_at
        timestamptz created_at
        timestamptz updated_at
    }
    lesson_progress {
        uuid id PK "UUIDv7"
        uuid user_id FK
        text lesson_slug "slug du contenu"
        integer best_score "0..question_count"
        integer question_count "> 0"
        timestamptz completed_at "1re soumission"
        timestamptz best_scored_at
    }
    rate_limits {
        uuid id PK "UUIDv7"
        text key UK "IP + chemin"
        integer count
        bigint last_request "ms epoch"
    }
```

`verifications` et `rate_limits` n'ont volontairement **aucune cle etrangere** vers `users` (justification dans chaque table).

---

## Tables Better-Auth

Better-Auth (adaptateur Drizzle, `provider: "pg"`) attend quatre modeles : `user`, `session`, `account`, `verification`, plus `rateLimit` parce que son limiteur est stocke en base (ADR-0003). Configuration retenue : `drizzleAdapter(db, { provider: "pg", usePlural: true, schema })`, les cles du schema passe etant `users`, `sessions`, `accounts`, `verifications`, `rateLimits`. Les champs ci-dessous sont **exactement ceux que Better-Auth lit et ecrit** ; ce que nous ajoutons est marque **[ajout]**, ce que nous contraignons en plus est marque **[contrainte projet]**.

A verifier a l'installation de Better-Auth (aucune dependance n'est encore installee, version a figer par la tranche 001) : le nom exact de l'option de generation d'identifiant (`advanced.database.generateId` dans les versions 1.3+), le comportement de `usePlural`, et la mise en minuscules de l'e-mail a l'inscription et a la connexion. Un test de la tranche 001 couvre chacun de ces trois points.

### users

| Colonne | Type | Contraintes | Remarque |
|---|---|---|---|
| `id` | `uuid` | PK | UUIDv7 fourni par `generateId` de Better-Auth (E-03) |
| `name` | `text` | NOT NULL, **[contrainte projet]** `CHECK (name = '')` | Champ exige par Better-Auth (`signUpEmail` le requiert). Le PRD interdit tout nom : le serveur passe toujours `''` (E-05) |
| `email` | `text` | NOT NULL, UNIQUE, **[contrainte projet]** `CHECK (email = lower(email))`, `CHECK (char_length(email) <= 254)` | Better-Auth met l'e-mail en minuscules ; le CHECK fait echouer bruyamment toute regression qui casserait l'unicite (CA-01.3) |
| `email_verified` | `boolean` | NOT NULL, DEFAULT `false` | Toujours `false` en V1 (aucun e-mail envoye, H-03) |
| `image` | `text` | NULL, **[contrainte projet]** `CHECK (image IS NULL)` | Nullable car Better-Auth le declare optionnel ; toujours NULL : aucune image de profil (donnees minimales) (E-05) |
| `age_declared` | `boolean` | NOT NULL, **[ajout]** `CHECK (age_declared = true)` | La declaration elle-meme (PRD : « vrai/faux »). La base refuse un compte sans declaration, meme si l'endpoint public de Better-Auth est appele directement (CA-01.2) (E-04) |
| `age_declared_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | **[ajout]** Horodatage de la declaration (CA-01.6), pose par l'horloge de la base dans la transaction d'inscription, jamais par le client (E-04) |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Ecrit aussi par Better-Auth |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Mis a jour par Better-Auth |

**Index** : UNIQUE sur `email` (recherche a la connexion et unicite de compte). Aucun autre.

**Declaration Better-Auth** des ajouts (`user.additionalFields`) :
- `ageDeclared: { type: "boolean", required: true, input: true }` : Better-Auth refuse une inscription ou le champ manque ; le CHECK refuse `false`. Avant Better-Auth, la route enveloppe de `/api/auth/*` (`apps/web/src/lib/auth-route.ts`, D-056 ; elle remplace le `hooks.before` prevu a l'origine) valide le corps de `/sign-up/email` par le contrat Zod (`z.literal(true)`) pour renvoyer le message francais et le code uniformes exiges par CA-01.2 et CA-01.3 : le CHECK est la derniere barriere, pas le chemin nominal (une violation de CHECK produit une erreur 500, pas un refus propre).
- `age_declared_at` **n'est pas declare** a Better-Auth : il n'est ni saisissable par le client ni modifiable par `/update-user`, et la valeur par defaut de la base le remplit. Le lire passe par notre module d'acces (aucun ecran ne l'affiche en V1).
- La meme route enveloppe ne transmet a Better-Auth qu'un corps reconstruit (`name = ''`, ni `image` ni autre champ du client) ; `/update-user` n'est pas expose (404 de la liste blanche, et route desactivee dans Better-Auth) ; les CHECK de `name` et `image` ferment le cas ou cette barriere serait retiree.

### sessions

| Colonne | Type | Contraintes | Remarque |
|---|---|---|---|
| `id` | `uuid` | PK | UUIDv7 |
| `user_id` | `uuid` | NOT NULL, FK `users(id)` ON DELETE CASCADE | Une session ne survit pas a son compte (E-08) |
| `token` | `text` | NOT NULL, UNIQUE | Jeton porte par le cookie. Better-Auth le stocke en clair : une fuite de la base permet de reprendre une session active (risque connu, borne par l'expiration) |
| `expires_at` | `timestamptz` | NOT NULL | |
| `ip_address` | `text` | NULL, **[contrainte projet]** `CHECK (ip_address IS NULL)` | Champ exige par le schema Better-Auth, **jamais rempli** (D-043) : le hook `databaseHooks.session.create.before` le met a NULL, la contrainte ferme l'oubli |
| `user_agent` | `text` | NULL, **[contrainte projet]** `CHECK (user_agent IS NULL)` | Idem (D-043) |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Index** : UNIQUE sur `token` (lecture de session a chaque requete authentifiee) ; index sur `user_id` (revocation des sessions d'un compte, et suppression en cascade sans parcours complet de la table).

### accounts

En V1 la seule methode est e-mail + mot de passe : Better-Auth cree une ligne `provider_id = 'credential'`, `account_id = <id utilisateur>`, avec le hache du mot de passe dans `password`.

| Colonne | Type | Contraintes | Remarque |
|---|---|---|---|
| `id` | `uuid` | PK | UUIDv7 |
| `user_id` | `uuid` | NOT NULL, FK `users(id)` ON DELETE CASCADE | (E-08) |
| `account_id` | `text` | NOT NULL | `text` et non `uuid` : pour un fournisseur tiers ce serait l'identifiant chez ce fournisseur |
| `provider_id` | `text` | NOT NULL, **[contrainte projet]** `CHECK (provider_id = 'credential')` | Le PRD exclut tout fournisseur tiers ; lever cette contrainte = migration + ADR (E-06) |
| `password` | `text` | NULL, **[contrainte projet]** `CHECK (provider_id <> 'credential' OR password IS NOT NULL)` | Nullable dans le schema Better-Auth (vide pour un fournisseur tiers) ; obligatoire pour `credential`. Hache scrypt (defaut Better-Auth), jamais en clair (CA-01.5) |
| `access_token` | `text` | NULL | Champ OAuth exige par le schema Better-Auth ; toujours NULL en V1 |
| `refresh_token` | `text` | NULL | Idem |
| `id_token` | `text` | NULL | Idem |
| `access_token_expires_at` | `timestamptz` | NULL | Idem |
| `refresh_token_expires_at` | `timestamptz` | NULL | Idem |
| `scope` | `text` | NULL | Idem |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Index** :
- UNIQUE (`provider_id`, `account_id`) : un meme identifiant chez un meme fournisseur ne peut appartenir qu'a un compte (Better-Auth ne le declare pas ; c'est pourtant un invariant).
- UNIQUE partiel (`user_id`) `WHERE provider_id = 'credential'` : un seul mot de passe par compte. Sert aussi d'index pour la cascade et la recherche par utilisateur.

### verifications

Table du noyau Better-Auth (verification d'adresse, reinitialisation de mot de passe). **Vide en V1** (aucun e-mail, H-03) ; elle sera utilisee par la tranche de reinitialisation de mot de passe, prealable a `release`.

| Colonne | Type | Contraintes | Remarque |
|---|---|---|---|
| `id` | `uuid` | PK | UUIDv7 |
| `identifier` | `text` | NOT NULL | Cle choisie par Better-Auth (souvent derivee de l'e-mail ou d'un jeton) |
| `value` | `text` | NOT NULL | |
| `expires_at` | `timestamptz` | NOT NULL | |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Index** : index sur `identifier` (Better-Auth recherche par identifiant).

**Pas de FK vers `users`** : Better-Auth ne rattache pas ces lignes a un utilisateur (l'identifiant est une chaine). Consequence : la tranche de suppression de compte devra aussi supprimer les verifications dont l'identifiant reference l'e-mail du compte supprime, ou s'en remettre a leur expiration (a noter dans cette tranche).

### rate_limits

**Limiteur de connexions de la V1 (CA-02.3), par adresse IP du client uniquement** (decision humaine D-022). C'est le limiteur integre de Better-Auth, configure en `rateLimit: { enabled: true, storage: "database", modelName: "rateLimit", customRules: { "/sign-in/email": { window: 900, max: 3 }, "/sign-up/email": { window: 900, max: 3 } } }` (fenetre de 15 minutes, D-042) (E-18). La regle `/sign-up/email` (3 inscriptions par IP sur 15 minutes, refusees ou reussies) freine l'enumeration des comptes par l'inscription (D-051). `enabled: true` est explicite : par defaut Better-Auth n'active son limiteur qu'en production, et CA-02.3 se teste limiteur actif. Sur Vercel, une memoire de processus n'est partagee ni entre instances ni entre deux invocations : le stockage `"memory"` ne limiterait presque rien. Champs imposes par Better-Auth.

**Construction de la cle** : par Better-Auth, non configurable, a partir de l'adresse IP du client et du chemin de l'endpoint (`/sign-in/email` pour les connexions, `/sign-up/email` pour les inscriptions). Chaque adresse a donc son propre compteur par endpoint. L'adresse est lue dans l'en-tete fourni par Vercel : Vercel **ecrase** le `X-Forwarded-For` envoye par le client (ADR-0003), d'ou la tenue de CA-02.3 « y compris quand chaque tentative porte un `X-Forwarded-For` different ».

**Ce que compte le limiteur** : toutes les requetes vers le chemin dans la fenetre, reussies ou non, pas seulement les echecs. Avec `max: 3`, la 4e requete de connexion d'une meme adresse dans la fenetre recoit `429`, quel que soit le mot de passe.

| Colonne | Type | Contraintes | Remarque |
|---|---|---|---|
| `id` | `uuid` | PK | UUIDv7 |
| `key` | `text` | NOT NULL, UNIQUE | Construite **par Better-Auth**, non configurable : adresse IP du client + chemin de l'endpoint. C'est une donnee personnelle |
| `count` | `integer` | NOT NULL, `CHECK (count >= 0)` | Requetes dans la fenetre courante |
| `last_request` | `bigint` | NOT NULL | Millisecondes depuis l'epoque, type impose par Better-Auth (exception a la regle `timestamptz`, E-14) |

**Index** : UNIQUE sur `key` (lecture et mise a jour par cle a chaque requete limitee).

**Source de l'adresse IP** : l'en-tete pose par Vercel (`advanced.ipAddress.ipAddressHeaders`, a configurer et tester dans la tranche 001 avec le nom d'en-tete documente par Vercel au moment de l'installation). Un en-tete que le client peut fixer ferait de ce limiteur un limiteur contournable a volonte.

**Limites connues** :
- **un attaquant qui dispose de nombreuses adresses IP** n'est pas freine sur un compte donne. C'est accepte en V1 : le limiteur par compte est ecarte par D-022 (E-13), sa reouverture est une decision prealable a `release` ;
- **la mise a jour du compteur n'est pas atomique** (Better-Auth lit puis ecrit le compteur par l'adaptateur) : une rafale de requetes **concurrentes** depuis une meme adresse peut depasser `max` de quelques requetes. Des tentatives successives, comme dans le test de CA-02.3, sont bien refusees a la 4e. Limite d'implementation de Better-Auth, signalee ici, pas corrigee par le schema ;
- **chaque requete limitee ecrit en base** : une lecture et une ecriture de plus par appel a `/api/auth/*`. Negligeable au dimensionnement du PRD (H-05).

**Purge** (D-045) : Better-Auth ne supprime pas ces lignes. Elles contiennent des adresses IP et ne servent que pendant la fenetre de 15 minutes : a chaque connexion, une requete bornee supprime les lignes dont `last_request` a **plus de 24 heures**. Sans tache de fond (D-003).

---

## Tables du projet

### lesson_progress

Une ligne = une lecon **terminee** par un utilisateur. L'absence de ligne signifie « a faire » (CA-04.3) ; il n'y a pas de colonne de statut, donc pas d'etat incoherent possible (E-10).

| Colonne | Type | Contraintes | Remarque |
|---|---|---|---|
| `id` | `uuid` | PK | UUIDv7 |
| `user_id` | `uuid` | NOT NULL, FK `users(id)` ON DELETE CASCADE | Tenant = utilisateur, reference directe (ADR-0001, E-08) |
| `lesson_slug` | `text` | NOT NULL, `CHECK (lesson_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')`, `CHECK (char_length(lesson_slug) <= 64)` | Slug stable defini dans le contenu. L'existence de la lecon est verifiee par l'application avant ecriture (CA-09.6) ; le CHECK ne garantit que la forme. Le schema Zod du contenu utilise la meme expression (une seule constante partagee) |
| `best_score` | `integer` | NOT NULL, `CHECK (best_score >= 0 AND best_score <= question_count)` | Bonnes reponses de la meilleure soumission, calcule cote serveur (CA-09.3) |
| `question_count` | `integer` | NOT NULL, `CHECK (question_count > 0)` | Nombre de questions du quiz **au moment de cette meilleure soumission**. Stocke avec le score parce que le nombre de questions est ajustable dans le contenu (H-09) : un score sans son total n'est pas interpretable (E-11) |
| `completed_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Premiere soumission du quiz (CA-09.4) ; jamais modifie ensuite |
| `best_scored_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Date de la soumission qui detient le meilleur score ; modifie seulement quand le meilleur score change |

**Index** : UNIQUE (`user_id`, `lesson_slug`). Il porte a la fois l'unicite (une ligne par lecon et par utilisateur), la cible du `ON CONFLICT`, la lecture du parcours (`WHERE user_id = $1`, prefixe gauche) et la suppression en cascade. Aucun autre index : la table ne compte que 3 lignes par utilisateur en V1.

**Ecriture d'une soumission de quiz : une seule requete atomique** (E-12).

```sql
INSERT INTO lesson_progress
  (id, user_id, lesson_slug, best_score, question_count, completed_at, best_scored_at)
VALUES ($id, $session_user_id, $lesson_slug, $score, $question_count, now(), now())
ON CONFLICT (user_id, lesson_slug) DO UPDATE
  SET best_score     = EXCLUDED.best_score,
      question_count = EXCLUDED.question_count,
      best_scored_at = EXCLUDED.best_scored_at
  WHERE EXCLUDED.best_score::bigint * lesson_progress.question_count
      > lesson_progress.best_score::bigint * EXCLUDED.question_count
RETURNING best_score, question_count;
```

En Drizzle : `.onConflictDoUpdate({ target: [lessonProgress.userId, lessonProgress.lessonSlug], set: {...}, setWhere: sql\`...\` })`.

- **Premiere soumission** : insertion, la lecon devient « terminee » quel que soit le score (CA-09.4).
- **Soumission suivante** : le score n'est remplace que s'il est **strictement** meilleur (CA-09.5) ; a egalite, l'ancien est garde. La comparaison se fait **au prorata, en entiers** (produits en croix), pour rester juste si le nombre de questions a change entre deux soumissions (D-044 : l'ancien meilleur score est garde quand le quiz change). Les produits sont calcules en `bigint` : aucun debordement possible.
- `completed_at` n'est pas dans le `SET` : il garde la date de la premiere soumission.
- Si la soumission n'est pas meilleure, `RETURNING` ne renvoie **aucune ligne** : ce n'est pas une erreur, c'est « meilleur score inchange ». Le module relit la ligne s'il doit afficher le meilleur score.
- **Pourquoi `ON CONFLICT` et pas lecture puis ecriture** : deux soumissions concurrentes du meme utilisateur (double clic, deux onglets) avec une lecture prealable produisent soit une violation d'unicite sur la premiere soumission, soit une perte de mise a jour (la soumission la plus faible, ecrite en dernier, ecrase la meilleure). Avec `INSERT ... ON CONFLICT DO UPDATE`, Postgres verrouille la ligne en conflit et evalue le `WHERE` sur sa **derniere version validee** (y compris en `READ COMMITTED`) : la seconde soumission attend la premiere, puis se compare a son resultat. Aucun verrou applicatif, aucune transaction explicite, aucune nouvelle tentative a gerer.
- **Pourquoi pas `GREATEST`** : `GREATEST(best_score, EXCLUDED.best_score)` traite le score seul ; il faudrait un second `GREATEST` sur le total, qui pourrait associer le score d'une soumission au total d'une autre. Le couple (score, total) doit changer ensemble, d'ou une seule condition dans le `WHERE`.
- `$session_user_id` vient **uniquement** de la session serveur (ADR-0001, regle 1).

---

## Isolation

Rappel ADR-0001 (D-015) : `tenancy: single-user`, **pas de RLS**, `user_id` direct sur chaque table personnelle, identifiant utilisateur pris **uniquement** dans la session serveur, jamais dans la requete.

| Table | Donnee personnelle | Qui y accede | Filtre |
|---|---|---|---|
| `users` | oui | Better-Auth ; notre module de compte `apps/web/src/db/account.ts` (lecture de `age_declared_at`, existence d'une adresse apres un echec d'inscription, suppression de compte future) | Better-Auth : par session ou par e-mail a la connexion. Notre code : `WHERE id = <utilisateur de session>`, jamais un identifiant venu de la requete ; **exception nommee (D-070)** : `WHERE email = <e-mail normalise du corps d'inscription>`, seulement apres un refus natif `FAILED_TO_CREATE_USER`, resultat (existe ou non) jamais renvoye tel quel |
| `sessions` | oui | Better-Auth ; purge a la connexion (D-045, `account.ts`) | Better-Auth : par `token` du cookie ; revocation par `user_id` de la session courante. **Exception nommee (D-045)** : notre purge supprime les sessions expirees depuis plus de 30 jours, `WHERE expires_at < now() - 30 jours`, sans lien avec un utilisateur, rien ne sort vers le client |
| `accounts` | oui (hache) | Better-Auth seul | Par `user_id` ou (`provider_id`, `account_id`) |
| `verifications` | oui (V1 : vide) | Better-Auth seul | Par `identifier` |
| `lesson_progress` | oui | **Module unique d'acces a la progression** (ADR-0001, regle 3), qui prend l'utilisateur de session en premier parametre | `WHERE user_id = <utilisateur de session>` en lecture ; `user_id = <utilisateur de session>` dans les valeurs inserees et comme cible du conflit en ecriture. Aucune requete Drizzle directe sur cette table hors de ce module |
| `rate_limits` | oui (adresse IP) | Better-Auth ; purge a la connexion (D-045, `account.ts`) | Better-Auth : par `key` (IP + chemin). **Exception nommee (D-045)** : notre purge supprime les lignes de plus de 24 h, `WHERE last_request < maintenant - 24 h`, sans lien avec un utilisateur, rien ne sort vers le client |

Notre code applicatif **n'ecrit jamais de requete Drizzle sur les tables Better-Auth** ; il passe par l'API de Better-Auth (`auth.api.*`). Exceptions nommees, toutes dans `apps/web/src/db/account.ts` :
- lecture de `users.age_declared_at` et suppression de compte (tranche prealable a `release`), toutes deux filtrees sur l'utilisateur de session ;
- **lecture d'existence par e-mail** (D-070) : avant toute authentification, `SELECT id FROM users WHERE email = <e-mail normalise par le schema du contrat>`, **seulement** apres un refus natif `FAILED_TO_CREATE_USER` d'une inscription, pour distinguer une adresse deja inscrite (course sur l'index unique, `SIGN_UP_REJECTED`) d'une panne (`INTERNAL`). Le resultat n'est jamais renvoye tel quel : le client ne recoit que l'un des deux codes du contrat, le meme qu'un `USER_ALREADY_EXISTS` natif ;
- **purge a la connexion** (D-045) : deux `DELETE` bornes par l'anciennete, sur `rate_limits` (lignes de plus de 24 h) et `sessions` (expirees depuis plus de 30 jours), sans filtre ni lien avec un utilisateur, apres une connexion reussie. Seul le nombre de lignes supprimees est retenu (`RETURNING id`, compte puis jete) ; rien ne sort vers le client.

**Consequence sur l'outillage de l'usine** : `tests/_factory/db-catalog.test.ts` exige RLS activee et forcee sur toute table des schemas applicatifs, sauf celles listees dans `TEST_RLS_EXEMPT_TABLES` avec ADR. Sous ADR-0001, **toutes** les tables ci-dessus y sont listees (`public.users,public.sessions,public.accounts,public.verifications,public.lesson_progress,public.rate_limits`), l'ADR de reference etant ADR-0001. Une table ajoutee plus tard sans entrer dans cette liste fait echouer la suite : c'est voulu, cela force a se poser la question.

**Tests d'isolation** (ADR-0001, regle 4) : deux comptes reels ; le compte B soumet un quiz avec un `userId` de A dans le corps (ignore par le schema Zod) ; la ligne de A est inchangee et la reponse ne contient aucune donnee de A (CA-03.3).

## Roles Postgres

Pas de RLS, donc pas de role `NOLOGIN` proprietaire de fonctions ni de contexte de session. Un role applicatif distinct reste recommande pour le **moindre privilege** : une injection SQL ou un bogue ne peut ni modifier le schema ni vider une table (E-15).

| Role | Attributs | Usage |
|---|---|---|
| role de migration : le role proprietaire du projet Neon (`neondb_owner` par defaut), en local et en CI l'administrateur de la base de test ; non cree par nos migrations | LOGIN, proprietaire des tables | `pnpm db:migrate` uniquement ; jamais utilise par l'application a l'execution |
| `cryptocampus_app` | `LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE` | Connexion de l'application (`DATABASE_URL` du serveur) |

Creation dans la premiere migration personnalisee, **idempotente** :

```sql
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cryptocampus_app') THEN
    CREATE ROLE cryptocampus_app;
  END IF;
END $$;
ALTER ROLE cryptocampus_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO cryptocampus_app;
```

**Aucun mot de passe dans une migration** : il est pose par l'humain (poste local), la CI ou l'hebergeur. `TEST_APP_ROLES=cryptocampus_app` pour que `db-catalog.test.ts` verifie ses attributs.

**Pieges propres a Neon** (a verifier dans la tranche 001, la documentation de Neon faisant foi) :
- les roles crees **depuis la console ou l'API de Neon** recoivent l'appartenance a `neon_superuser`, role qui porte des privileges etendus (dont, a ma connaissance, `BYPASSRLS`). `cryptocampus_app` doit donc etre cree **par la migration en SQL**, et `db-catalog.test.ts` (« membre d'un role privilegie ») doit passer contre la base Neon, pas seulement contre la base locale ;
- les roles d'un projet Neon sont propres a chaque branche de base : la creation idempotente est rejouee sans erreur sur chaque branche ;
- le mot de passe de `cryptocampus_app` est pose sur Neon par l'humain (`ALTER ROLE ... PASSWORD` hors migration) puis range dans les variables d'environnement de Vercel (CA-13.4).

Droits accordes table par table, **explicitement** dans la migration qui cree la table (pas de privilege par defaut sur les tables : chaque droit est lisible dans la migration de sa table) :

| Table | Droits de `cryptocampus_app` | Raison |
|---|---|---|
| `users` | SELECT, INSERT, UPDATE | DELETE accorde par la tranche de suppression de compte, pas avant |
| `sessions` | SELECT, INSERT, UPDATE, DELETE | Better-Auth supprime les sessions expirees et a la deconnexion |
| `accounts` | SELECT, INSERT, UPDATE | |
| `verifications` | SELECT, INSERT, UPDATE, DELETE | Jetons a usage unique |
| `lesson_progress` | SELECT, INSERT, UPDATE | Aucune suppression en V1 ; la cascade depuis `users` s'execute avec les droits du proprietaire de la table |
| `rate_limits` | SELECT, INSERT, UPDATE, DELETE | Compteurs du limiteur ; DELETE pour la purge a 24 h (D-045) |

Pas de `TRUNCATE`, pas de `REFERENCES`, pas de `TRIGGER`. Un droit manquant echoue bruyamment (erreur de permission), ce qui est le comportement voulu.

**Fonctions `SECURITY DEFINER`** : **aucune**. L'ecriture sensible de notre code (meilleur score) est une requete unique atomique executee sous `cryptocampus_app` ; le limiteur est ecrit par Better-Auth sous le meme role. Toute fonction de ce type ajoutee plus tard suit la liste obligatoire de `.claude/rules/drizzle-postgres.md` et met a jour ce document.

## Suppression de compte (anticipee pour la tranche prealable a `release`)

`DELETE FROM users WHERE id = <utilisateur de session>` supprime en cascade `sessions`, `accounts` et `lesson_progress` : aucune donnee du compte ne survit, aucune ligne orpheline, aucun `deleted_at` a filtrer (E-08). Restent hors cascade, par construction : `verifications` (a supprimer par identifiant dans la meme transaction, ou expiration) et `rate_limits` (cle IP, non rattachee a un compte, purgee apres 24 h, D-045). Pas de suppression logique : le PRD ne l'exige pas.

## Ecarts constates a l'installation (tranche 001)

Releves a l'installation de Better-Auth 1.7.30, drizzle-orm 0.45.4 et drizzle-kit 0.31.11 (journal `docs/03-slices/001-progress.md`). Aucun ne change le modele ci-dessus.

- **Emplacement des migrations** : `apps/web/src/db/migrations/` (`out` de `drizzle.config.ts`), dans le perimetre de code de la tranche. `0000_clumsy_genesis.sql` (genere : tables, contraintes, index) puis `0001_roles-et-droits.sql` (personnalisee : role et droits).
- **Droits dans la migration personnalisee suivante**, pas dans celle qui cree les tables : une migration generee ne se retouche pas a la main (E-16). Chaque droit reste lisible table par table dans `0001`.
- **Creation du role compatible avec Neon** : sur Neon, le role de migration n'est pas superutilisateur, et Postgres refuse alors toute clause `SUPERUSER`, `REPLICATION` ou `BYPASSRLS` dans `ALTER ROLE`, meme negative. La migration cree le role avec tous ses attributs, reimpose `LOGIN NOCREATEDB NOCREATEROLE` a chaque passage, et ne reimpose `NOSUPERUSER NOBYPASSRLS NOREPLICATION` que si l'un d'eux est faux (un role privilegie fait alors echouer la migration, bruyamment). `NOREPLICATION` est ajoute aux attributs de l'ERD.
- **Noms des contraintes et index** : `users_email_key`, `users_email_lowercase`, `users_email_length`, `users_name_empty`, `users_image_null`, `users_age_declared_true`, `sessions_token_key`, `sessions_user_id_idx`, `sessions_ip_address_null`, `sessions_user_agent_null`, `accounts_provider_account_key`, `accounts_user_credential_key` (partiel), `accounts_provider_credential`, `accounts_credential_password`, `verifications_identifier_idx`, `rate_limits_key_key`, `rate_limits_count_non_negative`.
- **Points a verifier (ERD, « Tables Better-Auth »)** : l'option d'identifiant est bien `advanced.database.generateId` (lignes Better-Auth en UUIDv7, y compris `rate_limits`, test AC4) ; `usePlural: true` attend les cles `users`, `sessions`, `accounts`, `verifications`, `rateLimits` ; Better-Auth met l'e-mail en minuscules, et la route enveloppe retire aussi les espaces avant (contrat `Email`).
- **Cle du limiteur** : `<ip>|<chemin>` (separateur `|`), par exemple `127.0.0.1|/sign-in/email`. Sans IP determinable, Better-Auth 1.7.30 utilise une cle commune `no-trusted-ip|<chemin>` : le limiteur ferme, il ne s'efface pas (ADR-0005). Le compteur est desormais mis a jour de facon atomique (`consume` par increment conditionnel) : la limite « compteur non atomique en rafale concurrente » de la section `rate_limits` ne vaut plus pour cette version.
- **Purge du limiteur par Better-Auth** : quand une fenetre expire pour une cle, Better-Auth supprime aussi les lignes plus vieilles que la plus longue fenetre configuree (15 minutes). La purge a 24 h a la connexion (D-045) reste en place pour les cles qui ne reviennent jamais.
- **Inscription en transaction** : adaptateur en `transaction: true` ; utilisateur et compte `credential` sont crees ensemble, et `age_declared_at` prend l'heure de debut de cette transaction.

---

## Decisions

A reporter au registre (`docs/DECISIONS.md`), decideur `db-architect`, portee projet, lien `docs/02-architecture/ERD.md`. Celles marquees **[ADR]** sont des choix structurants qui meritent un ADR selon `.claude/rules/documentation.md`.

| Id | Decision | Options ecartees et raison |
|---|---|---|
| E-01 | Le contenu (lecons, questions, reponses) reste hors base ; la base ne stocke que `lesson_slug`. L'existence d'un slug est verifiee par l'application ; la base n'en verifie que la forme (CHECK regex). Les slugs de lecon sont **immuables** une fois publies | Table `lessons` en base (double source de verite avec le depot, PRD : pas d'interface d'administration) ; CHECK `lesson_slug IN (...)` (une migration a chaque nouvelle lecon, et la liste deriverait du contenu) |
| E-02 | Tables au pluriel en `snake_case` (`users`, pas `user`), adaptateur Better-Auth en `usePlural: true` | Garder `user` : mot reserve Postgres ; `SELECT * FROM user` sans guillemets renvoie le role courant sans erreur, piege de diagnostic |
| E-03 **[ADR]** | Identifiants `uuid` en **UUIDv7**, generes cote application par une fonction interne (RFC 9562 : 48 bits d'horodatage en millisecondes + aleatoire de `crypto.getRandomValues`, environ 15 lignes testees), branchee sur `generateId` de Better-Auth et sur `$defaultFn` de nos tables | Identifiants `text` aleatoires par defaut de Better-Auth (pas UUIDv7, type libre qui accepte n'importe quoi) ; `uuidv7()` natif de Postgres (seulement a partir de Postgres 18 ; la version du projet Neon est a fixer a sa creation, et une generation en base obligerait Better-Auth a deleguer ses identifiants a la base) ; paquet `uuid` (dependance nouvelle pour 15 lignes) ; UUIDv4 (pas d'ordre temporel, index B-tree fragmente). Consequence acceptee : un UUIDv7 revele sa date de creation a la milliseconde ; les identifiants ne sont jamais acceptes en entree (ADR-0001) et ne sont pas affiches |
| E-04 | Declaration d'age = `age_declared boolean NOT NULL CHECK (age_declared = true)` (champ additionnel Better-Auth, `required: true`) + `age_declared_at timestamptz NOT NULL DEFAULT now()` (non declare a Better-Auth, ni saisissable ni modifiable) | Date de naissance (D-008) ; horodatage seul pose par un hook applicatif (un oubli du hook resterait silencieux si la colonne avait un defaut, et un horodatage fourni par le client serait falsifiable) ; booleen seul (CA-01.6 exige l'horodatage) |
| E-05 | `users.name` contraint a `''` et `users.image` a NULL par CHECK : Better-Auth exige `name`, le PRD interdit tout nom et toute donnee non listee | Laisser les colonnes libres (l'endpoint public `/update-user` de Better-Auth permettrait de stocker un nom ou une URL d'image) ; retirer les colonnes du schema (l'adaptateur Better-Auth les attend) |
| E-06 | `accounts.provider_id` contraint a `'credential'` ; unicite (`provider_id`, `account_id`) ; un seul mot de passe par compte (index unique partiel) ; mot de passe obligatoire pour `credential` | Laisser la colonne libre (le PRD exclut les fournisseurs tiers ; l'ouverture passera par migration et ADR) |
| E-07 | E-mail unique, contraint en minuscules par CHECK, sans extension `citext` | `citext` (extension a installer chez l'hebergeur) ; index unique sur `lower(email)` (accepterait deux casses differentes en base, donc deux formes d'un meme e-mail dans les donnees) |
| E-08 | `ON DELETE CASCADE` de `users` vers `sessions`, `accounts`, `lesson_progress` ; suppression reelle, pas de suppression logique | `RESTRICT` (la suppression de compte devrait enumerer chaque table et en oublierait une le jour ou une table s'ajoute) ; `SET NULL` (lignes orphelines, contraire a l'effacement RGPD) ; `deleted_at` (non exige par le PRD ; un filtre oublie devient une fuite) |
| E-09 | **Aucun historique des tentatives** de quiz : seuls « terminee » et le meilleur score sont stockes | Table `quiz_attempts` (score, date, reponses par tentative) : non exigee par le PRD, donnee comportementale sans finalite ecrite, contraire a la minimisation RGPD ; a reconsiderer seulement si un besoin produit (statistiques d'apprentissage) est decide, avec finalite et duree de conservation |
| E-10 | Statut « terminee » = existence de la ligne `lesson_progress` ; pas de colonne de statut | Colonne `status` ou `completed boolean` (etat redondant, combinaisons incoherentes possibles : ligne « a faire » avec un score) |
| E-11 | `question_count` stocke avec `best_score` ; CHECK `0 <= best_score <= question_count`, `question_count > 0` | Score seul (illisible si le nombre de questions change, H-09) ; pourcentage (arrondi, et perte du « x / total » affiche) ; flottant (interdit) |
| E-12 | Meilleur score mis a jour en une requete `INSERT ... ON CONFLICT DO UPDATE ... WHERE <strictement meilleur au prorata>` | Lecture puis ecriture (violation d'unicite ou perte de mise a jour en concurrence) ; `GREATEST` (ne garde pas le couple score/total coherent) ; `SELECT ... FOR UPDATE` en transaction (deux allers-retours pour le meme resultat) ; fonction `SECURITY DEFINER` (inutile sans RLS) |
| E-13 | **Aucun limiteur par compte en V1** (decision humaine D-022) : ni cle par e-mail, ni table de tentatives par compte. Option **ecartee**, pas ouverte : sa reouverture est une decision prealable a `release` | Limiteur par compte, sous toutes ses formes envisagees : table dediee cle = HMAC de l'e-mail normalise avec compteur atomique ; table des tentatives echouees par compte ; compteur par `user_id` ou colonne sur `users` ; `customStorage` de Better-Auth avec une cle reecrite. **Raison (D-022)** : quiconque connait une adresse e-mail pourrait bloquer ce compte en tapant 3 mauvais mots de passe, et sans e-mail en V1 (H-03) le titulaire n'aurait aucun moyen de debloquer son compte avant la fin de la fenetre. Cout accepte : un attaquant qui dispose de nombreuses adresses IP n'est pas freine sur un compte donne |
| E-14 | `rate_limits.last_request` en `bigint` (millisecondes), seule exception a `timestamptz`, parce que Better-Auth impose ce type | Colonne `timestamptz` (l'adaptateur ecrit un nombre) |
| E-15 | Role applicatif `cryptocampus_app` sans privilege de schema, droits DML explicites table par table ; aucune fonction `SECURITY DEFINER` | Connexion de l'application avec le role proprietaire (une injection SQL pourrait modifier le schema ou vider une table) |
| E-16 | Les contraintes vivent dans le schema Drizzle (`check()`, `uniqueIndex().where()`) et passent par `pnpm db:generate` ; seuls roles et droits sont en migration personnalisee | SQL manuel pour les contraintes (interdit par CLAUDE.md, et invisible du schema TypeScript) |
| E-17 | Schema Better-Auth ecrit a la main d'apres cet ERD, pas genere par `@better-auth/cli generate` | Sortie du CLI telle quelle (`timestamp` sans fuseau, identifiants `text`, aucune contrainte) |
| E-18 | Limiteur de connexions (CA-02.3) = limiteur integre de Better-Auth, actif explicitement (`enabled: true`), **cle = adresse IP du client + chemin** (D-022), stocke en base (`storage: "database"`, table `rate_limits`), regle `/sign-in/email` a `max: 3` par fenetre, adresse lue dans l'en-tete de Vercel (qui ecrase le `X-Forwarded-For` du client, ADR-0003). Limite acceptee et signalee : compteur non atomique en rafale concurrente | `storage: "memory"` (sans effet sur Vercel serverless : aucune memoire partagee, ADR-0003) ; `"secondary-storage"` (service et dependance nouveaux, type Redis) ; limiteur par IP desactive (plus aucune protection contre un essai d'un mot de passe courant sur de nombreux comptes depuis une meme adresse) |

## Questions tranchees

Questions ouvertes de la premiere version de cet ERD, tranchees par l'humain le 2026-12-14. Aucune n'a ete comblee par une hypothese.

- **Q-01 — Hebergeur : resolue par D-017 (ADR-0003, Vercel + Neon).** Consequences integrees : limiteur Better-Auth en base (E-18), table `rate_limits` creee en V1, aucun effet de la mise en veille de Neon sur le schema. Restent des **verifications techniques** pour la tranche 001, pas des decisions humaines : nom de l'en-tete IP de Vercel et test de CA-02.3 avec des `X-Forwarded-For` differents (ADR-0005) ; creation de `cryptocampus_app` en SQL sur Neon sans appartenance a `neon_superuser` (si Neon l'impose malgre tout, l'application devrait se connecter avec un role privilegie : ce serait alors a soumettre a l'humain).
- **Q-02 — Fenetre du limiteur par IP : 15 minutes (D-042).** Regle `/sign-in/email` : `window: 900`, `max: 3`. Le limiteur compte toutes les requetes de connexion, reussies ou non, et des personnes derriere une meme adresse IP partagent le compteur : accepte (ADR-0005). CA-02.3 est reformule par IP dans le PRD (D-022).
- **Q-03 — IP et navigateur dans `sessions` : jamais stockes (D-043).** Hook `databaseHooks.session.create.before` qui les met a NULL, et `CHECK (... IS NULL)` qui ferme l'oubli (table `sessions`). Option ecartee : les garder pour reperer une session suspecte (donnee non listee au PRD, sans finalite decidee).
- **Q-04 et Q-05 — Changement de contenu : progression gardee, slug immuable (D-044).** Quiz modifie : l'ancien meilleur score est garde (couple score, total) et compare au prorata a toute nouvelle soumission. Lecon retiree : ses lignes `lesson_progress` sont supprimees par une migration de donnees dans la tranche qui retire la lecon. Un slug publie ne change jamais (E-01). Option ecartee : remise a zero du score a chaque version du quiz (exigerait de stocker une version de quiz).
- **Q-06 — Purge sans tache de fond, a la connexion (D-045).** A chaque connexion, une requete bornee supprime les lignes `rate_limits` de **plus de 24 heures** (elles contiennent des adresses IP et ne servent que pendant la fenetre de 15 minutes) et les `sessions` **expirees depuis plus de 30 jours** (duree alignee sur H-07). `verifications` est vide en V1 : sa purge est decidee dans la tranche qui l'utilisera (reinitialisation de mot de passe, prealable a `release`). Options ecartees : accumulation jusqu'a `release`, tache planifiee (rouvrirait D-003).
- **Q-07 — Validation de cet ERD et de l'ADR-0006** (identifiants UUIDv7, E-03) : au gate d'architecture, par l'humain.
