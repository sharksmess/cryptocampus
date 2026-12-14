# ADR-0001 — Isolation des donnees : `single-user`, filtre explicite sur l'utilisateur de session

- **Statut** : accepte (decision humaine D-015, 2026-12-14)
- **Date** : 2026-12-14
- **Phase** : 2 (architecture)

## Contexte
Le PRD fixe l'unite de compte : l'utilisateur seul. Un seul role (apprenant), aucune organisation, classe, equipe ni enseignant ; aucun compte ne voit la progression d'un autre (PRD, « Unite de compte et modele de roles », CA-03.3). Le contenu des lecons vit dans le depot, pas en base : la seule donnee par utilisateur est le compte (gere par Better-Auth), la declaration d'age et la progression (lecon terminee, meilleur score par quiz).

`stack.json` portait `tenancy: undecided` (D-004). Le profil `nextjs-drizzle-postgres` recommande par defaut `shared-schema-rls`, pense pour des SaaS B2B a organisations.

## Options envisagees
### Option A — `single-user`
Chaque table de donnees personnelles porte `user_id` directement ; toute requete filtre explicitement sur l'utilisateur de la session (jamais sur un identifiant venu de la requete). Le plus simple, colle exactement au PRD. Cout : ajouter plus tard des organisations ou des classes serait une reecriture de la couche donnees.
### Option B — `shared-schema-rls` (un tenant = un utilisateur)
Politiques RLS Postgres, connexion applicative non privilegiee, contexte pose par `SET LOCAL` a chaque transaction. Defense qui survit a un filtre oublie. Cout : roles Postgres, migrations SQL manuelles, fonctions SECURITY DEFINER encadrees, contexte de session a chaque requete, pour une seule table de progression et sans besoin exprime.
### Option C — `single-user` + RLS sur la table de progression
Ceinture et bretelles. Cout : presque tout le cout de B, plus de travail dans la tranche 001 qui doit aussi eprouver la mise en ligne.
### Option D — `schema-per-tenant` / `db-per-tenant`
Sans objet : pas de client entreprise, pas d'exigence d'isolation physique.

## Decision
**Option A, `single-user`**, choisie par l'humain sur recommandation de l'orchestrateur. Critere : le PRD exclut explicitement toute structure partagee, la donnee a proteger est reduite (progression d'apprentissage, sans valeur financiere), et la tranche 001 doit rester assez legere pour eprouver la mise en ligne.

Regles qui en decoulent, a appliquer dans chaque tranche :
1. L'identifiant utilisateur des requetes de donnees vient **uniquement** de la session cote serveur. Aucune route ni Server Action n'accepte un `userId` en entree ; un champ de ce nom present dans le corps est ignore par le schema de validation (CA-03.3).
2. Toute requete sur une table de donnees personnelles filtre explicitement `user_id = <utilisateur de session>`, lecture comme ecriture (regle « toute requete filtre sur le tenant » de CLAUDE.md, ou le tenant est l'utilisateur).
3. L'acces aux donnees de progression passe par un seul module d'acces aux donnees qui prend l'utilisateur de session en premier parametre ; pas de requete Drizzle directe ailleurs.
4. Tests d'isolation avec **deux comptes reels** (regle `nextjs.md`) : un utilisateur qui tente de lire ou d'ecrire la progression de l'autre n'obtient rien et ne modifie rien.

## Consequences acceptees
- **Pas de seconde barriere en base** : un filtre `user_id` oublie dans le code expose la progression d'un autre compte. La parade est la regle 3 (module unique d'acces), les tests d'isolation a deux comptes, et le `security-auditor` a chaque tranche. Ce risque est accepte parce que la donnee exposee serait une liste de lecons terminees et de scores, pas une donnee financiere ni sensible au sens du RGPD.
- **Ajouter des organisations, classes ou enseignants plus tard est une reecriture** de la couche donnees et de ses tests, pas une extension. Le PRD l'exclut de la V1 ; une telle demande reouvre cet ADR et le gate d'architecture.
- Les regles RLS et SECURITY DEFINER de `.claude/rules/drizzle-postgres.md` ne s'appliquent pas tant qu'aucune politique RLS n'est creee ; les autres regles (UUIDv7, `timestamptz`, NOT NULL par defaut, index uniques partiels) s'appliquent.

## Signal de reexamen
Toute demande de partage de progression entre comptes (classe, enseignant, parent, entreprise), d'offre payante par organisation, ou l'ajout d'une donnee personnelle sensible (paiement, identite) : rouvrir cet ADR et envisager l'option C.
