// Connexion d'administration a la base de TEST (jamais celle de dev), via `testDbUrl()`.
// Sert a lire l'etat reel, a poser des lignes de test et a remettre `rate_limits` a zero.
// Chaque fichier de test appelle `closeAdminPool()` dans `afterAll`.
import pg from "pg";
import { loadTestEnv, testDbUrl } from "../_factory/env";

let pool: pg.Pool | undefined;

export function adminPool(): pg.Pool {
  if (!pool) {
    loadTestEnv();
    pool = new pg.Pool({ connectionString: testDbUrl(), max: 4 });
  }
  return pool;
}

export async function closeAdminPool(): Promise<void> {
  const p = pool;
  pool = undefined;
  await p?.end();
}

export async function rows<T extends pg.QueryResultRow>(sql: string, params: readonly unknown[] = []): Promise<T[]> {
  const result = await adminPool().query<T>(sql, [...params]);
  return result.rows;
}

/** Exactement une ligne attendue ; sinon l'erreur dit combien et pour quelle requete. */
export async function one<T extends pg.QueryResultRow>(sql: string, params: readonly unknown[] = []): Promise<T> {
  const found = await rows<T>(sql, params);
  const [first] = found;
  if (found.length !== 1 || first === undefined) {
    throw new Error(`une ligne attendue, ${found.length} trouvee(s) pour : ${sql} (parametres : ${JSON.stringify(params)})`);
  }
  return first;
}

export async function count(sql: string, params: readonly unknown[] = []): Promise<number> {
  const row = await one<{ n: number }>(sql, params);
  return row.n;
}

/**
 * Remet le limiteur a zero. Toute la suite partage l'IP du mandataire : sans cela, la 4e
 * inscription de la suite serait refusee. Le limiteur reste actif, on vide seulement son etat.
 */
export async function resetRateLimits(): Promise<void> {
  await adminPool().query("DELETE FROM rate_limits");
}

export async function userIdOf(email: string): Promise<string> {
  const row = await one<{ id: string }>("SELECT id FROM users WHERE email = $1", [email]);
  return row.id;
}

/** Execute `fn` dans une transaction toujours annulee : les essais de contraintes ne laissent rien. */
export async function inRolledBackTransaction(fn: (client: pg.PoolClient) => Promise<void>): Promise<void> {
  const client = await adminPool().connect();
  try {
    await client.query("BEGIN");
    await fn(client);
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
}
