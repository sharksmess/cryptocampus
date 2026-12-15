# ADR-0005 — Authentification : Better-Auth par e-mail et mot de passe, limiteur par IP stocke en base

- **Statut** : accepte (socle D-001 ; limiteur : decision humaine D-022, 2026-12-14)
- **Date** : 2026-12-14
- **Phase** : 2 (architecture)

## Contexte
Le compte est obligatoire avant toute lecon (D-007). Le PRD exige : inscription par e-mail, mot de passe de 12 caracteres minimum (D-012) et case « 18 ans ou plus » horodatee (D-008, CA-01.6) ; refus d'inscription et de connexion non revelateurs (CA-01.3, CA-02.2) ; deconnexion qui invalide la session (CA-02.4) ; limiteur de connexions qui resiste a un `X-Forwarded-For` forge (CA-02.3, lecon Signet D-169). Aucun e-mail n'est envoye en V1 (H-03), aucun fournisseur tiers ni second facteur. Better-Auth est au socle (D-001). L'application tourne en fonctions serverless sur Vercel (ADR-0003) : aucun etat en memoire n'est partage entre requetes.

## Options envisagees

### Authentification
- **Better-Auth, e-mail et mot de passe** (retenue) : au socle, sessions en base, adaptateur Drizzle, champs additionnels sur l'utilisateur.
- Implementation maison : ecartee, aucun gain et un risque de securite.

### Cle du limiteur de connexions
1. **IP client seule** (retenue, D-022) : sur Vercel, `x-forwarded-for` est ecrase par la plateforme (« do not forward external IPs », ADR-0003) ; une IP forgee par le client est jetee. Protege contre l'essai en masse de mots de passe depuis une meme source. Ne protege pas contre une attaque distribuee sur de nombreuses IP.
2. Compte seul : bloque le devinage reparti sur plusieurs IP, mais permet a quiconque connait un e-mail de **bloquer ce compte** en echouant expres (deni de service cible).
3. **IP et compte** (option 3 de Signet) : la plus protectrice contre le devinage, mais herite du deni de service cible de l'option 2. **Non retenue en V1** : en phase privee, le seul compte est celui de l'humain, et le risque de blocage pese plus que le devinage reparti contre un mot de passe de 12 caracteres. Tranchee par l'humain avant l'ouverture au public (prealable inscrit au backlog).

### Stockage du limiteur
- **En base** (retenu) : Better-Auth `rateLimit.storage = "database"`, table decrite dans l'ERD. Seul stockage coherent entre instances serverless.
- Memoire : ecarte, chaque instance aurait son propre compteur, le limiteur serait contournable par simple repetition.
- Stockage secondaire externe (Redis, Upstash) : ecarte, dependance et service de plus (ADR) sans besoin a ce volume.

## Decision
1. **Better-Auth** avec le seul mode e-mail et mot de passe ; aucun fournisseur social, aucun plugin de second facteur, `requireEmailVerification` desactive (H-03).
2. **Mot de passe** : `minPasswordLength = 12`, `maxPasswordLength = 128`, hachage par defaut de Better-Auth (scrypt). Jamais stocke en clair, jamais renvoye (CA-01.5).
3. **Declaration d'age** : champ additionnel de l'utilisateur, horodatage pose **cote serveur** a l'inscription, seule la valeur `true` est acceptee en entree (contrat `auth.ts`). Aucune date de naissance.
4. **Sessions** : stockees en base, cookie `HttpOnly`, `Secure`, `SameSite=Lax` ; la deconnexion supprime la session en base (CA-02.4) ; ni IP ni navigateur stockes dans la session (D-043). Duree de session : valeur par defaut de Better-Auth, notee au registre par la tranche 001 (D-057) ; precise par D-066 : 7 jours fixes a compter de la connexion, sans prolongation a l'usage.
5. **Reponses non revelatrices** : le refus d'inscription pour e-mail deja inscrit est reecrit en `SIGN_UP_REJECTED` (Better-Auth renvoie nativement un code qui revele l'existence du compte) ; la connexion renvoie `INVALID_CREDENTIALS` dans tous les cas d'echec (contrat `common.ts`). Un test verifie que les deux refus sont indiscernables (statut, code, message).
6. **Limiteur** : actif dans tous les environnements, tests compris ; cle = **IP client** lue dans `x-forwarded-for` (Better-Auth `advanced.ipAddress.ipAddressHeaders`), stockage en base ; regle dediee au chemin de connexion : 3 tentatives par fenetre, la 4e refusee en `429 RATE_LIMITED` (CA-02.3). Fenetre de **15 minutes** (D-042). Purge a chaque connexion des lignes du limiteur de plus de 24 heures et des sessions expirees depuis plus de 30 jours (D-045).
7. **Aucune limite par compte** en V1 (D-022).

## Consequences acceptees
- **Le limiteur ne vaut que derriere Vercel.** Ailleurs, `x-forwarded-for` est fourni par le client et donc forgeable : l'application ne doit jamais etre exposee hors Vercel avec cette configuration. Le schema des variables d'environnement l'impose (cible de deploiement explicite).
- **Le test CA-02.3 doit reproduire le comportement de Vercel.** En local et en CI, aucun proxy n'ecrase l'en-tete : un `X-Forwarded-For` different a chaque essai passerait le limiteur, et le test echouerait a raison. La tranche 001 met donc devant le serveur de test un mandataire minimal (Node `http`, sans dependance) qui **ecrase** `x-forwarded-for` avec l'adresse de la connexion, comme Vercel ; le test passe par lui. La meme verification est rejouee une fois sur le deploiement prive, et consignee dans la fiche de preuves.
- **Requete sans IP determinable** : la tranche 001 verifie le comportement de Better-Auth quand l'en-tete manque et s'assure que le limiteur **ferme** (refus ou cle commune), jamais qu'il s'efface ; un test le prouve.
- **Le limiteur de Better-Auth compte toutes les tentatives sur le chemin**, reussies comprises, pas seulement les echecs : plus strict que la lettre de CA-02.3, accepte (l'humain, seul utilisateur, n'est gene qu'apres 3 essais dans la fenetre).
- **Pas de protection contre le devinage reparti sur de nombreuses IP** tant que la limite par compte n'est pas tranchee ; acceptable en phase privee, a trancher avant `release`.
- Aucune reinitialisation de mot de passe en V1 : un mot de passe oublie se traite a la main par l'humain sur la base. Prealable a `release` (H-03).
- Une IP partagee (reseau d'entreprise, operateur mobile avec NAT) peut faire bloquer temporairement plusieurs personnes : sans effet en phase privee, a reexaminer a l'ouverture.

## Signal de reexamen
Ouverture au public ; tentatives de connexion reparties observees dans les journaux ; changement d'hebergeur (la cle IP depend de l'ecrasement de l'en-tete par Vercel) ; besoin de connexion sans mot de passe ou par fournisseur tiers.
