import { build } from "esbuild";
import { fileURLToPath } from "node:url";
// The standalone entry is the Hono app plus the MCP side of ADR-015 (src/worker/standalone.ts). The OAuth
// provider imports the workerd module "cloudflare:workers", which Node does not have: the alias points it
// at a small stand-in (src/worker/standalone/cloudflare-workers.ts). The same alias is in scripts/build-bundle.mjs.
export const CLOUDFLARE_WORKERS_ALIAS = { "cloudflare:workers": fileURLToPath(new URL("../src/worker/standalone/cloudflare-workers.ts", import.meta.url)) };
// One build for all four entries, so code they share (zod, the contract, storage) lands once in
// dist-server/chunks/ and the release's server.mjs carries a single copy of it.
await build({
  entryPoints: { app: "src/worker/standalone.ts", r2: "src/worker/storage/r2.ts", retention: "src/worker/storage/retention.ts", auth: "src/worker/auth/host.ts" },
  outdir: "dist-server",
  outExtension: { ".js": ".mjs" },
  chunkNames: "chunks/[name]-[hash]",
  splitting: true,
  platform: "node",
  format: "esm",
  bundle: true,
  target: "node24",
  alias: CLOUDFLARE_WORKERS_ALIAS,
});
