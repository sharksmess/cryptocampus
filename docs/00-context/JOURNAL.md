# Journal du projet

Historique du projet, **une entree par etape franchie** (tranche livree, adoption d'usine, point d'arret), redigee a la fin de l'etape et versionnee ici. Regle : `.claude/rules/documentation.md`. Complements : `docs/DECISIONS.md` (decisions), `docs/04-runbooks/FRICTION.md` (incidents), `docs/04-runbooks/evidence/` (preuves des tranches).

| # | Dates | Etape | Resultat | Preuves |
|---|---|---|---|---|
| 01 | 2026-12-14 | [PRD de la V1](journal/01-prd.md) | PRD approuve (D-014) | PR `docs/cadrage` |
| 02 | 2026-12-14 | [Architecture de la V1](journal/02-architecture.md) | Approuvee (D-046), socle gele | PR `docs/cadrage`, PR `docs/gate-architecture` |
| 03 | 2026-12-14 au 2026-12-15 | [Tranche 001 compte-mise-en-ligne](journal/03-tranche-001-compte-mise-en-ligne.md) | Compte, connexion, deconnexion, garde ; mise en ligne preparee ; trois relecteurs PASS | `docs/04-runbooks/evidence/001.md`, PR `slice/001-compte-mise-en-ligne` |
| 04 | 2026-12-15 au 2026-12-21 | [Mise en ligne privee de la tranche 001](journal/04-mise-en-ligne-001.md) | En ligne, privee, region `fra1`, limiteur et role verifies (D-074) | `docs/04-runbooks/evidence/001.md` (Complements), PR `docs/mise-en-ligne-001` |
