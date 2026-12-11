import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Durability tests (#108) run inside workerd against a real local D1 and R2, with
// the repo's migrations applied, because the SQL fakes in test/helpers.ts never
// execute SQL. Only test/durable/ runs here; everything else stays on Node.
// Storage is shared within a test file; test/durable/reset.ts empties D1 and R2
// before each test.
export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      miniflare: {
        compatibilityDate: "2025-01-01",
        compatibilityFlags: ["nodejs_compat", "global_fetch_strictly_public"],
        d1Databases: ["DB"],
        r2Buckets: ["UPLOADS"],
        kvNamespaces: ["OAUTH_KV"],
        bindings: { TEST_MIGRATIONS: await readD1Migrations(path.join(import.meta.dirname, "migrations")) },
      },
    })),
  ],
  test: {
    include: ["test/durable/**/*.test.ts"],
    setupFiles: ["test/durable/apply-migrations.ts"],
  },
});
