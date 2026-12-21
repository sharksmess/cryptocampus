# Mise en ligne privee — Vercel + Neon (tranche 001)

Procedure de la premiere mise en ligne (ADR-0003, ADR-0005, D-052). Tous les gestes ci-dessous sont **humains** : l'agent ne voit, ne lit ni ne recopie aucun secret (D-048). Aucune valeur n'est ecrite ici, seulement des **noms** de variables et l'endroit ou trouver leur valeur.

## Ordre
1. Avant la fusion : migrations de production sur Neon (etape 1), mot de passe du role applicatif (etape 2), verification du role (etape 3).
2. Avant la fusion : projet Vercel relie au depot, previsualisations desactivees, variables, protection d'acces (etapes 4 a 6).
3. Apres la fusion par l'humain : Vercel deploie `main` ; verifications en ligne (etape 7), consignees dans la fiche de preuves (section « Complements ») par une branche `docs/`.

## 1. Migrations de production (D-052)
But : creer les tables, le role `cryptocampus_app` et ses droits sur la base Neon.
1. Neon > projet `cryptocampus` > **Dashboard** > **Connect** : role `neondb_owner` (proprietaire), case *Connection pooling* **decochee** (connexion directe, necessaire aux migrations). Copier la chaine dans le presse-papiers, sans la coller ailleurs.
2. Sur le poste, a la racine du depot, sur la branche de la tranche a jour : `powershell -ExecutionPolicy Bypass -File scripts/db-migrate-prod.ps1`.
3. Coller la chaine a l'invite masquee (rien ne s'affiche), Entree. Le script lance `pnpm db:migrate`, puis efface la chaine de son environnement et de sa memoire non geree.
4. Vider le presse-papiers (copier un texte quelconque).

Migrations additives uniquement : un `DROP` ou une suppression de colonne exige une decision humaine prealable.

## 2. Mot de passe du role applicatif
But : permettre a l'application de se connecter sous `cryptocampus_app`, jamais sous le proprietaire (D-038).
1. Generer un mot de passe long sur le poste, par exemple : `node -e "console.log(require('node:crypto').randomBytes(24).toString('base64url'))"`.
2. Neon > **SQL Editor** (branche de production) : `ALTER ROLE cryptocampus_app WITH PASSWORD '<mot de passe genere>';`. L'editeur garde un historique des requetes : supprimer cette entree de l'historique apres execution.
3. Ne jamais creer ni modifier ce role par l'onglet **Roles** de la console Neon : un role cree par la console devient membre de `neon_superuser` (ERD, « Pieges propres a Neon »).

## 3. Verification du role (sans secret)
Neon > **SQL Editor** :

```sql
SELECT rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolcanlogin,
       pg_has_role('cryptocampus_app', 'neon_superuser', 'MEMBER') AS membre_neon_superuser
  FROM pg_roles WHERE rolname = 'cryptocampus_app';
```

Attendu : une ligne ; `rolsuper`, `rolbypassrls`, `rolcreatedb`, `rolcreaterole`, `membre_neon_superuser` a `false` ; `rolcanlogin` a `true`. Tout ecart : arret, et decision humaine (ERD, Q-01).

## 4. Projet Vercel
1. Vercel > **Add New** > **Project** > importer le depot GitHub `cryptocampus`.
2. **Root Directory** : `apps/web`. Framework : Next.js (detecte). Ne pas lancer le premier deploiement avant l'etape 5.
3. La region des fonctions est fixee par `apps/web/vercel.json` (`fra1`).
4. **Previsualisations desactivees (D-064, audit 001 M-1).** Une previsualisation construit et execute le code de toute branche poussee, avant toute fusion : elle ne doit jamais recevoir la base ni le secret de production. Deux barrieres :
   - dans le depot : `apps/web/vercel.json` porte `git.deploymentEnabled` = `{ "**": false, "main": true }` : seule `main` declenche un deploiement (documentation Vercel « Git Configuration », `git.deploymentEnabled` : une branche qui correspond a plusieurs regles est deployee si l'une d'elles vaut `true`) ;
   - geste humain, dans Vercel : Project > **Settings** > **Build and Deployment** > **Ignored Build Step** : choisir **Only build production** (aucune valeur a saisir), puis enregistrer.

   Verification : apres le premier `git push` d'une branche autre que `main`, Vercel > Project > **Deployments** ne montre aucun deploiement de cette branche, ou seulement un deploiement `CANCELED`. Tout ecart : arret avant toute saisie de variable.

