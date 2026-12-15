// Environnement du serveur pose dans le processus de test, pour les tests qui appellent
// directement un module serveur (`getDb`, `getAuth`) au lieu de passer par HTTP.
// Memes valeurs que le serveur de test : variables `TEST_SERVER_ENV_*` (base de TEST, role
// applicatif), lues par le processus, jamais affichees. Seules ces variables sont posees, et
// `restoreServerEnv` remet l'environnement du processus dans son etat d'origine.
import { buildServerEnv, loadTestEnv } from "../_factory/env";

const PREFIX = "TEST_SERVER_ENV_";

let saved: Map<string, string | undefined> | undefined;

export function useServerEnv(): void {
  if (saved) return;
  loadTestEnv();
  const serverEnv = buildServerEnv();
  saved = new Map();
  for (const key of Object.keys(process.env)) {
    if (!key.startsWith(PREFIX)) continue;
    const name = key.slice(PREFIX.length);
    saved.set(name, process.env[name]);
    const value = serverEnv[name];
    if (value !== undefined) process.env[name] = value;
  }
}

export function restoreServerEnv(): void {
  if (!saved) return;
  for (const [name, value] of saved) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  saved = undefined;
}
