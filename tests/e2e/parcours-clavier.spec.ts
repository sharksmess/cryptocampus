// AC1 (navigateur : l'utilisateur arrive sur /parcours), AC3 (message a l'ecran), AC10 (clavier seul).
// Dans ce fichier, aucun clic ni remplissage a la souris : Tab, Espace, Entree et la frappe.
import { expect, test } from "@playwright/test";
import { closeAdminPool, resetRateLimits } from "../support/db";
import { proxyBaseUrl } from "../support/env";
import { newIdentity } from "../support/identity";
import {
  createAccountViaApi, expectNoAxeViolations, GENERIC_REJECTION_ON_SCREEN, isActionNamed, signInByKeyboard,
  signUpByKeyboard, tabTo, VIEWPORT,
} from "./support";

test.use({ baseURL: proxyBaseUrl(), viewport: VIEWPORT, locale: "fr-FR" });
test.beforeEach(async () => {
  await resetRateLimits();
});
test.afterAll(async () => {
  await closeAdminPool();
});

test("AC1 / AC10 — inscription, parcours, deconnexion, connexion : tout au clavier seul", async ({ page }) => {
  const who = newIdentity("ac10-clavier");

  await page.goto("/inscription");
  await signUpByKeyboard(page, who);
  await page.waitForURL("**/parcours"); // AC1 : l'utilisateur arrive sur /parcours
  await expect(page.getByText(/conseil en investissement/i).first()).toBeVisible();

  await tabTo(page, "bouton de deconnexion", isActionNamed(/d[ée]connect/i));
  await page.keyboard.press("Enter");
  await expect(page).not.toHaveURL(/\/parcours/);

  // La deconnexion a ferme l'acces : la page protegee renvoie vers /connexion.
  await page.goto("/parcours");
  await page.waitForURL("**/connexion");

  await signInByKeyboard(page, who);
  await page.waitForURL("**/parcours");
});

test("AC10 — la page de connexion est atteignable au clavier depuis l'accueil", async ({ page }) => {
  await page.goto("/");
  await tabTo(page, "lien vers la connexion", isActionNamed(/connecter|connexion/i));
  await page.keyboard.press("Enter");
  await page.waitForURL("**/connexion");
});

test("AC3 / AC10 — e-mail deja inscrit : message generique accentue, annonce par role=alert, sans violation axe", async ({ page }) => {
  const who = newIdentity("ac3-ecran");
  await createAccountViaApi(who);
  await resetRateLimits();

  await page.goto("/inscription");
  await signUpByKeyboard(page, who);

  const alerte = page.locator("[role='alert']").filter({ hasText: /Inscription impossible/ });
  await expect(alerte.first()).toBeVisible();
  await expect(alerte.first()).toContainText(GENERIC_REJECTION_ON_SCREEN);
  await expect(page).toHaveURL(/\/inscription/);
  await expectNoAxeViolations(page);
});