## 5. Variables d'environnement (Vercel > Project > Settings > Environment Variables)
Pour l'environnement **Production** seulement : a la saisie de chaque variable, decocher **Preview** et **Development** (D-064). Aucune variable n'est definie pour les previsualisations, qui ne sont pas construites (etape 4).

| Nom | Valeur : ou la trouver |
|---|---|
| `DATABASE_URL` | Neon > Connect : role `cryptocampus_app`, *Connection pooling* **cochee** (chaine *pooled*), mot de passe de l'etape 2. Si le role n'est pas propose dans la liste, partir de la chaine *pooled* du proprietaire et y remplacer l'utilisateur et le mot de passe par ceux de `cryptocampus_app` |
| `BETTER_AUTH_SECRET` | genere par l'humain, 32 caracteres ou plus, distinct de celui des tests : `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` |
| `BETTER_AUTH_URL` | adresse du domaine de production, `https://<projet>.vercel.app` (Vercel > Project > Domains) |
| `DEPLOY_TARGET` | `vercel` (accepte uniquement si Vercel pose `VERCEL=1`, ce qu'il fait au build et a l'execution) |

Le build et le demarrage refusent un environnement incomplet ou invalide ; le message nomme la variable, jamais sa valeur (AC13). Le parcours se verifie sur le domaine de production (previsualisations desactivees, D-064).

## 6. Acces prive
Vercel > Project > **Settings** > **Deployment Protection** > **Vercel Authentication** : activer, perimetre **All Deployments** (Standard Protection ne protege pas le domaine de production). Disponible sur l'offre Hobby d'apres la documentation Vercel (mise a jour du 2026-09-15).

## 7. Verifications apres fusion (fiche de preuves, « Complements »)
1. **Region** : en-tete `x-vercel-id` d'une page servie par la fonction (par exemple `/parcours`, connecte), outils de developpement du navigateur, onglet Reseau, ligne `document`, section **En-tetes de reponse** ; ou tableau de bord. Format `<entree reseau>::<region de la fonction>::<identifiant>` : la region de la fonction, avant l'identifiant, doit valoir `fra1` (la premiere, point d'entree le plus proche du visiteur, peut differer). La ligne `x-vercel-id` des en-tetes d'indicateurs precoces (*Early Hints*) a un format opaque, sans region : ne pas la lire (constate le 2026-12-21). Ecart : arret.
2. **Acces prive** : en navigation privee, le domaine de production demande une connexion Vercel avant toute page.
3. **Limiteur** : depuis un terminal authentifie aupres de Vercel (ou la console du navigateur ouverte sur le domaine de production), 4 connexions successives avec des identifiants inventes et un `X-Forwarded-For` force different a chaque essai ; la 4e recoit `429` `RATE_LIMITED`. Le limiteur compte toutes les requetes de `/sign-in/email` de l'IP, connexions reussies comprises : sans 15 minutes d'attente apres la verification 5, le `429` arrive plus tot (constate le 2026-12-21 : `401 429 429 429`). Ce qui compte est que tous les essais tombent dans le meme compteur malgre des en-tetes forges differents ; un `401` au 4e essai est un arret. Apres le test, cette IP ne peut plus se connecter pendant 15 minutes.
4. **Role applicatif** : requete de l'etape 3 rejouee.
5. **Parcours complet** : inscription, parcours, deconnexion, connexion sur le domaine de production.

Chaque resultat est consigne sans aucun secret (ni chaine de connexion, ni cookie, ni jeton).
