// Migrations : `pnpm db:generate` (aucune base) puis `pnpm db:migrate` (DATABASE_URL_MIGRATE,
// role proprietaire : en test l'administrateur de la base de test, en production la chaine
// d'administration saisie par l'humain dans scripts/db-migrate-prod.ps1). Jamais le role applicatif.
import { defineConfig } from "drizzle-kit";
import { z } from "zod";

const MigrateUrl = z.string().refine((v) => /^postgres(ql)?:\/\//.test(v));

const raw = process.env.DATABASE_URL_MIGRATE;
const parsed = raw === undefined ? undefined : MigrateUrl.safeParse(raw);
if (parsed && !parsed.success) {
  throw new Error("DATABASE_URL_MIGRATE invalide : URL PostgreSQL attendue (valeur non affichee).");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  strict: true,
  ...(parsed?.success ? { dbCredentials: { url: parsed.data } } : {}),
});
