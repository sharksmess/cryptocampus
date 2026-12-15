/**
 * Connexion de l'application : role `cryptocampus_app` (DATABASE_URL), jamais le proprietaire.
 * Une instance par processus, creee a la premiere utilisation (aucune connexion au build).
 * Sur Vercel, DATABASE_URL est la chaine *pooled* de Neon : le pool local reste petit.
 */
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { loadServerEnv } from "../lib/env";
import { authSchema } from "./schema";

export type Database = NodePgDatabase<typeof authSchema>;

let database: Database | undefined;
let pool: pg.Pool | undefined;

export function getDb(): Database {
  if (!database) {
    const env = loadServerEnv();
    pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 5, idleTimeoutMillis: 10_000 });
    database = drizzle(pool, { schema: authSchema });
  }
  return database;
}

/** Ferme le pool du processus (tests qui appellent `getDb` directement) ; sans effet s'il n'existe pas. */
export async function closeDb(): Promise<void> {
  const current = pool;
  pool = undefined;
  database = undefined;
  await current?.end();
}
