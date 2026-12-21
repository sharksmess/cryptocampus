// Relecture 001, N-2 (D-070) : le journal de Better-Auth passe bien par `writeAuthLog`. Le test
// de la fonction (`auth-log.test.ts`) ne suffit pas : sans `log: writeAuthLog` dans la
// configuration, Better-Auth ecrirait l'erreur brute (e-mail compris) avec `console.error`.
// Ici, le journal de l'instance reelle (`getAuth()`) recoit l'erreur d'une inscription en double.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb } from "../../apps/web/src/db/client";
import { getAuth } from "../../apps/web/src/lib/auth";
import { writeAuthLog } from "../../apps/web/src/lib/auth-log";
import { restoreServerEnv, useServerEnv } from "../support/server-env";

const EMAIL = "personne.cachee@example.org";

/** Erreur semblable a une violation d'unicite renvoyee par `pg`. */
function uniqueViolation(): Error {
  const error = new Error(`duplicate key value violates unique constraint "users_email_key"`) as Error & Record<string, unknown>;
  error.name = "DatabaseError";
  error.code = "23505";
  error.detail = `Key (email)=(${EMAIL}) already exists.`;
  error.parameters = [EMAIL, "sel:hache"];
  return error;
}

/** Toutes les ecritures de la console pendant `action`, arguments compris. */
function consoleCalls(action: () => void): unknown[][] {
  const spies = (["error", "warn", "info", "log", "debug"] as const).map((level) =>
    vi.spyOn(console, level).mockImplementation(() => undefined),
  );
  action();
  return spies.flatMap((spy) => spy.mock.calls);
}

beforeAll(useServerEnv);

afterAll(async () => {
  await closeDb();
  restoreServerEnv();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("D-070 — journal de Better-Auth branche sur writeAuthLog", () => {
  it("D-070 — la configuration de l'instance porte writeAuthLog au niveau warn", () => {
    const { logger } = getAuth().options;
    expect(logger?.log).toBe(writeAuthLog);
    expect(logger?.level).toBe("warn");
  });

  it("D-070 — une erreur de creation journalisee par l'instance : une ligne, ni e-mail ni detail", async () => {
    const context = await getAuth().$context;
    const calls = consoleCalls(() => context.logger.error("Failed to create user", uniqueViolation()));
    expect(calls).toEqual([["[better-auth] error : Failed to create user (DatabaseError 23505)"]]);
  });

  it("D-070 — un message de niveau info (e-mail d'une inscription en double) n'est pas ecrit", async () => {
    const context = await getAuth().$context;
    const calls = consoleCalls(() => context.logger.info(`Sign-up attempt for existing email: ${EMAIL}`));
    expect(calls).toEqual([]);
  });
});
