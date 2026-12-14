# ADR-0002 — Relecture de contenu : agent `content-reviewer`, verdict valide par l'humain

- **Statut** : accepte (decision humaine D-016, 2026-12-14)
- **Date** : 2026-12-14
- **Phase** : 2 (architecture)

## Contexte
Les lecons sont redigees par l'agent et l'humain ne peut pas verifier seul leur justesse (note de cadrage section 4, PRD risque 2). Le risque principal du produit est la requalification du contenu en conseil ou en promotion (PRD risque 1, cadre MiCA et doctrine AMF). Le PRD exige un verdict de relecture ecrit et versionne par lecon avant publication (CA-11.3, CA-11.4, CA-11.5) et renvoie l'organisation de cette relecture a l'architecture (H-06). L'usine n'a pas d'agent pour cela : ses trois relecteurs jugent du code.

## Options envisagees
### Option A — Agent `content-reviewer` + validation humaine
Un agent dedie, en contexte neuf et en lecture seule sur le contenu, applique une grille fixe et ecrit un verdict par lecon ; l'humain le lit et le valide avant fusion. L'agent fait le travail de verification des sources ; l'humain garde un regard systematique sur le risque principal. Cout : un agent a ecrire et a maintenir, une etape humaine par lecon.
### Option B — Relecture humaine guidee
L'humain remplit lui-meme la grille. Pas d'agent, mais beaucoup de temps humain, et l'humain n'a pas l'expertise pour verifier la justesse : la grille ne compense pas ce manque.
### Option C — Agent seul
Plus rapide, mais le risque de requalification n'a plus de regard humain systematique ; un verdict d'agent « conforme » ne protege pas l'humain, qui publie sous son nom.

## Decision
**Option A**, choisie par l'humain sur recommandation de l'orchestrateur.

Organisation :
1. **Agent** `.claude/agents/content-reviewer.md`, cree dans la tranche qui livre la premiere lecon (backlog). Lecture seule sur `content/` ; il peut consulter les sources citees. Il ne corrige rien : il juge.
2. **Grille** (une ligne par critere, verdict `conforme` / `a corriger` / `bloquant` et justification) :
   - **Sources** : chaque affirmation factuelle rattachee a une source citee ; chaque source dans la liste admise (AMF, ESMA, Banque de France, documentation officielle d'un protocole) ou justifiee ; aucune source unique de type blog ou reseau social ; la source dit bien ce que la lecon lui attribue (CA-11.3).
   - **Justesse** : aucune affirmation fausse ou trompeuse pour un debutant.
   - **Regles de la note de cadrage section 2** : aucun conseil, aucune promotion, aucune crypto, plateforme ou strategie presentee comme un choix a faire ; une plateforme citee seulement pour illustrer une verification ; les risques avant les promesses ; jamais d'argent reel (CA-11.5).
   - **Avertissement** present sur chaque ecran, element interactif et quiz (CA-10.1).
   - **Clarte** pour un debutant complet : vocabulaire explique a sa premiere apparition, tutoiement, francais accentue.
   - **Quiz** : une seule bonne reponse par question, explication juste pour chaque reponse.
   - **L3** : aucun faux message ne reprend nom, logo ou charte d'une plateforme ou personne reelle ; liens non cliquables (CA-08.4).
3. **Verdict** ecrit dans `docs/04-runbooks/content-reviews/<lecon>-<date>.md`, versionne dans la PR de la lecon, cite par la fiche de preuves. Un critere `bloquant` empeche la cloture de la tranche.
4. **Validation humaine** : l'humain lit le verdict (et les passages signales) avant de fusionner ; sa validation est une ligne au registre (decideur humain), comme une fusion.
5. **Relecture a nouveau** de toute lecon dont le contenu change, et de toute lecon dont la date de verification depasse un an (CA-11.2).

## Consequences acceptees
- Chaque tranche de lecon porte une etape de plus et un temps humain de lecture du verdict (estime a 10-15 min par lecon). C'est le prix d'un regard humain sur le risque principal.
- L'agent peut se tromper avec assurance ; la validation humaine ne vaut que pour ce que l'humain lit. Le verdict doit donc citer les passages, pas seulement conclure.
- Un agent ajoute a ce projet seulement (pas a l'usine) : s'il fait ses preuves, sa remontee dans l'usine est une decision a part.
- Aucun avis juridique n'est remplace par cette relecture : l'avis d'un professionnel du droit reste prevu avant l'ouverture si le doute subsiste (PRD, reglementation).

## Signal de reexamen
Un verdict `conforme` sur une lecon ou l'humain trouve ensuite un probleme de conseil ou d'erreur factuelle ; ou un temps de relecture humaine qui depasse durablement 30 min par lecon.
