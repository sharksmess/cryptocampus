import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import { loadServerEnv } from "./src/lib/env";

// AC13 : le build et `next start` refusent un environnement invalide (message sans valeur).
loadServerEnv(process.env);

// Racine du depot : l'application importe les contrats de `docs/02-architecture/api-contracts/`.
const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: { root: repositoryRoot },
  outputFileTracingRoot: repositoryRoot,
};

export default config;
