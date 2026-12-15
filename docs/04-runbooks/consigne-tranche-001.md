# Consigne — tranche 001 : compte et mise en ligne privee

Redigee par l'orchestrateur (cowork) le 2026-12-14. A lire avec `/saas-factory:slice` puis `/saas-factory:implement`, **en plus** des skills, qui restent la reference. `main` contient l'architecture approuvee (PR #3, D-046). Tranche **menee avec l'humain**, pas en mode autonome : elle comporte la premiere mise en ligne de l'usine, et plusieurs gestes que lui seul peut faire. Le PC ne se met pas en veille.

## Ce que l'humain a deja decide (a inscrire au registre a l'ouverture)
- **Tranche 001 menee avec l'humain (humain, 2026-12-14)** : contrat soumis a l'humain avant les tests ; arrets a chaque geste humain ci-dessous ; mode autonome possible pour les tranches suivantes.
- **Comptes de l'humain (humain, 2026-12-14)** : l'humain a cree, a son nom, un compte Vercel (offre Hobby, connexion par GitHub) et un projet Neon `cryptocampus` en region Francfort (AWS eu-central-1). L'agent ne voit, ne lit, ne demande ni ne cite jamais leurs secrets (chaines de connexion, cles, secret de session).

## Gestes humains : comment les demander
Chaque fois que la tranche a besoin d'un geste humain (relier le depot a Vercel, saisir une variable secrete dans Vercel, lancer une migration sur la base Neon, activer la protection d'acces, verifier en navigation privee), **arrete-toi** et ecris dans ton rapport :
1. le but, en une phrase en clair ;
2. les etapes exactes, ecran par ecran, avec le **nom** de chaque variable et l'endroit ou trouver sa valeur (ex. « Neon > Dashboard > Connect, chaine *pooled* »), **jamais la valeur** ;
3. comment l'humain verifie que c'est fait, sans te montrer de secret.
Un geste qui necessiterait de te donner un secret est mal concu : trouve une autre voie (script local `*.local.ps1` lu par l'humain seul, comme dans les projets precedents).

## Points a prouver dans la tranche (en plus des criteres du contrat)
- **Region** : `vercel.json` regle `fra1` ; a la premiere mise en ligne, la fiche de preuves consigne la region effective (en-tete `x-vercel-id` d'une reponse, ou tableau de bord, releve par l'humain). Ecart = arret.
- **Acces prive** : Vercel Authentication sur « All Deployments ». L'humain verifie en navigation privee que le domaine de production demande une connexion Vercel avant toute page. Si l'offre Hobby ne le permet pas : arret et decision humaine (ADR-0003).
- **Limiteur** : le test CA-02.3 passe par le mandataire qui ecrase `x-forwarded-for` (ADR-0005) ; la meme verification est rejouee une fois sur le deploiement prive (3 connexions, la 4e en `429`, avec un `X-Forwarded-For` force different a chaque essai) et consignee.
- **Migrations de production** : jouees par l'humain avec une chaine de connexion d'administration qu'il est seul a voir ; l'application tourne avec la chaine *pooled* de Neon. Si l'ADR ne le tranche pas encore (role applicatif distinct ou non), c'est une decision manquante : arrete-toi.
- **Secrets** : `BETTER_AUTH_SECRET` de production genere par l'humain (commande donnee dans le rapport), distinct de celui des tests ; aucune valeur de production dans `.env.test.local` ni dans la CI.
- **Audit** : version de Next.js sans avis connu au seuil modere au moment de l'installation (usine 1.6.7).

## Fin de tranche
`close-slice.sh` puis `ship-slice.sh`, sorties completes dans `.logs/`. La mise en ligne de production se fait **apres** la fusion de la PR par l'humain (Vercel deploie `main`) : les verifications en ligne (region, acces prive, limiteur) sont alors consignees dans la fiche de preuves, section `## Complements`, par une petite branche `docs/` livree par `ship-branch.sh`. Rapport final en clair, avec en tete ce qui exige une decision humaine.
