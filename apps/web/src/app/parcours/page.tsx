import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { PROTECTED_PAGE_REDIRECT } from "@contracts/auth";
import { sessionUserIdOf } from "@/lib/session";

export const metadata: Metadata = { title: "Mon parcours" };
export const dynamic = "force-dynamic";

export default async function Parcours() {
  // Defense en profondeur : `proxy.ts` a deja verifie la session (AC9).
  if ((await sessionUserIdOf(await headers())) === null) redirect(PROTECTED_PAGE_REDIRECT);
  return (
    <>
      <h1>Mon parcours</h1>
      <p>Les leçons arrivent bientôt. Ton parcours s&apos;affichera ici.</p>
    </>
  );
}
