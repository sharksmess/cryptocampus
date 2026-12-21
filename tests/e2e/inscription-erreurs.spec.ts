// AC10 (relecture 001, A-4, traitee par D-067) : une erreur d'inscription INVALID_INPUT, avec ses champs,
// est annoncee aux lecteurs d'ecran (region role="alert") et les champs fautifs sont marques.
import { expect, test } from "@playwright/test";
import { closeAdminPool, count, resetRateLimits } from "../support/db";
import { proxyBaseUrl } from "../support/env";
import { newIdentity } from "../support/identity";
import { expectNoAxeViolations, VIEWPORT } from "./support";

test.use({ baseURL: proxyBaseUrl(), viewport: VIEWPORT, locale: "fr-FR" });
test.beforeEach(async () => {
  await resetRateLimits();
});
test.afterAll(async () => {
  await closeAdminPool();
});

test("AC10 — inscription refusee (mot de passe trop court, case non cochee) : message et champs dans role=alert, sans violation axe", async ({ page }) => {
  const who = newIdentity("ac10-inscription-invalide");
  await page.goto("/inscription");
  await page.getByLabel(/e-?mail/i).fill(who.email);
  await page.getByLabel(/mot de passe/i).fill("x".repeat(5));
  await page.getByRole("button", { name: /cr[ée]er|s'inscrire/i }).click();

  const alerte = page.locator("[role='alert']").filter({ hasText: /\S/ });
  await expect(alerte).toHaveCount(1);
  await expect(alerte).toContainText(/ne conviennent pas/i);
  await expect(alerte.getByRole("listitem")).toHaveText([/18 ans/i, /mot de passe/i], { useInnerText: true });
  await expect(page.getByLabel(/mot de passe/i)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("checkbox")).toHaveAttribute("aria-invalid", "true");
  await expect(page).toHaveURL(/\/inscription$/);
  expect(await count("SELECT count(*)::int AS n FROM users WHERE email = $1", [who.email])).toBe(0);
  await expectNoAxeViolations(page);
});
