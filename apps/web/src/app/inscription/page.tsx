import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "@/components/SignUpForm";

export const metadata: Metadata = { title: "Créer un compte" };

export default function Inscription() {
  return (
    <>
      <h1>Créer un compte</h1>
      <p>Il te faut une adresse e-mail, un mot de passe et avoir 18 ans ou plus.</p>
      <SignUpForm />
      <p>
        Tu as déjà un compte ? <Link href="/connexion">Connecte-toi</Link>.
      </p>
    </>
  );
}
