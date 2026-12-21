// Environnement des tests en CI (tranche 001). Sur le poste, `.env.test.local` (rempli par
// l'humain) fait foi et ce module ne fait rien. En CI, ce fichier n'existe pas : les valeurs
// non secretes sont ci-dessous (inventees ou publiques), et le mot de passe du role applicatif
// est celui de la base jetable du workflow (`PGPASSWORD`), jamais ecrit dans le depot.
// Une variable deja posee par le workflow n'est jamais ecrasee.
import { existsSync } from "node:fs";
import path from "node:path";
import { ROOT } from "../_factory/env";

const CI_TEST_ENV: Readonly<Record<string, string>> = {
  TEST_DATABASE_NAME: "cryptocampus_test",
  TEST_APP_SCHEMAS: "public",
  TEST_RLS_EXEMPT_TABLES: "public.users,public.sessions,public.accounts,public.verifications,public.rate_limits",
  TEST_APP_ROLES: "cryptocampus_app",
  TEST_APP_BASE_URL: "http://localhost:3100",
  // Role applicatif, sans mot de passe dans l'URL : pg le lit dans PGPASSWORD (AC12).
  TEST_SERVER_ENV_DATABASE_URL: "postgresql://cryptocampus_app@localhost:5432/cryptocampus_test",
  TEST_SERVER_ENV_BETTER_AUTH_SECRET: "c".repeat(40),
  TEST_SERVER_ENV_BETTER_AUTH_URL: "http://localhost:3100",
  TEST_SERVER_ENV_DEPLOY_TARGET: "test-proxy",
};

export function loadCiTestEnv(): void {
  if (process.env.CI !== "true") return;
  if (existsSync(path.join(ROOT, ".env.test.local"))) return;
  for (const [name, value] of Object.entries(CI_TEST_ENV)) {
    if (process.env[name] === undefined) process.env[name] = value;
  }
  const password = process.env.PGPASSWORD;
  if (password !== undefined && password !== "" && process.env.TEST_ROLE_PASSWORDS === undefined) {
    process.env.TEST_ROLE_PASSWORDS = `cryptocampus_app:${password}`;
  }
}
