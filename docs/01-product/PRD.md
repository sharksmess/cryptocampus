# PRD — cryptocampus

Version 1, redigee le 2026-12-14 par l'orchestrateur a partir de la note de cadrage (`docs/00-context/NOTE-CADRAGE.md`) et des reponses de l'humain du meme jour (decisions D-006 a D-010, puis revue des hypotheses D-012 et D-013). Statut : **en attente d'approbation humaine** (`.\gates.ps1 approve-prd`).

Les regles de la section 2 de la note de cadrage (eduquer sans conseiller, aucune promotion, jamais d'argent reel, avertissement visible, les risques avant les promesses) sont **reprises ici comme exigences** et ne se rediscutent pas dans les tranches.

## Probleme et utilisateur cible

**Utilisateur** : adulte francophone (18 ans ou plus), debutant complet en cryptomonnaies, qui veut « se lancer » sans rien y connaitre.

**Douleur** : il ne sait pas par ou commencer, ne comprend pas le vocabulaire (blockchain, portefeuille, cle, phrase de recuperation) et est expose aux arnaques, qui visent precisement les debutants. Les ressources existantes sont soit passives (videos, articles longs), soit orientees vers l'achat (influenceurs, plateformes qui veulent le faire investir).

**Ce qu'il fait aujourd'hui** : il regarde des videos, lit des articles ou des fils sur les reseaux sociaux, souvent ecrits par des gens qui ont quelque chose a vendre ; il apprend en achetant, donc en prenant un risque reel.

**Ce que cryptocampus lui apporte** : des lecons courtes, tres visuelles et **interactives** (on manipule, on joue, on se trompe sans consequence), neutres (aucune recommandation, aucune promotion), sourcees, qui presentent les risques avant les promesses. Promesse : comprendre, puis savoir agir prudemment.

**Qui paie** : personne en premiere version (gratuit, D-002).

## Perimetre du MVP

La premiere version (V1) est volontairement petite, pour etre en ligne tot (en prive d'abord, note de cadrage section 5).

1. **Compte** : inscription (e-mail, mot de passe, declaration « 18 ans ou plus »), connexion, deconnexion. Le compte est **obligatoire avant toute lecon** (D-007).
2. **Parcours de 3 lecons courtes** (D-006), chacune de 5 a 10 minutes, decoupee en ecrans courts :
   - **L1 — C'est quoi une blockchain et une cryptomonnaie.** Interactif : schema anime ou l'utilisateur ajoute lui-meme un bloc a une chaine (et voit qu'un bloc modifie casse la chaine).
   - **L2 — Portefeuilles et cles : se proteger.** Interactif : remettre dans l'ordre une phrase de recuperation **fictive**.
   - **L3 — Les arnaques les plus courantes.** Interactif : jeu « arnaque ou pas ? » sur de faux messages.
3. **Un quiz en fin de chaque lecon**, avec l'explication de chaque reponse.
4. **Progression visible** : lecons terminees, meilleur score a chaque quiz.
5. **Regles de progression** (D-009) : une lecon est terminee des que son quiz est soumis, quel que soit le score ; les 3 lecons sont accessibles dans n'importe quel ordre, l'ordre conseille est affiche ; un quiz est rejouable sans limite, le meilleur score est conserve.
6. **Avertissement** visible sur chaque lecon et chaque element interactif.
7. **Sources et date de verification** en fin de chaque lecon.
8. **Mascotte originale** qui guide l'apprenant et commente ses reponses, **tutoiement** (D-010).
9. **Mise en ligne privee des la tranche 001** : seul l'humain accede au site ; chaque tranche suivante part en ligne a sa fusion.
10. **Experience** : pensee d'abord pour le telephone, accessible, entierement en francais avec accents.

## Hors-perimetre (explicite)

Rien de ce qui suit n'est construit en V1. Toute demande qui y touche est une nouvelle tranche du backlog, decidee par l'humain.

- **Pas de lecon au-dela des 3** de la V1 ; pas de glossaire.
- **Pas de portefeuille d'entrainement**, pas de simulation d'achat ou de vente, meme a argent fictif.
- **Pas de cours en direct**, ni d'aucune donnee de marche (prix, graphiques, classements de cryptos).
- **Pas de badges, niveaux, series de jours**, classements entre utilisateurs ou partage social.
- **Pas d'acces sans compte** a une lecon, meme partiel (D-007).
- **Pas de deblocage sequentiel** ni de seuil de reussite au quiz (D-009).
- **Pas de paiement**, d'abonnement, de palier ni de compteur d'usage (D-002).
- **Pas d'interface d'administration** du contenu : les lecons vivent dans le depot.
- **Pas d'e-mail envoye par l'application** en V1 : ni verification d'adresse, ni reinitialisation de mot de passe, ni rappel (hypothese H-03 ; prealable a l'ouverture au public).
- **Pas de connexion par fournisseur tiers** (Google, Apple), pas de SSO, pas d'authentification a deux facteurs.
- **Pas d'organisation, d'equipe, de classe ou d'enseignant** : aucun compte ne voit la progression d'un autre.
- **Pas de lien vers une plateforme, aucun lien d'affiliation, code de parrainage, publicite ni partenariat.**
- **Aucune connexion a un portefeuille, une plateforme ou une blockchain reelle** ; aucune cle ni adresse reelle demandee.
- **Pas d'autre langue que le francais**, pas de multi-devise.
- **Pas d'application mobile native** : site web adapte au telephone uniquement.
- **Pas de suppression de compte en libre-service ni de pages legales** en V1 privee : elles sont des prealables a la porte `release` (ouverture au public), donc des tranches a part avant elle.
- **Pas de reprise a l'ecran pres** d'une lecon interrompue (hypothese H-04).

## Unite de compte et modele de roles

**Unite de compte : l'utilisateur seul** (`single-user`). Pas d'organisation, pas de membres, pas de donnees partagees entre comptes. Chaque apprenant ne voit et ne modifie que sa propre progression. Le modele d'isolation technique (`tenancy`, D-004) est tranche a l'architecture ; le PRD fixe l'exigence : **toute lecture ou ecriture de progression est filtree sur l'utilisateur connecte**.

**Roles** : un seul, **apprenant**.

| Role | Droits |
|---|---|
| apprenant | creer son compte, se connecter, se deconnecter ; lire les 3 lecons ; utiliser les elements interactifs ; soumettre les quiz ; lire sa propre progression |
| (visiteur non connecte) | voir la page d'accueil, s'inscrire, se connecter ; rien d'autre |

Il n'y a **pas de role administrateur** dans l'application : le contenu est modifie dans le depot, par PR.

**Donnees personnelles** (minimales, note de cadrage section 6) : e-mail, mot de passe (stocke hache), declaration d'age (vrai/faux, horodatee), progression (lecons terminees, meilleur score par quiz). **Aucune date de naissance**, aucun nom, aucune autre donnee sans raison ecrite au registre.

## Modele de revenu et evenements factures

**Aucun revenu en V1** : gratuit (D-002), `billing: none`. **Aucun evenement facture**, rien n'est compte a des fins de facturation.

Un passage au payant plus tard (« selon l'engouement ») passera par un ADR et la reouverture du gate. Rien n'est construit pour cela maintenant ; la seule precaution est de ne pas le rendre impossible : le compte utilisateur est l'unite qui serait facturee, ce qui ne demande aucune structure supplementaire aujourd'hui.

## User stories

Notation : `US-NN`, criteres `CA-NN.n`. Chaque critere est verifiable par un test automatise, sauf mention « verification humaine ».

### US-01 — S'inscrire
En tant que debutant, je veux creer un compte pour retrouver ma progression.
- CA-01.1 Une inscription avec e-mail valide, mot de passe d'au moins 12 caracteres et case « J'ai 18 ans ou plus » cochee cree le compte et connecte l'utilisateur, qui arrive sur son parcours.
- CA-01.2 Une inscription sans la case d'age cochee est refusee avec un message en francais ; aucun compte n'est cree.
- CA-01.3 Une inscription avec un e-mail deja utilise est refusee avec un message qui **ne revele pas** que l'adresse existe deja (meme message et meme code que tout autre refus d'inscription).
- CA-01.4 Une inscription avec un e-mail mal forme ou un mot de passe de moins de 12 caracteres est refusee avec un message en francais.
- CA-01.5 Le mot de passe n'est jamais stocke en clair ni renvoye dans une reponse.
- CA-01.6 La date et l'heure de la declaration d'age sont enregistrees avec le compte ; aucune date de naissance n'est demandee.

### US-02 — Se connecter et se deconnecter
- CA-02.1 Une connexion avec les bons identifiants ouvre une session et mene au parcours.
- CA-02.2 Une connexion avec un mauvais mot de passe ou un e-mail inconnu renvoie le meme message generique, sans indiquer lequel est faux.
- CA-02.3 Limiteur : depuis une meme adresse IP client, la 4e tentative de connexion echouee dans la fenetre du limiteur est refusee avec `429`, **y compris quand chaque tentative porte un `X-Forwarded-For` different** (la source de l'adresse IP est celle de l'hebergeur choisi, qui ecrase cet en-tete, ADR-0003 ; test avec le limiteur actif). Aucune limite par compte en V1 (D-022) : elle permettrait a un tiers qui connait un e-mail de bloquer ce compte ; elle est tranchee avant l'ouverture au public. *(Formulation precedente, approuvee avec le PRD : « pour un meme compte » ; corrigee par D-022.)*
- CA-02.4 La deconnexion invalide la session : une requete ulterieure avec l'ancien cookie vers une page de lecon redirige vers la connexion.

### US-03 — Acceder aux lecons seulement connecte
- CA-03.1 Un visiteur non connecte qui demande une page de lecon, de quiz ou de parcours est redirige vers la connexion.
- CA-03.2 Un appel non authentifie a une route qui lit ou ecrit la progression renvoie `401`.
- CA-03.3 Un utilisateur connecte ne peut ni lire ni modifier la progression d'un autre : toute tentative (identifiant d'un autre utilisateur dans la requete) est sans effet sur les donnees de l'autre et ne renvoie aucune de ses donnees.

### US-04 — Voir mon parcours
En tant qu'apprenant, je veux voir ou j'en suis.
- CA-04.1 La page parcours liste les 3 lecons dans l'ordre conseille (L1, L2, L3), avec pour chacune : titre, duree estimee, statut (« a faire » ou « terminee ») et meilleur score au quiz (« — » s'il n'a jamais ete soumis).
- CA-04.2 Les 3 lecons sont ouvrables quel que soit l'etat des autres.
- CA-04.3 Un nouveau compte voit les 3 lecons « a faire ».
- CA-04.4 Apres soumission du quiz de L2 seule, L2 apparait « terminee » avec son score, L1 et L3 « a faire ».

### US-05 — Suivre une lecon
- CA-05.1 Une lecon est une suite d'ecrans courts ; l'apprenant peut avancer et revenir a l'ecran precedent, au doigt comme au clavier.
- CA-05.2 Un indicateur montre la position dans la lecon (ex. « 3 / 9 »).
- CA-05.3 Le dernier ecran de contenu affiche les sources de la lecon (titre, organisme, lien) et sa date de verification, puis mene au quiz.
- CA-05.4 La mascotte apparait sur les ecrans de la lecon et dans les retours du quiz et des elements interactifs ; son texte tutoie l'apprenant.
- CA-05.5 Une lecon rouverte reprend a son premier ecran (H-04).

### US-06 — L1 : ajouter un bloc a la chaine
- CA-06.1 L'apprenant peut ajouter un bloc a une chaine affichee ; le nouveau bloc apparait relie au precedent.
- CA-06.2 Quand l'apprenant modifie le contenu d'un bloc existant, la chaine signale visuellement **et en texte** que les blocs suivants ne sont plus valides.
- CA-06.3 L'element est entierement utilisable au clavier et a une alternative textuelle qui decrit son etat.
- CA-06.4 Aucune donnee de l'element n'est envoyee a une blockchain ou un service externe.

### US-07 — L2 : remettre une phrase de recuperation fictive dans l'ordre
- CA-07.1 L'element presente des mots dans le desordre, que l'apprenant remet dans l'ordre (glisser-deposer ou selection successive, au doigt et au clavier).
- CA-07.2 Un ordre juste est confirme ; un ordre faux est signale, avec possibilite de reessayer.
- CA-07.3 L'element affiche clairement qu'il s'agit d'une phrase **fictive** et rappelle qu'une vraie phrase ne se saisit jamais sur un site ni ne se communique a personne.
- CA-07.4 L'element ne demande jamais a l'apprenant de saisir une phrase, une cle ou une adresse ; les mots fictifs ne proviennent pas d'une phrase reelle generee a partir d'un portefeuille.

### US-08 — L3 : arnaque ou pas ?
- CA-08.1 L'element presente une serie de faux messages (au moins 5) ; pour chacun, l'apprenant repond « arnaque » ou « pas arnaque ».
- CA-08.2 Chaque reponse est suivie de l'explication des indices du message.
- CA-08.3 Un score est affiche a la fin de la serie ; il n'entre pas dans la progression (seul le quiz compte).
- CA-08.4 Aucun faux message ne reprend le nom, le logo ou la charte d'une plateforme ou d'une personne reelle ; les liens des faux messages ne sont pas cliquables.

### US-09 — Faire le quiz d'une lecon
- CA-09.1 Le quiz d'une lecon comporte des questions a choix ; il ne peut etre soumis que lorsque chaque question a une reponse.
- CA-09.2 Apres soumission, chaque question affiche la bonne reponse et son explication, que l'apprenant ait juste ou faux.
- CA-09.3 Le score (bonnes reponses / total) est calcule **cote serveur** a partir des reponses envoyees ; un score envoye par le client est ignore.
- CA-09.4 La premiere soumission marque la lecon « terminee », quel que soit le score.
- CA-09.5 Une nouvelle soumission ne remplace le score enregistre que si elle est meilleure ; une soumission moins bonne laisse le meilleur score inchange.
- CA-09.6 Une soumission qui reference une lecon, une question ou une reponse inexistante est refusee (`400`) sans modifier la progression.

### US-10 — Etre averti
- CA-10.1 Chaque ecran de lecon, chaque element interactif et le quiz affichent l'avertissement : contenu pedagogique, pas un conseil en investissement ; les crypto-actifs sont risques, on peut perdre tout son capital.
- CA-10.2 L'avertissement est lisible sur un ecran de 360 px de large sans action de l'utilisateur (pas replie par defaut).

### US-11 — Contenu source, date et relu
- CA-11.1 Chaque lecon (fichier du depot) declare au moins une source et une date de verification ; un controle automatique fait echouer la verification du depot si l'une manque.
- CA-11.2 Une lecon dont la date de verification a plus d'un an est signalee par un controle automatique (avertissement dans la sortie de verification).
- CA-11.3 Chaque source appartient a la liste des sources admises (AMF, ESMA, Banque de France, documentation officielle d'un protocole) ou est justifiee dans la lecon ; un blog ou un reseau social n'est jamais source unique (verification par la relecture de contenu).
- CA-11.4 Chaque lecon a un verdict de relecture de contenu ecrit et versionne avant d'etre publiee : justesse, respect des regles de la note de cadrage section 2, clarte pour un debutant (verification humaine sur le verdict ; organisation de la relecture tranchee a l'architecture, H-06).
- CA-11.5 Aucune lecon, aucun element interactif, aucun quiz ne nomme une crypto, une plateforme ou une strategie comme choix a faire ; une plateforme n'est citee que pour illustrer une verification (verification par la relecture de contenu).

### US-12 — Accessibilite et confort
- CA-12.1 Toutes les pages et tous les elements interactifs sont utilisables au clavier seul (tests de bout en bout au clavier).
- CA-12.2 Avec la preference systeme « reduire les animations », aucune animation decorative ne joue et les schemas animes sont remplaces par leur etat final ou une sequence d'etapes.
- CA-12.3 Chaque schema, image ou animation porteur de sens a une alternative textuelle.
- CA-12.4 Un controle automatique d'accessibilite (regles WCAG 2.1 AA) ne releve aucune violation sur les pages accueil, parcours, une lecon et un quiz.
- CA-12.5 Les pages sont utilisables sans defilement horizontal a 360 px de large.
- CA-12.6 Tous les textes de l'interface sont en francais, accents compris.

### US-13 — Mise en ligne privee
- CA-13.1 Des la tranche 001, le site est deploye chez l'hebergeur retenu, dans l'Union europeenne.
- CA-13.2 Un visiteur sans l'acces prive (mot de passe de l'hebergeur ou liste d'acces) n'atteint aucune page de l'application.
- CA-13.3 Chaque fusion sur `main` met en ligne la nouvelle version.
- CA-13.4 Les secrets de production sont geres par l'hebergeur ; aucun n'est dans le depot ni utilise par les tests.

## Contraintes non fonctionnelles

- **Charge** : V1 privee, un seul utilisateur (l'humain). Dimensionnement cible a l'ouverture : quelques centaines d'inscrits et quelques dizaines de sessions simultanees (H-05). Aucun besoin de mise a l'echelle horizontale.
- **Latence** : une page de lecon s'affiche en moins de 2,5 s (Largest Contentful Paint) sur un telephone de milieu de gamme en 4G ; une soumission de quiz repond en moins de 500 ms cote serveur (p95).
- **Disponibilite** : aucun engagement de service en V1 ; celle de la formule de l'hebergeur suffit. Une indisponibilite n'entraine aucune perte de progression deja enregistree.
- **Retention** : la progression est conservee tant que le compte existe. Les journaux techniques ne contiennent ni mot de passe, ni jeton, ni e-mail en clair, et sont conserves 30 jours au plus (H-07).
- **Hebergement** : donnees dans l'Union europeenne (application et base). Hebergeur choisi a l'architecture sur comparatif de 2 ou 3 options soumis a l'humain (note de cadrage section 5).
- **Reglementation** :
  - **Cadre financier** (MiCA, doctrine AMF sur le conseil et les finfluenceurs) : eduquer, jamais conseiller ; aucune promotion ; voir note de cadrage sections 2 et 7. Relecture des regles par l'humain avant l'ouverture, avis d'un professionnel du droit si le doute subsiste.
  - **RGPD** : donnees minimales ; avant l'ouverture au public (porte `release`) : politique de confidentialite, mentions legales, suppression de compte, reinitialisation de mot de passe (H-03).
- **Securite** : hachage des mots de passe, sessions par cookie `HttpOnly` et `Secure`, limiteur de connexions (CA-02.3), en-tetes de securite avant l'ouverture, audit des dependances au seuil modere, version de Next.js sans avis de securite connu au demarrage.
- **Compatibilite** : deux dernieres versions de Chrome, Safari (iOS compris), Firefox et Edge ; largeur minimale 360 px.

## Risques

1. **Requalification du contenu en conseil ou en promotion.** Une formulation, un exemple ou un faux message de L3 peut etre lu comme une recommandation (nommer une crypto « pour commencer », une plateforme « fiable »).
   *Signal d'alerte precoce* : un verdict de relecture de contenu qui releve un nom de crypto ou de plateforme hors illustration d'une verification ; toute demande de « donner un exemple concret d'achat ».
2. **Erreurs factuelles dans des lecons redigees par l'agent**, que l'humain ne peut pas verifier seul.
   *Signal d'alerte precoce* : une affirmation sans source admise, une source qui ne dit pas ce que la lecon lui attribue, une date de verification qui depasse un an (CA-11.2).
3. **L'interactivite devore le calendrier.** Trois elements interactifs sur mesure, accessibles au clavier et sans animation pour qui le demande, plus une mascotte originale, coutent plus que du texte ; la mise en ligne « tot » glisse.
   *Signal d'alerte precoce* : une tranche de lecon qui depasse de moitie son estimation, ou un element interactif dont l'alternative accessible est repoussee « a plus tard ».

## Hypotheses prises

Revues par l'humain le 2026-12-14 : H-01 corrigee (D-012), H-02 a H-10 validees (D-013).

- **H-01** Mot de passe : **12 caracteres minimum**, sans autre regle de composition (correction humaine, D-012 : recommandation de la CNIL lorsque le mot de passe est la seule protection du compte). Valeur initialement proposee et ecartee : 8 caracteres.
- **H-02** Le message de refus d'inscription est identique quel que soit le motif lie a l'existence du compte (CA-01.3), pour ne pas reveler qu'une adresse est inscrite.
- **H-03** Aucun e-mail envoye en V1 privee (pas de verification d'adresse, pas de reinitialisation de mot de passe). La reinitialisation de mot de passe et un service d'envoi d'e-mails deviennent des prealables a la porte `release`.
- **H-04** Une lecon rouverte reprend a son premier ecran ; seule la fin de lecon (quiz soumis) est enregistree.
- **H-05** Dimensionnement a l'ouverture : quelques centaines d'inscrits, quelques dizaines de sessions simultanees.
- **H-06** L'organisation de la relecture de contenu (agent dedie ou relecture humaine guidee) est tranchee a l'architecture, sur proposition soumise a l'humain (note de cadrage section 4). Le PRD n'exige que le verdict ecrit et versionne par lecon.
- **H-07** Journaux techniques conserves 30 jours au plus.
- **H-08** Le score de l'element interactif de L3 n'est pas enregistre ; seul le quiz compte dans la progression.
- **H-09** Chaque quiz compte 5 questions a choix (ajustable lecon par lecon dans le contenu, sans changer les regles de progression).
- **H-10** Le nom, l'apparence et la personnalite de la mascotte sont proposes dans une tranche dediee et valides par l'humain ; elle est originale (aucune ressemblance avec un personnage ou une marque existants).
