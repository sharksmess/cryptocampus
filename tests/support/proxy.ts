// Mandataire de test (ADR-0005, AC6) : Node `http`, aucune dependance.
//
// Il reproduit ce que fait Vercel devant l'application : l'en-tete `x-forwarded-for`
// envoye par le client est ECRASE par l'adresse de la connexion entrante. Sans lui, en
// local et en CI, personne n'ecraserait l'en-tete et un `X-Forwarded-For` different a
// chaque essai contournerait le limiteur.
//
// Concessions de test, toutes documentees dans le rapport de la tranche :
//  - `Host` est reecrit vers celui du serveur de test (l'application ne voit qu'un hote) ;
//  - `Origin` et `Referer` qui portent l'origine du mandataire sont reecrits vers l'origine
//    du serveur (le controle d'origine de Better-Auth compare a `BETTER_AUTH_URL`) ;
//  - `Location` des redirections est reecrit dans l'autre sens, pour que le navigateur
//    reste derriere le mandataire (sinon il irait au serveur direct, sans IP, donc refuse).
import http from "node:http";
import type { AddressInfo } from "node:net";

export interface ProxyHandle {
  /** Origine du mandataire, p. ex. `http://127.0.0.1:3101`. */
  readonly url: string;
  close(): Promise<void>;
}

export interface ProxyOptions {
  /** Origine du serveur de test, p. ex. celle de TEST_APP_BASE_URL. */
  readonly targetBaseUrl: string;
  /** 0 = port libre choisi par le systeme. */
  readonly port: number;
  readonly host?: string;
}

// En-tetes que le mandataire ne relaie jamais : ceux que le client pourrait forger
// pour se faire passer pour une IP, et les en-tetes propres a une connexion.
const DROPPED_REQUEST_HEADERS = new Set([
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-forwarded-port",
  "x-real-ip",
  "forwarded",
  "true-client-ip",
  "cf-connecting-ip",
  "connection",
  "keep-alive",
  "proxy-connection",
  "upgrade",
]);

function rewritePrefix(value: string, from: string, to: string): string {
  return value === from || value.startsWith(`${from}/`) ? to + value.slice(from.length) : value;
}

export async function startProxy(options: ProxyOptions): Promise<ProxyHandle> {
  const target = new URL(options.targetBaseUrl);
  const host = options.host ?? "127.0.0.1";
  let proxyOrigin = "";

  const server = http.createServer((req, res) => {
    const headers: http.OutgoingHttpHeaders = {};
    for (const [name, value] of Object.entries(req.headers)) {
      if (value === undefined || DROPPED_REQUEST_HEADERS.has(name)) continue;
      if ((name === "origin" || name === "referer") && typeof value === "string") {
        headers[name] = rewritePrefix(value, proxyOrigin, target.origin);
      } else {
        headers[name] = value;
      }
    }
    headers.host = target.host;
    // Adresse de la connexion entrante, jamais une valeur fournie par le client.
    headers["x-forwarded-for"] = req.socket.remoteAddress ?? "";

    const upstream = http.request(
      {
        hostname: target.hostname,
        port: target.port === "" ? 80 : Number(target.port),
        method: req.method,
        path: req.url,
        headers,
        agent: false,
      },
      (up) => {
        const out: http.OutgoingHttpHeaders = { ...up.headers };
        const location = up.headers.location;
        if (typeof location === "string") out.location = rewritePrefix(location, target.origin, proxyOrigin);
        res.writeHead(up.statusCode ?? 502, out);
        up.pipe(res);
      },
    );
    upstream.on("error", (error) => {
      if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
      res.end(`mandataire de test : le serveur ${target.origin} est injoignable (${error.message})`);
    });
    res.on("close", () => upstream.destroy());
    req.pipe(upstream);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, host, () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address() as AddressInfo;
  proxyOrigin = `http://${host}:${address.port}`;

  return {
    url: proxyOrigin,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
