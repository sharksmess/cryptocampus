/**
 * Garde des pages protegees (CA-03.1, AC9) : sans session valide (absente, forgee, expiree ou
 * fermee), redirection 307 vers `/connexion`. La session est verifiee en base, pas seulement
 * la presence du cookie. La page refait le controle (defense en profondeur).
 */
import { NextResponse, type NextRequest } from "next/server";
import { PROTECTED_PAGE_REDIRECT } from "@contracts/auth";
import { sessionUserIdOf } from "@/lib/session";

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const userId = await sessionUserIdOf(request.headers);
  if (userId === null) return NextResponse.redirect(new URL(PROTECTED_PAGE_REDIRECT, request.url), 307);
  return NextResponse.next();
}

export const config = { matcher: ["/parcours", "/parcours/:path*"] };
