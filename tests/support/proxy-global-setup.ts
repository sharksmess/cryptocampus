// globalSetup Vitest supplementaire : demarre le mandataire de test devant le serveur
// que `tests/_factory/global-setup.ts` lance. A declarer APRES celui de l'usine :
//   globalSetup: ["./tests/_factory/global-setup.ts", "./tests/support/proxy-global-setup.ts"]
// Le mandataire ne se connecte au serveur qu'a la premiere requete : l'ordre n'a pas
// d'importance technique, il est garde pour la lisibilite des journaux.
import { loadTestEnv } from "../_factory/env";
import { appBaseUrl, proxyPort } from "./env";
import { startProxy } from "./proxy";

export default async function setup(): Promise<() => Promise<void>> {
  loadTestEnv();
  if (!process.env.TEST_APP_BASE_URL) return async () => undefined; // suite sans serveur HTTP
  const handle = await startProxy({ targetBaseUrl: appBaseUrl(), port: proxyPort() });
  process.stdout.write(`[tests] mandataire X-Forwarded-For : ${handle.url} -> ${appBaseUrl()}\n`);
  return () => handle.close();
}
