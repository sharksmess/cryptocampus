// AC14 — mise en ligne preparee. Ces controles portent sur des invariants durables des fichiers
// (region, absence de secret), pas sur un etat de tranche. Le build de CI avec `ci/build.env`
// et gitleaks relevent de la CI et de la fiche de preuves, pas de cette suite.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT } from "../_factory/env";

const read = (relative: string) => readFileSync(path.join(ROOT, relative), "utf8");

describe("AC14 — mise en ligne preparee", () => {
  it("AC14 — apps/web/vercel.json regle regions: [\"fra1\"]", () => {
    const config = JSON.parse(read("apps/web/vercel.json")) as { regions?: unknown };
    expect(config.regions).toEqual(["fra1"]);
  });

  it("AC14 — scripts/db-migrate-prod.ps1 existe et demande la chaine par Read-Host -AsSecureString (D-052)", () => {
    const file = "scripts/db-migrate-prod.ps1";
    expect(existsSync(path.join(ROOT, file)), `${file} absent`).toBe(true);
    expect(read(file)).toMatch(/Read-Host\b[^\r\n]*-AsSecureString/i);
  });

  it("AC14 — le script de migration ne contient aucune chaine de connexion avec identifiants", () => {
    const script = read("scripts/db-migrate-prod.ps1");
    expect(script).not.toMatch(/postgres(?:ql)?:\/\/[^\s:@'"]+:[^\s@'"$]+@/i);
    expect(script).not.toMatch(/postgres(?:ql)?:\/\/[^\s'"$]*@[^\s'"]*neon\.tech/i);
  });

  it("AC14 — le script n'ecrit jamais la chaine sur le disque et la retire de la memoire", () => {
    const script = read("scripts/db-migrate-prod.ps1");
    expect(script).not.toMatch(/\b(Set-Content|Add-Content|Out-File|Tee-Object|Export-Clixml)\b/i);
    expect(script).toMatch(/ZeroFreeBSTR|ZeroFreeGlobalAllocUnicode|\.Dispose\(\)|Remove-Variable/i);
  });

  it("AC14 — la procedure de mise en ligne est versionnee et sans chaine de connexion", () => {
    const file = "docs/04-runbooks/mise-en-ligne.md";
    expect(existsSync(path.join(ROOT, file)), `${file} absent`).toBe(true);
    const text = read(file);
    expect(text.length).toBeGreaterThan(200);
    expect(text).not.toMatch(/postgres(?:ql)?:\/\/[^\s:@'"<>]+:[^\s@'"<>$]+@/i);
  });
});
