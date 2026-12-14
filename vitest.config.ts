// Suite Vitest (tranche 001). Ordre des globalSetup : usine (base, migrations, build,
// serveur) puis mandataire de test qui ecrase X-Forwarded-For (ADR-0005).
// Fichiers en serie : la suite partage une base, un serveur et le compteur du limiteur.
import { defineConfig } from "vitest/config";
import { loadCiTestEnv } from "./tests/support/ci-env";

loadCiTestEnv();

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: ["./tests/_factory/global-setup.ts", "./tests/support/proxy-global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
