// D-070 (relecture 001, A-1, traitee par D-067) : le journal de Better-Auth n'ecrit jamais
// l'erreur brute.
// Test unitaire de la fonction branchee sur `logger.log` : la sortie du serveur de test n'est
// pas capturable depuis la suite (le globalSetup de l'usine n'en garde que la fin, pour son
// propre message d'echec au demarrage).
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatAuthLog, writeAuthLog } from "../../apps/web/src/lib/auth-log";

const EMAIL = "personne.secrete@example.org";

/** Erreur semblable a une violation d'unicite renvoyee par `pg`. */
function uniqueViolation(): Error {
  const error = new Error(`duplicate key value violates unique constraint "users_email_key"`) as Error & Record<string, unknown>;
  error.name = "DatabaseError";
  error.code = "23505";
  error.detail = `Key (email)=(${EMAIL}) already exists.`;
  error.parameters = [EMAIL, "sel:hache"];
  return error;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("D-070 — journal de Better-Auth sans donnee personnelle", () => {
  it("D-070 — une violation d'unicite : niveau, message, nom et code SQLSTATE seulement", () => {
    const line = formatAuthLog("error", "Failed to create user", [uniqueViolation()]);
    expect(line).toBe("[better-auth] error : Failed to create user (DatabaseError 23505)");
    expect(line).not.toContain(EMAIL);
  });

  it("D-070 — une adresse e-mail dans le message est masquee", () => {
    const line = formatAuthLog("info", `Sign-up attempt for existing email: ${EMAIL}`, []);
    expect(line).not.toContain(EMAIL);
    expect(line).toContain("<e-mail masque>");
  });

  it("D-070 — arguments qui ne sont pas des erreurs (objets, chaines) : jamais recopies", () => {
    const line = formatAuthLog("warn", "Blocked", [{ email: EMAIL }, EMAIL, 42]);
    expect(line).toBe("[better-auth] warn : Blocked");
  });

  it("D-070 — writeAuthLog n'ecrit qu'une ligne formatee, sur la sortie de son niveau", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    writeAuthLog("error", "Failed to create user", uniqueViolation());
    writeAuthLog("warn", `Invalid origin for ${EMAIL}`);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0]).toEqual(["[better-auth] error : Failed to create user (DatabaseError 23505)"]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify([...error.mock.calls, ...warn.mock.calls])).not.toContain(EMAIL);
  });
});
