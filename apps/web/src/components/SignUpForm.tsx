"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { FIELD_LABELS, type FormError, readFormError } from "./fields";

/** Inscription (US-01) : e-mail, mot de passe de 12 caracteres minimum, case « 18 ans ou plus ». */
export function SignUpForm() {
  const [error, setError] = useState<FormError | null>(null);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          email: String(data.get("email") ?? ""),
          password: String(data.get("password") ?? ""),
          ageConfirmed: data.get("ageConfirmed") === "on",
        }),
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

  const invalid = (field: string) => (error?.fields.includes(field) ? true : undefined);

  return (
    <form className="formulaire" onSubmit={onSubmit} noValidate>
      <div className="champ">
        <label htmlFor="inscription-email">E-mail</label>
        <input id="inscription-email" name="email" type="email" autoComplete="email" required aria-invalid={invalid("email")} />
      </div>
      <div className="champ">
        <label htmlFor="inscription-mot-de-passe">Mot de passe</label>
        <input
          id="inscription-mot-de-passe"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          maxLength={128}
          aria-describedby="inscription-mot-de-passe-aide"
          aria-invalid={invalid("password")}
        />
        <p id="inscription-mot-de-passe-aide" className="aide">
          12 caractères minimum.
        </p>
      </div>
      <div className="champ champ-case">
        <input id="inscription-age" name="ageConfirmed" type="checkbox" required aria-invalid={invalid("ageConfirmed")} />
        <label htmlFor="inscription-age">J&apos;ai 18 ans ou plus</label>
      </div>
      <div role="alert" className="alerte">
        {error ? (
          <>
            <p>{error.message}</p>
            {error.fields.length > 0 ? (
              <ul>
                {error.fields.map((field) => (
                  <li key={field}>{FIELD_LABELS[field] ?? field}</li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
      </div>
      <button type="submit" className="bouton" disabled={pending}>
        Créer mon compte
      </button>
    </form>
  );
}
