/** UUID version 7, variante RFC 9562 (10xx). */
export const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Les 48 premiers bits d'un UUIDv7 : millisecondes depuis l'epoque. */
export function uuidV7TimestampMs(id: string): number {
  return Number.parseInt(id.replaceAll("-", "").slice(0, 12), 16);
}
