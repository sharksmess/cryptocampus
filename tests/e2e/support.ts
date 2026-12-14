// Aides des tests Playwright. Pas de dependance a Vitest ici.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { resetRateLimits } from "../support/db";
import { proxyBaseUrl } from "../support/env";
import type { Identity } from "../support/identity";

export const VIEWPORT = { width: 360, height: 740 } as const;
export const ADVERTISSEMENT_PAGES = ["/", "/inscription", "/connexion", "/parcours"] as const;
export const GENERIC_REJECTION_ON_SCREEN =
  "Inscription impossible avec ces informations. Si tu as déjà un compte, connecte-toi.";

/** Cree un compte par l'API, derriere le mandataire, sans cookie conserve. */
export async function createAccountViaApi(who: Identity): Promise<void> {
  await resetRateLimits();
  const base = proxyBaseUrl();
  const res = await fetch(`${base}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ email: who.email, password: who.password, ageConfirmed: true }),
  });
  const text = await res.text();
  if (res.status !== 200) throw new Error(`creation du compte de test : HTTP ${res.status}\ncorps brut complet : ${text}`);
}

/** Inscription a la souris et au clavier de Playwright (champs par leur libelle). */
export async function signUpViaUi(page: Page, who: Identity): Promise<void> {
  await page.goto("/inscription");
  await page.getByLabel(/e-?mail/i).fill(who.email);
  await page.getByLabel(/mot de passe/i).fill(who.password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /créer|inscri/i }).click();
  await page.waitForURL("**/parcours");
}

/** Ouvre une page ; `/parcours` exige un compte, cree par l'interface. */
export async function openPage(page: Page, path: string, who: Identity): Promise<void> {
  if (path === "/parcours") {
    await signUpViaUi(page, who);
  } else {
    await page.goto(path);
  }
  await page.waitForLoadState("networkidle");
}

/** Zero violation WCAG 2.1 AA ; l'echec liste regle, aide et selecteurs. */
export async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const lines = results.violations.map((v) => `${v.id} (${v.impact ?? "?"}) : ${v.help} -> ${v.nodes.map((n) => String(n.target)).join(" | ")}`);
  expect(lines, "violations axe WCAG 2.1 AA").toEqual([]);
}

export interface Focus {
  readonly tag: string;
  readonly type: string;
  readonly name: string;
}

export async function activeFocus(page: Page): Promise<Focus> {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return { tag: "body", type: "", name: "" };
    const labels = el instanceof HTMLInputElement && el.labels ? Array.from(el.labels).map((l) => l.textContent ?? "").join(" ") : "";
    const name = el.getAttribute("aria-label") ?? (labels !== "" ? labels : (el.textContent ?? ""));
    return { tag: el.tagName.toLowerCase(), type: el.getAttribute("type") ?? "", name: name.trim() };
  });
}

/** Avance au clavier (Tab) jusqu'a l'element voulu ; echoue en disant ou le focus s'est arrete. */
export async function tabTo(page: Page, description: string, match: (focus: Focus) => boolean): Promise<void> {
  for (let i = 0; i < 40; i++) {
    if (match(await activeFocus(page))) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`${description} : introuvable en 40 appuis sur Tab ; dernier focus : ${JSON.stringify(await activeFocus(page))}`);
}

export const isEmailField = (f: Focus) => f.tag === "input" && (f.type === "email" || /e-?mail/i.test(f.name));
export const isPasswordField = (f: Focus) => f.tag === "input" && f.type === "password";
export const isCheckbox = (f: Focus) => f.tag === "input" && f.type === "checkbox";
export const isActionNamed = (pattern: RegExp) => (f: Focus) => (f.tag === "button" || f.tag === "a") && pattern.test(f.name);

/** Remplit et envoie le formulaire d'inscription avec le seul clavier. */
export async function signUpByKeyboard(page: Page, who: Identity): Promise<void> {
  await tabTo(page, "champ e-mail", isEmailField);
  await page.keyboard.type(who.email);
  await tabTo(page, "champ mot de passe", isPasswordField);
  await page.keyboard.type(who.password);
  await tabTo(page, "case 18 ans", isCheckbox);
  await page.keyboard.press("Space");
  await expect(page.getByRole("checkbox")).toBeChecked();
  await tabTo(page, "bouton d'inscription", isActionNamed(/créer|inscri/i));
  await page.keyboard.press("Enter");
}

/** Remplit et envoie le formulaire de connexion avec le seul clavier. */
export async function signInByKeyboard(page: Page, who: Identity): Promise<void> {
  await tabTo(page, "champ e-mail", isEmailField);
  await page.keyboard.type(who.email);
  await tabTo(page, "champ mot de passe", isPasswordField);
  await page.keyboard.type(who.password);
  await tabTo(page, "bouton de connexion", isActionNamed(/connecter|connexion/i));
  await page.keyboard.press("Enter");
}
