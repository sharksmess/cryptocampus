# ADR-0003 — Hebergement : Vercel (fonctions en UE) et Neon (PostgreSQL a Francfort)

- **Statut** : accepte (decision humaine D-017, 2026-12-14)
- **Date** : 2026-12-14
- **Phase** : 2 (architecture)

## Contexte
La tranche 001 met le site en ligne en prive, et chaque fusion suivante part en ligne (note de cadrage section 5, PRD US-13). Criteres fixes par la note de cadrage : donnees dans l'UE ; formule gratuite ou tres peu chere en usage prive ; compatible Next.js + PostgreSQL ; **comportement du proxy vis-a-vis de l'IP client** (il decide de la configuration du limiteur de connexions, CA-02.3, lecon Signet D-169) ; deploiement depuis GitHub ; secrets geres par l'hebergeur. Comptes et base crees par l'humain, a son nom ; l'agent ne voit jamais les secrets de production.

Comparatif fait le 2026-12-14 sur les pages officielles (liste en fin d'ADR). Les prix de Scalingo et de Clever Cloud n'ont pas pu etre lus sur leurs pages de tarifs.

## Options envisagees
### Option A — Vercel (Hobby) + Neon (Free, `aws-eu-central-1`)
- IP client : « we currently overwrite the `X-Forwarded-For` header and do not forward external IPs » ; `x-real-ip` est identique. Une valeur forgee par le client est jetee : c'est documente.
- UE : fonctions en `fra1` (Francfort) ou `cdg1` (Paris) ; base Neon a Francfort, region fixee a la creation du projet.
- Cout : 0 en usage prive (Hobby ; Neon Free permanent, 1 Go, 100 CU-heures par mois, mise en veille apres 5 min).
- Acces prive : Vercel Authentication (Standard Protection), disponible sur Hobby. La protection par mot de passe exige Pro.
- Limites : societe americaine ; Hobby est une seule region et ne permet pas d'acheter de l'usage en plus ; fonctions serverless, donc aucun etat en memoire partage entre requetes.
### Option B — Scalingo (`osc-fr1`, Paris)
Societe francaise, conteneur Node classique, PostgreSQL manage, pare-feu applicatif par liste d'IP. Le routeur pose `X-Forwarded-For` et `X-Real-IP` sur l'IP client, mais la doc ne dit pas si une valeur forgee est ecrasee ou completee : a eprouver avant de configurer le limiteur. Essai 30 jours, puis payant (prix non confirmes). Pare-feu par IP peu pratique avec une IP domestique changeante.
### Option C — Clever Cloud
Societe francaise, regions europeennes, credits gratuits sans carte, PostgreSQL DEV gratuit (sans sauvegarde ni SLA). Les load balancers « ajoutent » l'IP client a `X-Forwarded-For` : une valeur forgee reste probablement en tete, configuration du limiteur a eprouver. Acces prive par `oauth2-proxy`. Prix des offres payantes non confirmes.

## Decision
**Option A**, choisie par l'humain sur recommandation de l'orchestrateur. Critere decisif : le seul des trois dont la documentation garantit qu'un `X-Forwarded-For` forge est jete, ce qui rend la configuration du limiteur verifiable sans deviner ; puis le cout nul en phase privee.

Configuration qui en decoule (tranche 001) :
1. Region des fonctions : `fra1` (meme region que la base Neon, latence minimale), reglee dans `vercel.json` (`"regions": ["fra1"]`). Les comptes Hobby peuvent choisir une region unique pour leurs fonctions (changelog Vercel, source fournie par l'humain le 2026-12-14, D-021). La tranche 001 **verifie a la premiere mise en ligne** que les fonctions tournent bien en `fra1` (region affichee par Vercel pour le deploiement) et le consigne dans sa fiche de preuves ; un ecart (`iad1` par defaut, hors UE) arrete la tranche, sans bascule silencieuse.
2. Base : projet Neon en `aws-eu-central-1`, branche de production distincte ; la base de test reste locale (les secrets de production ne servent jamais aux tests, CA-13.4).
3. IP client du limiteur : lue dans `x-forwarded-for` (ou `x-real-ip`) **uniquement** quand l'application tourne sur Vercel (variable `VERCEL` validee par le schema d'environnement) ; hors Vercel, ces en-tetes ne sont pas fiables et le limiteur se cle sur le compte. Le test CA-02.3 envoie un `X-Forwarded-For` different a chaque essai et exige `429` a la 4e tentative : le limiteur est donc cle sur le **compte** (e-mail normalise) en plus de l'IP.
4. Stockage du limiteur : **en base**, pas en memoire (les instances serverless ne partagent rien) ; detail dans l'ERD.
5. Acces prive : Vercel Authentication sur la production et les previews ; seul le compte Vercel de l'humain a acces (CA-13.2).
6. Deploiement : integration GitHub, chaque fusion sur `main` deploie la production (CA-13.3) ; migrations appliquees par une etape explicite avant mise en service (detail en tranche 001).

## Consequences acceptees
- **Hobby est reserve a un usage personnel non commercial** (a verifier dans les conditions de Vercel, non lu le 2026-12-14). La V1 privee et gratuite y entre ; l'ouverture au public (porte `release`), et a fortiori un passage au payant, imposent de reverifier ces conditions et probablement de passer en Pro (20 USD par mois) : point a inscrire dans la checklist de `release`.
- **Societe americaine** : les donnees sont hebergees dans l'UE mais le prestataire releve aussi du droit americain. Acceptable pour une V1 privee aux donnees minimales (e-mail, progression) ; a mentionner dans la politique de confidentialite avant `release`, et a reexaminer si l'humain vise un hebergement souverain.
- **Aucun etat en memoire** : limiteur, cache et toute future file d'attente doivent vivre en base ou dans un service externe (ADR).
- **Mise en veille de Neon** apres 5 min d'inactivite : la premiere requete apres une pause paie un demarrage a froid (quelques centaines de ms), qui peut depasser l'objectif de 500 ms p95 sur la soumission de quiz. Accepte en phase privee ; a mesurer avant `release`.
- Vercel Authentication n'admet que des comptes Vercel : inviter des testeurs exigerait qu'ils aient un compte Vercel ou un passage en Pro.

## Signal de reexamen
Ouverture au public (`release`), passage au payant, besoin d'un hebergeur souverain francais, depassement des quotas gratuits, ou un test CA-02.3 qui montre qu'une IP forgee passe malgre la documentation.

## Sources (consultees le 2026-12-14)
- Vercel : https://vercel.com/changelog/hobby-customers-can-now-select-their-preferred-region-for-serverless (fournie par l'humain) ; https://vercel.com/docs/headers/request-headers ; https://vercel.com/docs/deployment-protection ; https://vercel.com/docs/plans/hobby ; https://vercel.com/docs/functions/configuring-functions/region ; https://vercel.com/docs/regions ; https://vercel.com/pricing
- Neon : https://neon.com/pricing ; https://neon.com/docs/introduction/regions
- Scalingo : https://doc.scalingo.com/platform/networking/public/routing ; https://scalingo.com/pricing ; https://doc.scalingo.com/platform/getting-started/free-trial ; https://doc.scalingo.com/platform/internals/regions
- Clever Cloud : https://www.clever.cloud/developers/doc/manage/request-flow/ ; https://www.clever.cloud/developers/doc/deploy/databases/postgresql/ ; https://www.clever.cloud/developers/doc/manage/scaling/ ; https://www.clever.cloud/pricing/
