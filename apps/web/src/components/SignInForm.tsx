"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { type FormError, readFormError } from "./fields";

/** Connexion (US-02) : un refus ne dit jamais si le compte existe (CA-02.2). */
export function SignInForm() {
  const [error, setError] = useState<FormError | null>(null);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: String(data.get("email") ?? ""), password: String(data.get("password") ?? "") }),
      });
      if (response.ok) {
        router.push("/parcours");
        router.refresh();
        return;
      }
      setError(await readFormError(response));
    } catch {
      setError({ message: "Connexion au serveur impossible. Vérifie ta connexion puis réessaie.", fields: [] });
    }
    setPending(false);
  }

  return (
    <form className="formulaire" onSubmit={onSubmit} noValidate>
      <div className="champ">
        <label htmlFor="connexion-email">E-mail</label>
        <input id="connexion-email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="champ">
        <label htmlFor="connexion-mot-de-passe">Mot de passe</label>
        <input id="connexion-mot-de-passe" name="password" type="password" autoComplete="current-password" required maxLength={128} />
      </div>
      <div role="alert" className="alerte">
        {error ? <p>{error.message}</p> : null}
      </div>
      <button type="submit" className="bouton" disabled={pending}>
        Se connecter
      </button>
    </form>
  );
}
