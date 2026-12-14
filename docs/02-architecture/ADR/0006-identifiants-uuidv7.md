# ADR-0006 — Identifiants : UUIDv7 generes par une fonction interne, sans dependance

- **Statut** : propose par `db-architect` (ERD E-03), valide avec le gate d'architecture
- **Date** : 2026-12-14
- **Phase** : 2 (architecture)

## Contexte
La regle `drizzle-postgres.md` impose UUIDv7 ou ULID comme cles primaires, jamais d'entier expose. Better-Auth genere par defaut ses propres identifiants (`text` aleatoires) pour `users`, `sessions`, `accounts`, `verifications` et `rate_limits`. Les identifiants ne sont jamais acceptes en entree (ADR-0001). Aucune dependance nouvelle sans ADR. La version de Postgres du projet Neon n'est fixee qu'a sa creation (tranche 001).

## Options envisagees
### Option A — Fonction interne UUIDv7 (RFC 9562), branchee sur Better-Auth et Drizzle
Environ 15 lignes : 48 bits d'horodatage en millisecondes, bits de version et de variante, le reste depuis `crypto.getRandomValues`. Branchee sur `advanced.database.generateId` de Better-Auth et sur `$defaultFn` des colonnes Drizzle. Un seul type (`uuid`) et un seul generateur pour toutes les tables. Cout : un petit code a tester (format, version, ordre croissant).
### Option B — Identifiants par defaut de Better-Auth
Aucun code, mais type `text` libre qui accepte n'importe quoi, pas d'ordre temporel, et deux conventions d'identifiants dans une meme base.
### Option C — `uuidv7()` natif de Postgres
Disponible seulement a partir de Postgres 18 ; obligerait Better-Auth a deleguer la generation a la base, et lierait le schema a la version choisie chez Neon.
### Option D — Paquet `uuid`
Dependance nouvelle (ADR, audit, mises a jour) pour 15 lignes de code.
### Option E — UUIDv4
Pas d'ordre temporel : index B-tree fragmente a l'insertion.

## Decision
**Option A.** Critere : regle de l'usine respectee pour toutes les tables, sans dependance ni lien a la version de Postgres. Le nom exact de l'option Better-Auth et le comportement de `usePlural` sont verifies par un test dans la tranche 001, sur la version figee.

## Consequences acceptees
- **Un UUIDv7 revele sa date de creation a la milliseconde.** Accepte : les identifiants ne sont ni affiches ni acceptes en entree (ADR-0001).
- Le generateur est du code du projet : un test verifie le format (version 7, variante RFC), l'unicite sur un grand echantillon et l'ordre croissant au fil du temps.
- Si Better-Auth change un jour son point d'extension, la tranche de mise a jour doit le detecter : le test d'integration verifie que les lignes Better-Auth portent bien des UUIDv7.

## Signal de reexamen
Passage de la base a Postgres 18 ou plus avec un Better-Auth capable de deleguer la generation a la base ; ou une API publique qui exposerait des identifiants.
