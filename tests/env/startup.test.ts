// AC13 (D-071 ; relecture 001, A-4, traitee par D-067) : preuve directe que Next refuse de
// charger sa configuration avec un environnement invalide. `next typegen` charge `next.config.ts`
// comme `next build` et `next start` (meme appel a `loadServerEnv`), sans construire.
//
// Environnement du processus enfant : uniquement les variables du systeme utiles a node et
// pnpm, plus quatre valeurs inventees ; jamais l'environnement de test (secrets).
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { ROOT } from "../_factory/env";

const SYSTEM_VARIABLES = /^(PATH|Path|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|TEMP|TMP|TMPDIR|SYSTEMROOT|SystemRoot|SYSTEMDRIVE|SystemDrive|WINDIR|windir|COMSPEC|ComSpec|PATHEXT|PROGRAMFILES|ProgramFiles|PROGRAMDATA|ProgramData|ProgramW6432|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE|OS|PNPM_HOME|COREPACK_HOME|LANG)$/;

/** Secret trop court, fait d'un caractere repete : visiblement faux, et facile a chercher. */
const SHORT_SECRET = "q".repeat(20);

const INVENTED = {
  DATABASE_URL: "postgresql://zzzz@localhost:5432/zzzz_test",
  BETTER_AUTH_URL: "http://localhost:3999",
  DEPLOY_TARGET: "test-proxy",
};

function typegen(secret: string): { status: number | null; output: string } {
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined && SYSTEM_VARIABLES.test(name)) env[name] = value;
  }
  Object.assign(env, INVENTED, { BETTER_AUTH_SECRET: secret, NEXT_TELEMETRY_DISABLED: "1" });
  const result = spawnSync("pnpm --dir apps/web exec next typegen", {
    cwd: ROOT,
    env,
    shell: true,
    encoding: "utf8",
    timeout: 120_000,
  });
  return { status: result.status, output: `${result.stdout ?? ""}\n${result.stderr ?? ""}` };
}

describe("AC13 — Next refuse de demarrer avec un environnement invalide", () => {
  it("AC13 — BETTER_AUTH_SECRET de 20 caracteres : sortie non nulle, variable nommee, valeur jamais ecrite", () => {
    const { status, output } = typegen(SHORT_SECRET);
    expect(status, `code de sortie ; sortie complete :\n${output}`).not.toBe(0);
    expect(status, `processus interrompu ; sortie complete :\n${output}`).not.toBeNull();
    expect(output).toContain("BETTER_AUTH_SECRET");
    expect(output.includes(SHORT_SECRET), "la valeur du secret apparait dans la sortie").toBe(false);
  }, 150_000);

  it("AC13 — temoin : memes valeurs avec un secret de 32 caracteres, la configuration se charge", () => {
    const { status, output } = typegen("q".repeat(32));
    expect(status, `sortie complete :\n${output}`).toBe(0);
  }, 150_000);
});
