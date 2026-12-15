/** Libelles francais des champs nommes par `ErrorBody.error.fields`. */
export const FIELD_LABELS: Readonly<Record<string, string>> = {
  email: "adresse e-mail",
  password: "mot de passe",
  ageConfirmed: "confirmation d'avoir 18 ans ou plus",
};

export type FormError = { message: string; fields: readonly string[] };

/** Lit un corps `ErrorBody` ; message de repli si le corps n'est pas conforme. */
export async function readFormError(response: Response): Promise<FormError> {
  const fallback: FormError = { message: "Une erreur inattendue est survenue. Réessaie plus tard.", fields: [] };
  const body: unknown = await response.json().catch(() => null);
  if (typeof body !== "object" || body === null || !("error" in body)) return fallback;
  const error = (body as { error: unknown }).error;
  if (typeof error !== "object" || error === null) return fallback;
  const message = "message" in error && typeof error.message === "string" ? error.message : fallback.message;
  const fields = "fields" in error && Array.isArray(error.fields) ? error.fields.filter((f): f is string => typeof f === "string") : [];
  return { message, fields };
}
