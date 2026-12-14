/**
 * Generateur UUIDv7 interne (RFC 9562, ADR-0006, ERD E-03).
 *
 * Disposition des 128 bits :
 *  - 48 bits : horodatage Unix en millisecondes (ordre temporel, index B-tree compact) ;
 *  - 4 bits : version (0111) ;
 *  - 12 + 62 bits : aleatoire cryptographique (`crypto.getRandomValues`) ;
 *  - 2 bits : variante RFC (10).
 *
 * Branche sur `advanced.database.generateId` de Better-Auth et sur `$defaultFn` des tables.
 */
const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));

function hex(bytes: Uint8Array, from: number, to: number): string {
  let out = "";
  for (let i = from; i < to; i++) out += HEX[bytes[i] ?? 0];
  return out;
}

export function uuidv7(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);

  // 48 bits d'horodatage, octet de poids fort en premier. 2^48 ms couvre jusqu'en 10889.
  let ms = Date.now();
  for (let i = 5; i >= 0; i--) {
    bytes[i] = ms % 256;
    ms = Math.floor(ms / 256);
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70; // version 7
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80; // variante 10xx

  return `${hex(bytes, 0, 4)}-${hex(bytes, 4, 6)}-${hex(bytes, 6, 8)}-${hex(bytes, 8, 10)}-${hex(bytes, 10, 16)}`;
}
