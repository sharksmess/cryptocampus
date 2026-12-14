// AC10 — exigences transverses des pages, a 360 px de large, derriere le mandataire de test.
import { expect, test } from "@playwright/test";
import { closeAdminPool, resetRateLimits } from "../support/db";
import { proxyBaseUrl } from "../support/env";
import { newIdentity } from "../support/identity";
import { ADVERTISSEMENT_PAGES, expectNoAxeViolations, openPage, VIEWPORT } from "./support";

test.use({ baseURL: proxyBaseUrl(), viewport: VIEWPORT, locale: "fr-FR" });
test.beforeEach(async () => {
  await resetRateLimits();
});
test.afterAll(async () => {
  await closeAdminPool();
});

for (const path of ADVERTISSEMENT_PAGES) {
  test.describe(`AC10 — ${path}`, () => {
    test(`AC10 — ${path} : l'avertissement est visible a 360 px sans action`, async ({ page }) => {
      await openPage(page, path, newIdentity("ac10-avertissement"));
      const pedagogie = page.getByText(/conseil en investissement/i).first();
      const risque = page.getByText(/tout le capital/i).first();
      await expect(pedagogie).toBeVisible();
      await expect(risque).toBeVisible();
      // « Sans action » : pas replie dans un <details> ferme ni masque a l'accessibilite.
      for (const locator of [pedagogie, risque]) {
        const cache = await locator.evaluate((el) => el.closest("details:not([open]), [hidden], [aria-hidden='true']") !== null);
        expect(cache, "avertissement replie ou masque").toBe(false);
      }
    });

    test(`AC10 — ${path} : aucun defilement horizontal a 360 px`, async ({ page }) => {
      await openPage(page, path, newIdentity("ac10-defilement"));
      const dimensions = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
        largeur: window.innerWidth,
      }));
      expect(dimensions.largeur).toBe(VIEWPORT.width);
      expect(dimensions.scroll, JSON.stringify(dimensions)).toBeLessThanOrEqual(dimensions.client);
    });

    test(`AC10 — ${path} : zero violation axe WCAG 2.1 AA`, async ({ page }) => {
      await openPage(page, path, newIdentity("ac10-axe"));
      await expectNoAxeViolations(page);
    });

    test(`AC10 — ${path} : textes en francais accentue (lang fr, aucun mot courant sans accent)`, async ({ page }) => {
      await openPage(page, path, newIdentity("ac10-francais"));
      await expect(page.locator("html")).toHaveAttribute("lang", /^fr/i);
      const texte = await page.locator("body").innerText();
      expect(texte).toMatch(/[éèêàçùô]/);
      const sansAccent = texte.match(/\b(deja|apres|tres|etre|probleme|reussi|echec|creer|donnees|securite|verifi\w*|numero|ecran)\b/gi);
      expect(sansAccent, "mots francais sans accent").toBeNull();
    });
  });
}

test.describe("AC10 — messages d'erreur annonces aux lecteurs d'ecran", () => {
  test("AC10 — connexion refusee : le message apparait dans une region role=alert, sans violation axe", async ({ page }) => {
    const who = newIdentity("ac10-refus");
    await page.goto("/connexion");
    await page.getByLabel(/e-?mail/i).fill(who.email);
    await page.getByLabel(/mot de passe/i).fill(who.password);
    await page.getByRole("button", { name: /connecter|connexion/i }).click();
    const alerte = page.locator("[role='alert']").filter({ hasText: /\S/ });
    await expect(alerte.first()).toBeVisible();
    await expect(alerte.first()).not.toContainText(/existe/i); // jamais « ce compte n'existe pas » (CA-02.2)
    await expectNoAxeViolations(page);
  });
});
