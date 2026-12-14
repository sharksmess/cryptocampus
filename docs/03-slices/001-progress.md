# 001 — journal d'avancement

Tenu par l'implementeur apres **chaque commit**. C'est ce fichier, pas la conversation, qui permet de reprendre apres une interruption.

## Etat
- Statut : ouverte (contrat soumis a l'humain, tranche non activee)
- Branche : slice/001-compte-mise-en-ligne
- Dernier commit : voir `git log` (commit du contrat)
- Prochaine etape : reponses de l'humain a Q-1, Q-2, Q-3 et validation du contrat ; puis activation (`.gates/current-slice`), commit `chore(slice-001): ouvrir la tranche`, et `test-writer`.

## Couches
- [ ] Migration
- [ ] Acces donnees
- [ ] Logique metier
- [ ] API
- [ ] UI
- [ ] Suite complete verte + `pnpm run check`

## Blocages
- En attente de l'humain : validation du contrat et questions Q-1 a Q-3 (D-047).

## Decisions
- Activation differee : `.gates/current-slice` n'est ecrit qu'apres validation du contrat par l'humain, parce qu'une fois la tranche active son perimetre est gele (`gate-check.sh`) et ne pourrait plus suivre une correction du contrat. Ecart assume au rituel de `/slice`, qui active avant les tests (D-049).
- Vercel Authentication « All Deployments » : disponible sur l'offre Hobby d'apres https://vercel.com/docs/deployment-protection (mise a jour le 2026-09-15, lue le 2026-12-14) ; « Standard Protection » ne protege pas les domaines de production. L'arret prevu par la consigne pour ce cas n'a pas lieu d'etre.
