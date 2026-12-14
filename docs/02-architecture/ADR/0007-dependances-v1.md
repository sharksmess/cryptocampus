# ADR-0007 — Dependances de la V1 (tranche 001)

- **Statut** : accepte. Liste validee par l'humain avec le contrat (D-050) ; licence MPL-2.0 de `@axe-core/playwright` acceptee par l'humain pour les tests seulement (D-054), exception a la liste MIT, Apache-2.0, BSD, ISC de `rules/dependencies.md`.
- **Date** : 2026-12-14
- **Phase** : 3 (tranche 001)

## Contexte
`stack.json` (gele) fixe Next.js, Drizzle, PostgreSQL, Better-Auth, Vitest, Playwright et pnpm. Le contrat de la tranche 001 (notes d'implementation) liste les paquets necessaires. `rules/dependencies.md` impose pour chaque dependance directe : besoin, alternatives, licence, publication de moins de 12 mois, version lue dans le registre a l'instant (2026-12-14), epinglage exact.

## Decision
### Application (`apps/web`, production)
| Paquet | Version | Licence | Publiee | Besoin |
|---|---|---|---|---|
| `next` | 16.5.1 | MIT | 2026-12-07 | cadre du socle (App Router) ; `pnpm audit` propre au seuil modere |
| `react`, `react-dom` | 19.3.1 | MIT | 2026-10-14 | rendu, exige par Next |
| `better-auth` | 1.7.30 | MIT | 2026-12-07 | authentification du socle (ADR-0005) |
| `drizzle-orm` | 0.45.4 | Apache-2.0 | 2026-10-08 | ORM du socle ; plage exigee par `better-auth` (`^0.45.2`) |
| `pg` | 8.23.1 | MIT | 2026-09-30 | pilote PostgreSQL, deja utilise par l'outillage de test de l'usine |
| `zod` | 4.6.7 | MIT | 2026-10-12 | schemas des contrats et de l'environnement |

### Developpement
| Paquet | Version | Licence | Publiee | Besoin |
|---|---|---|---|---|
| `drizzle-kit` | 0.31.11 | MIT | 2026-09-21 | `pnpm db:generate`, `pnpm db:migrate` |
| `typescript` | 6.0.3 | Apache-2.0 | 2026-04-16 | controle de types (voir « Retrogradations ») |
| `eslint` | 9.39.5 | MIT | 2026-07-10 | lint (voir « Retrogradations ») |
| `eslint-config-next` | 16.5.1 | MIT | 2026-12-07 | configuration Next du lint |
| `@types/node` | 24.9.2 | MIT | 2025-10-28 | types de Node, alignes sur le moteur **24** (`.nvmrc`) plutot que sur `latest` (26.x), qui decrirait des API absentes a l'execution ; le paquet `@types/node` lui-meme est publie chaque semaine |
| `@types/react` | 19.3.3 | MIT | 2026-11-25 | types React |
| `@types/react-dom` | 19.3.0 | MIT | 2026-09-09 | types React DOM |
| `@types/pg` | 8.23.1 | MIT | 2026-08-17 | types du pilote |
| `vitest` (racine) | 5.1.2 | MIT | 2026-11-25 | tests (socle) |
| `@playwright/test` (racine) | 1.66.0 | Apache-2.0 | 2026-12-10 | tests navigateur (socle) |
| `@axe-core/playwright` (racine) | 4.14.1 | **MPL-2.0** | 2026-11-24 | controle WCAG 2.1 AA (AC10) |

`pg`, `@types/pg`, `zod`, `typescript` et `@types/node` sont aussi declares a la racine, aux memes versions : les tests et les contrats de `docs/02-architecture/api-contracts/` resolvent leurs imports depuis la racine du depot (une seule copie physique dans le magasin pnpm).

### Scripts d'installation (`pnpm-workspace.yaml`)
- `esbuild: true` : binaire natif utilise par `drizzle-kit` et par Vite (Vitest).

### Failles transitives
- GHSA-67mh-4wv8-2f99 (modere), `esbuild <= 0.24.2` atteint par `drizzle-kit > @esbuild-kit/core-utils` (chemin de production parce que `drizzle-kit` est une dependance pair de `better-auth`) : `overrides` vers `esbuild 0.25.12`, deja present dans l'arbre. `drizzle-kit generate` et `migrate` verifies apres la montee. Option ecartee : exception d'audit (`ignoreGhsas`), moins propre quand un correctif existe.

### Retrogradations (incompatibilites constatees, `pnpm peers check`)
- **TypeScript 7.0.2 -> 6.0.3** : `eslint-config-next@16.5.1` et `typescript-eslint@8.75.0` exigent `typescript >=4.8.4 <6.1.0` ; le paquet `typescript@7.0.2` n'exporte plus l'API JavaScript classique (`exports["."]` = `lib/version.cjs`, API sous `unstable/*`). Erreur obtenue : `unmet peer typescript: Installed 7.0.2, Wanted >=4.8.4 <6.1.0`.
- **ESLint 10.17.0 -> 9.39.5** (balise `maintenance`) : `eslint-plugin-react@7.37.5`, `eslint-plugin-jsx-a11y@6.10.2` et `eslint-plugin-import@2.32.0`, tires par `eslint-config-next`, n'acceptent pas ESLint 10. Erreur obtenue : `unmet peer eslint: Installed 10.17.0, Wanted ^9.7`. Le registre marque 9.39.5 « no longer supported » : outil de developpement seulement, sans effet sur le code livre.
- A reevaluer (backlog) a chaque version de `eslint-config-next` : passage a TypeScript 7 et ESLint 10 des que ses dependances les acceptent.

## Options ecartees
- `@neondatabase/serverless` (pilote HTTP/WebSocket de Neon) : evoque par le contrat. Non retenu : `pg` sur la chaine *pooled* de Neon suffit en fonctions Node de Vercel, reste le pilote de l'outillage de test (un seul pilote a connaitre) et ne lie pas le code a Neon.
- Ne rien ajouter pour l'accessibilite (controle manuel) : AC10 exige « zero violation axe WCAG 2.1 AA », que seul `axe-core` mesure de facon reproductible. Alternative sous licence MIT : aucune integration Playwright maintenue equivalente connue a la date ; `axe-core` lui-meme est aussi en MPL-2.0.
- Paquet `uuid` : remplace par un generateur interne (ADR-0006).

## Consequences
- **Licence MPL-2.0 de `@axe-core/playwright`** : copyleft faible au niveau du fichier, sans effet sur le code de cryptocampus tant que ses fichiers ne sont ni modifies ni distribues ; dependance de test, jamais livree. La regle des dependances renvoie toute autre licence a l'humain : **acceptee pour les tests seulement (D-054)**. Option ecartee : retirer le controle axe et amender AC10. Une dependance MPL-2.0 de production repasserait par l'humain.
- Mises a jour par Dependabot (PR hebdomadaires). Aucune pre-version.

## Signal de reexamen
`eslint-config-next` compatible TypeScript 7 / ESLint 10 ; avis de securite sur une dependance ; changement d'hebergeur (pilote Neon).
