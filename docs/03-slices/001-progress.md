# 001 — journal d'avancement

Tenu par l'implementeur apres **chaque commit**. C'est ce fichier, pas la conversation, qui permet de reprendre apres une interruption.

## Etat
- Statut : ouverte (contrat valide D-050, tranche activee)
- Branche : slice/001-compte-mise-en-ligne
- Dernier commit : `chore(slice-001): ouvrir la tranche`
- Prochaine etape : tests ecrits par `test-writer` depuis AC1 a AC14, puis variables de test a fournir par l'humain (noms seulement), puis `/saas-factory:implement`.

## Couches
- [ ] Migration
- [ ] Acces donnees
- [ ] Logique metier
- [ ] API
- [ ] UI
- [ ] Suite complete verte + `pnpm run check`

## Blocages

## Decisions
- Activation differee : `.gates/current-slice` n'est ecrit qu'apres validation du contrat par l'humain, parce qu'une fois la tranche active son perimetre est gele (`gate-check.sh`) et ne pourrait plus suivre une correction du contrat. Ecart assume au rituel de `/slice`, qui active avant les tests (D-049).
- Vercel Authentication « All Deployments » : disponible sur l'offre Hobby d'apres https://vercel.com/docs/deployment-protection (mise a jour le 2026-09-15, lue le 2026-12-14) ; « Standard Protection » ne protege pas les domaines de production. L'arret prevu par la consigne pour ce cas n'a pas lieu d'etre.
