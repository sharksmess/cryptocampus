// Adresses du serveur de test et du mandataire de test (ADR-0005).
// Aucune URL en dur : tout vient de TEST_APP_BASE_URL (charge par tests/_factory/env.ts)
// et, en option, de TEST_PROXY_PORT (port du mandataire ; defaut : port du serveur + 1).
import { loadTestEnv, requireEnv } from "../_factory/env";

/** URL du serveur applicatif de test (sans barre finale). Les appels directs n'ont PAS de X-Forwarded-For. */
export function appBaseUrl(): string {
  loadTestEnv();
  return requireEnv(["TEST_APP_BASE_URL"]).TEST_APP_BASE_URL.replace(/\/+$/, "");
}

export function proxyPort(): number {
  loadTestEnv();
  const raw = process.env.TEST_PROXY_PORT;
  if (raw !== undefined && raw !== "") {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 65535) {
      throw new Error("[tests] TEST_PROXY_PORT doit etre un entier entre 1 et 65535.");
    }
    return n;
  }
  return Number(new URL(appBaseUrl()).port || 80) + 1;
}

/** Adresse sur laquelle le mandataire ecoute : boucle locale IPv4 uniquement. */
export const PROXY_HOST = "127.0.0.1";

/** URL du mandataire de test : c'est elle que visent les tests HTTP et le navigateur. */
export function proxyBaseUrl(): string {
  return `http://${PROXY_HOST}:${proxyPort()}`;
}
