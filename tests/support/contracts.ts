// Point d'entree unique des contrats : les tests importent les schemas de `docs/`
// tels quels (aucune copie). Si la resolution de `zod` depuis `docs/` change, c'est ici
// (et dans la configuration de l'application) qu'on l'ajuste, pas dans chaque test.
export * from "../../docs/02-architecture/api-contracts/auth";
export * from "../../docs/02-architecture/api-contracts/common";
