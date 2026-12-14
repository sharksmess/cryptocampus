# Note de cadrage — cryptocampus

Redigee par l'orchestrateur (cowork) le 2026-12-14, a partir des echanges avec l'humain. **Source d'entree de `/spec`** : le PRD la reprend, la precise et la soumet a l'humain ; ce qui n'y est pas tranche devient une question pour lui, jamais une supposition. Troisieme projet de l'usine (apres Signet et liste-courses), demarre sous l'usine 1.6.7 sans la modifier.

## 1. Vision (mots de l'humain)
« Une application ou l'on peut tout apprendre sur les cryptomonnaies, pour des debutants qui veulent se lancer. » Pour se differencier des videos et des sites existants : **le plus interactif possible**, pour stimuler l'utilisateur, « pas simplement de la lecture » ; **beaucoup de visuel, ludique**.

- **Public** : debutants complets, francophones, adultes. Aucune connaissance prealable supposee.
- **Promesse** : comprendre, puis savoir agir prudemment, en apprenant par l'action.
- **Modele** : gratuit au depart ; payant peut-etre plus tard, selon l'engouement (rien a construire pour cela maintenant, mais ne pas le rendre impossible).
- **Contenu** : les lecons sont redigees par l'agent (Claude), pas par l'humain, qui apprend lui aussi le sujet. Voir section 4.

## 2. Regles qui ne se discutent pas (decisions humaines du 2026-12-14)
Cadre legal verifie le 2026-12-14 (sources en section 7) : dire dans quoi investir peut constituer un conseil en investissement, soumis a autorisation ; un contenu pedagogique peut, dans certains cas, etre requalifie en conseil ou en recommandation ; depuis la fin de la periode transitoire MiCA (1er juillet 2026), le conseil sur crypto-actifs exige un agrement.
1. **Eduquer, jamais conseiller.** Aucune crypto, plateforme, strategie ni moment d'achat ou de vente n'est recommande, ni suggere par un classement ou un exemple oriente. Les exemples nomment des mecanismes, pas des produits a acheter.
2. **Aucune promotion.** Aucun lien d'affiliation, code de parrainage, publicite ou partenariat avec une plateforme. Une plateforme ne peut etre citee que pour illustrer une verification (ex. « verifier qu'un prestataire est agree sur le registre de l'AMF »).
3. **Jamais d'argent reel.** Pas de connexion a un portefeuille, une plateforme ou une blockchain reelle ; aucune cle, aucune adresse reelle demandee a l'utilisateur. Les simulations utilisent de l'argent fictif, clairement presente comme tel.
4. **Avertissement visible** sur chaque lecon et chaque simulation : contenu pedagogique, pas un conseil en investissement ; les crypto-actifs sont risques, on peut perdre tout son capital.
5. **Les risques avant les promesses** : chaque theme presente les risques et les arnaques, pas seulement les avantages.

Ces regles seront relues par l'humain au moment d'ouvrir le site au public (section 6) ; si le doute subsiste, avis d'un professionnel du droit avant l'ouverture.

## 3. Premiere version : petite, utile, en ligne tot
Objectif : avoir **quelque chose d'utile en ligne vite**, puis ajouter par etapes. Proposition a affiner dans le PRD (l'humain tranche le perimetre) :
- **Compte** (inscription, connexion) pour retrouver sa progression.
- **Parcours de 2 ou 3 lecons courtes**, dans l'ordre : (1) c'est quoi une blockchain et une cryptomonnaie ; (2) portefeuilles et cles, se proteger ; (3) les arnaques les plus courantes. Chaque lecon : 5 a 10 minutes, decoupee en ecrans courts.
- **Au moins un element interactif par lecon**, par exemple : un schema anime ou l'on ajoute soi-meme un bloc a une chaine ; un jeu « arnaque ou pas ? » sur de faux messages ; remettre dans l'ordre une phrase de recuperation fictive.
- **Un quiz** en fin de lecon, avec explication de chaque reponse.
- **Progression visible** : lecons terminees, score aux quiz.

**Plus tard** (backlog, rien dans la premiere version) : glossaire ; portefeuille d'entraînement a argent fictif ; badges, niveaux, series de jours ; cours en direct (lecture seule, source publique, sans aucun commentaire d'achat) ; version payante.

