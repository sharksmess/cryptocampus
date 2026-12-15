// globalSetup Playwright : reutilise tel quel celui de l'usine (base recreee et migree, build,
// serveur sur TEST_APP_BASE_URL) puis place le mandataire de test devant. Le navigateur ne
// visite que le mandataire : directement, le serveur refuserait toute requete (aucune IP, AC6).
import factorySetup from "../_factory/global-setup";
import { appBaseUrl, proxyPort } from "../support/env";
import { startProxy } from "../support/proxy";

export default async function globalSetup(): Promise<() => Promise<void>> {
  const stopFactory = await factorySetup();
  const proxy = await startProxy({ targetBaseUrl: appBaseUrl(), port: proxyPort() });
  process.stdout.write(`[tests] mandataire X-Forwarded-For : ${proxy.url} -> ${appBaseUrl()}\n`);
  return async () => {
    await proxy.close();
    stopFactory();
  };
}
