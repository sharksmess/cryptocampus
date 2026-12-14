// Generateur UUIDv7 interne (ADR-0006, ERD E-03). Module attendu :
//   apps/web/src/lib/uuidv7.ts  ->  export function uuidv7(): string
import { describe, expect, it } from "vitest";
import { uuidv7 } from "../../apps/web/src/lib/uuidv7";
import { UUID_V7, uuidV7TimestampMs } from "../support/uuid";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe("AC4 — generateur UUIDv7 (ADR-0006)", () => {
  it("AC4 — format RFC 9562 : 36 caracteres, version 7, variante 10xx", () => {
    for (let i = 0; i < 1000; i++) {
      const id = uuidv7();
      expect(id, `identifiant ${i}`).toMatch(UUID_V7);
    }
  });

  it("AC4 — unicite sur 50 000 identifiants", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 50_000; i++) seen.add(uuidv7());
    expect(seen.size).toBe(50_000);
  });

  it("AC4 — les 48 premiers bits sont l'horodatage courant en millisecondes", () => {
    const before = Date.now();
    const id = uuidv7();
    const after = Date.now();
    const embedded = uuidV7TimestampMs(id);
    expect(embedded).toBeGreaterThanOrEqual(before);
    expect(embedded).toBeLessThanOrEqual(after);
  });

  it("AC4 — ordre croissant au fil du temps (identifiants espaces d'au moins une milliseconde)", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 15; i++) {
      ids.push(uuidv7());
      await sleep(2);
    }
    const sorted = [...ids].sort();
    expect(ids).toEqual(sorted);
    for (let i = 1; i < ids.length; i++) {
      expect(uuidV7TimestampMs(ids[i] ?? "")).toBeGreaterThan(uuidV7TimestampMs(ids[i - 1] ?? ""));
    }
  });

  it("AC4 — la partie aleatoire varie : deux identifiants de la meme milliseconde different", () => {
    const tails = new Set<string>();
    for (let i = 0; i < 200; i++) tails.add(uuidv7().slice(14));
    expect(tails.size).toBe(200);
  });
});
