// Le mandataire de test porte AC6 : si lui ne se comporte pas comme Vercel, le test du
// limiteur ne prouve rien. On le verifie contre un faux serveur amont, sans l'application.
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startProxy, type ProxyHandle } from "./proxy";

interface Seen {
  readonly headers: http.IncomingHttpHeaders;
  readonly url: string;
  readonly body: string;
}

let upstream: http.Server;
let upstreamOrigin = "";
let proxy: ProxyHandle;
let lastSeen: Seen | undefined;

beforeAll(async () => {
  upstream = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      lastSeen = { headers: req.headers, url: req.url ?? "", body: Buffer.concat(chunks).toString("utf8") };
      if (req.url === "/redirige") {
        res.writeHead(307, { location: `${upstreamOrigin}/connexion` });
        res.end();
        return;
      }
      res.writeHead(200, {
        "content-type": "application/json",
        "set-cookie": ["a=1; Path=/; HttpOnly", "b=2; Path=/; Secure"],
      });
      res.end(JSON.stringify({ ok: true }));
    });
  });
  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  upstreamOrigin = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`;
  proxy = await startProxy({ targetBaseUrl: upstreamOrigin, port: 0 });
});

afterAll(async () => {
  await proxy.close();
  await new Promise<void>((resolve) => {
    upstream.close(() => resolve());
    upstream.closeAllConnections();
  });
});

describe("AC6 — mandataire de test (comportement de Vercel)", () => {
  it("AC6 — ecrase x-forwarded-for avec l'adresse de la connexion, jamais la valeur du client", async () => {
    await fetch(`${proxy.url}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.7, 198.51.100.9", "x-real-ip": "203.0.113.7", forwarded: "for=203.0.113.7" },
      body: "{}",
    });
    expect(lastSeen?.headers["x-forwarded-for"]).toBe("127.0.0.1");
    expect(lastSeen?.headers["x-real-ip"]).toBeUndefined();
    expect(lastSeen?.headers.forwarded).toBeUndefined();
  });

  it("AC6 — pose x-forwarded-for meme quand le client n'en envoie aucun", async () => {
    await fetch(`${proxy.url}/x`);
    expect(lastSeen?.headers["x-forwarded-for"]).toBe("127.0.0.1");
  });

  it("AC6 — relaie methode, chemin, corps ; Host devient celui de l'amont", async () => {
    await fetch(`${proxy.url}/chemin?q=1`, { method: "POST", body: '{"a":1}', headers: { "content-type": "application/json" } });
    expect(lastSeen?.url).toBe("/chemin?q=1");
    expect(lastSeen?.body).toBe('{"a":1}');
    expect(lastSeen?.headers.host).toBe(new URL(upstreamOrigin).host);
  });

  it("AC6 — reecrit Origin et Referer de l'origine du mandataire vers celle de l'amont", async () => {
    await fetch(`${proxy.url}/x`, { headers: { origin: proxy.url, referer: `${proxy.url}/inscription` } });
    expect(lastSeen?.headers.origin).toBe(upstreamOrigin);
    expect(lastSeen?.headers.referer).toBe(`${upstreamOrigin}/inscription`);
  });

  it("AC6 — conserve tous les Set-Cookie et reecrit Location vers le mandataire", async () => {
    const ok = await fetch(`${proxy.url}/x`);
    expect(ok.headers.getSetCookie()).toEqual(["a=1; Path=/; HttpOnly", "b=2; Path=/; Secure"]);
    const redirect = await fetch(`${proxy.url}/redirige`, { redirect: "manual" });
    expect(redirect.status).toBe(307);
    expect(redirect.headers.get("location")).toBe(`${proxy.url}/connexion`);
  });
});
