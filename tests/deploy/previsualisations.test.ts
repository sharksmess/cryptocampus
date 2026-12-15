// Audit 001, M-1 (D-064) : previsualisations Vercel desactivees. Seule `main` declenche un
// deploiement ; aucune branche poussee avant fusion n'est construite ni executee chez Vercel.
// Semantique (documentation Vercel « Git Configuration », `git.deploymentEnabled`) : motifs
// minimatch ; une branche qui correspond a plusieurs regles est deployee si l'une vaut `true`.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT } from "../_factory/env";

interface VercelConfig {
  readonly git?: { readonly deploymentEnabled?: unknown };
}

const config = JSON.parse(readFileSync(path.join(ROOT, "apps/web/vercel.json"), "utf8")) as VercelConfig;

describe("D-064 — previsualisations Vercel desactivees", () => {
  it("D-064 — git.deploymentEnabled : toute branche refusee (`**`), `main` seule autorisee", () => {
    expect(config.git?.deploymentEnabled).toEqual({ "**": false, main: true });
  });

  it("D-064 — la procedure ne fait plus saisir de variable pour l'environnement Preview", () => {
    const runbook = readFileSync(path.join(ROOT, "docs/04-runbooks/mise-en-ligne.md"), "utf8");
    expect(runbook).not.toMatch(/Production\*\*\s+et\s+\*\*Preview/);
    expect(runbook).toMatch(/Production\*\* seulement/);
  });
});
