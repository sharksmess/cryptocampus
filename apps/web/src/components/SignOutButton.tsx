"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Deconnexion (CA-02.4) : la session est fermee cote serveur, puis retour a l'accueil. */
export function SignOutButton() {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const router = useRouter();

  async function signOut() {
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      router.push("/");
      router.refresh();
      setPending(false);
    } catch {
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <>
      <button type="button" className="bouton-lien" onClick={signOut} disabled={pending}>
        Se déconnecter
      </button>
      <span role="alert" className="alerte-discrete">
        {failed ? "La déconnexion n'a pas abouti. Réessaie." : ""}
      </span>
    </>
  );
}
