# Registre des decisions

Registre unique et chronologique de **toutes** les decisions du projet : humaines et d'agents, produit et techniques. Regle : `.claude/rules/documentation.md`. Le detail vit dans l'ADR, le journal de tranche ou la PR cites en lien ; ici, une ligne par decision.

Decideur : `humain` pour toute decision de l'humain (gates, arbitrages, fusions, priorites) ; sinon le nom de l'agent.

| ID | Date | Decision | Decideur | Portee | Lien |
|---|---|---|---|---|---|
| D-001 | 2026-12-14 | Socle technique : profil `nextjs-drizzle-postgres` (Next.js App Router, Drizzle, PostgreSQL, Better-Auth, Vitest + Playwright, pnpm). Options ecartees : `nestjs-prisma-postgres` (backend separe et frontend a deployer a part, trop lourd pour une logique metier legere : progression, quiz), `fastapi-sqlalchemy-postgres` (pas de composante donnees ou ML, frontend separe). Raison : un seul deploiement et un seul langage de la base aux ecrans interactifs, le chemin le plus court vers la mise en ligne privee des la tranche 001 (note de cadrage, section 5) ; socle deja eprouve sur Signet et liste-courses | humain | projet | `stack.json`, `docs/00-context/NOTE-CADRAGE.md` |
| D-002 | 2026-12-14 | `billing: none` : aucun paiement en premiere version (modele gratuit au depart, note de cadrage section 1) ; un passage au payant plus tard passera par un ADR et la reouverture du gate | humain | projet | `stack.json` |
| D-003 | 2026-12-14 | `queue: none` : aucune tache de fond prevue en premiere version (pas d'e-mails de masse ni de calcul differe) ; option ecartee : Inngest des le depart. Un besoin reel (ex. rappels par e-mail) passera par un ADR | humain | projet | `stack.json` |
| D-004 | 2026-12-14 | `tenancy: undecided` : le modele d'isolation (probablement `single-user`, chaque apprenant ne voit que sa progression) est tranche en phase 2, une fois le PRD ecrit | init-stack | projet | `stack.json` |
| D-005 | 2026-12-14 | Premier commit du depot fait directement sur `main` (adoption de l'usine, socle, cadrage), seule exception au « jamais de commit sur main » prevue par le pre-commit (usine 1.6.6) : aucune PR n'est possible avant qu'existent `main` et un depot distant. Option ecartee : commit sur une branche renommee ensuite (contournement de liste-courses) | humain | projet | premier commit de `main` |