**Exigences d'experience** : tres visuel et ludique ; pense d'abord pour le telephone ; accessible (contraste, navigation au clavier, alternative textuelle aux animations et aux schemas, animations reduites si l'utilisateur le demande a son systeme) ; tout en francais, accents compris (lecon de liste-courses).

## 4. Les lecons : comment elles s'ecrivent et se verifient
L'humain ne peut pas verifier seul la justesse du contenu. Donc :
- **Sources obligatoires** : chaque affirmation factuelle d'une lecon s'appuie sur une source citee en fin de lecon : AMF, ESMA, Banque de France, documentation officielle des protocoles (ex. livre blanc de Bitcoin). Pas de blog ni de reseau social comme source unique.
- **Date de verification** sur chaque lecon : le domaine bouge vite ; une lecon de plus d'un an est a relire.
- **Relecture dediee du contenu** avant publication, comme les relectures du code : justesse, respect de la section 2, clarte pour un debutant. Verdict ecrit. L'usine n'a pas encore d'agent pour cela : l'architecture dira comment l'organiser (agent de relecture de contenu, ou etape de relecture humaine guidee). Decision a soumettre a l'humain.
- **Le contenu vit dans le depot** (fichiers versionnes, relus comme du code), pas dans une interface d'administration, au moins pour la premiere version.

## 5. Mise en ligne des la tranche 001
Ce projet sert aussi a eprouver la **mise en ligne**, seule partie de l'usine jamais faite (aucun projet n'a passe la porte `release`).
- La tranche 001 est mise en ligne **en prive** (seul l'humain y accede : protection par mot de passe de l'hebergeur, ou liste d'acces). Chaque tranche suivante part en ligne a sa fusion.
- **Hebergeur a choisir a l'architecture**, avec un comparatif soumis a l'humain (2 ou 3 options). Criteres : donnees hebergees dans l'Union europeenne ; formule gratuite ou tres peu chere pour l'usage prive ; compatible avec le socle choisi et une base PostgreSQL ; **comment son proxy transmet l'adresse IP du client** (il ecrase `X-Forwarded-For`, il y ajoute, ou il pose son propre en-tete) — c'est ce qui decide de la configuration du limiteur de connexions (lecon de Signet, sa decision D-169) ; deploiement depuis GitHub ; variables secretes gerees par l'hebergeur.
- Les comptes chez l'hebergeur et la base en ligne sont crees **par l'humain**, a son nom ; l'agent ne voit jamais leurs secrets. Les secrets de production ne servent jamais aux tests.

## 6. Lecons des deux premiers projets, a appliquer des le depart
- **Limiteur de connexions** : la source de l'adresse IP est configuree pour l'hebergeur choisi, et un test l'eprouve avec le limiteur actif : un `X-Forwarded-For` different a chaque essai, la 4e tentative refusee (`429`). Signet et liste-courses avaient tous deux le defaut inverse.
- **Securite des dependances** : audit au seuil modere (usine 1.6.7) ; version de Next.js sans avis connu au demarrage.
- **Ouverture au public** = porte `release`, decision humaine, avec avant elle : politique de confidentialite, suppression de compte, mentions legales, relecture des regles de la section 2, en-tetes de securite. Jamais de vrais utilisateurs avant.
- **Donnees personnelles minimales** : e-mail, mot de passe, progression. Rien d'autre sans raison ecrite.

## 7. Sources du cadre legal (consultees le 2026-12-14)
- ESMA et AMF, fiche « Finfluenceurs » pour la France (janvier 2026) : https://esma.europa.eu/sites/default/files/2026-01/FR_France_fr_-_Finfluencers_factsheet.pdf
- AMF, « Conseil sur crypto-actifs : l'AMF met a jour sa doctrine concernant les CIF » : https://www.amf-france.org/fr/actualites-publications/actualites/conseil-sur-crypto-actifs-lamf-met-jour-sa-doctrine-concernant-les-cif
- AMF, « Entree en application du reglement europeen MiCA : quelles consequences pour les detenteurs de cryptos » (fin de la transition au 1er juillet 2026).

## 8. Questions ouvertes pour `/spec`
- Perimetre exact de la premiere version (nombre de lecons, elements interactifs retenus).
- Compte obligatoire des la premiere lecon, ou premiere lecon libre sans compte ?
- Ton et personnage : un guide, une mascotte (originale), un style graphique ?
- Organisation de la relecture du contenu (section 4).
- Age minimal des utilisateurs (sujet financier : adultes ?).
