import type { Metadata } from "next";
import Link from "next/link";
import { SignInForm } from "@/components/SignInForm";

export const metadata: Metadata = { title: "Connexion" };

export default function Connexion() {
  return (
    <>
      <h1>Connexion</h1>
      <SignInForm />
      <p>
        Pas encore de compte ? <Link href="/inscription">Inscris-toi</Link>.
      </p>
    </>
  );
}
