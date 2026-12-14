// Tests navigateur (AC1, AC3, AC10). Le globalSetup recree la base, construit et demarre le
// serveur (usine), puis place le mandataire de test devant : aucun `webServer`.
import { defineConfig, devices } from "@playwright/test";
import { loadCiTestEnv } from "./tests/support/ci-env";

loadCiTestEnv();

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  fullyParallel: false,
  forbidOnly: process.env.CI === "true",
  retries: 0,
  timeout: 60_000,
  reporter: "list",
  globalSetup: "./tests/e2e/global-setup.ts",
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
