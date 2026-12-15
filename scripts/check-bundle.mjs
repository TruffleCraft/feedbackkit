#!/usr/bin/env node
// Bundle-budget gate (P1.12): the widget ships on every operator page, so keep
// it small. Fails CI if the gzipped bundle exceeds the budget.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// Whole all-in-one bundle incl. html-to-image. The 22 kB ceiling includes the
// screenshot editor, bounded text layout, multi-attachment UI, the capture
// policy, host context, open() API, the Turnstile loader, the conversation
// UI (thread, "what gets sent" disclosure, done card), the full-screen
// phone sheet (visual-viewport sizing, iOS scroll pin), screenshot thumbnails
// and the host theming tokens. CI's gzip lands a few bytes above local builds.
// 25,792 bytes since the minimizable panel (#170): the pill with its camera, the
// discard question, the draft kept in sessionStorage across page loads,
// screenshots uploaded on capture with page labels and the list of reports sent
// in the tab measured 2,240 bytes (23,436 → 25,676); the 116 left before stay left.
// 25,880 bytes since the iPad keyboard fix: the panel follows the visual
// viewport above 600 px too and touch fields are 16px, 79 bytes (25,775 → 25,854).
const BUDGET_GZ = 25_880;

let buf;
try {
  buf = readFileSync(join(root, "dist", "widget.js"));
} catch {
  console.error("check-bundle: dist/widget.js missing — run `pnpm build:widget` first");
  process.exit(1);
}
const gz = gzipSync(buf).length;
const kb = (n) => (n / 1024).toFixed(1);
console.log(`widget bundle: ${kb(buf.length)} kB min · ${kb(gz)} kB gz (budget ${kb(BUDGET_GZ)} kB gz)`);
if (gz > BUDGET_GZ) {
  console.error(`check-bundle: OVER BUDGET by ${kb(gz - BUDGET_GZ)} kB gz`);
  process.exit(1);
}

// The admin module (P2, ADR-014) only loads on /admin, but stays a small
// vanilla module: a framework would blow this budget first.
// 15.25 kB since the notice for a newer release (J2, ADR-014): the first 15 kB were used up before it.
// 15.5 kB since passkey sessions (Gate 2, ADR-014): the CSRF header on writes, the account link and sign-out
// in the header, and the redirect to /admin/sign-in once an owner exists took about 135 bytes more than the 96 left.
// 16.75 kB since the plain layout (ADR-014, 2026-11-11): the sidebar with the projects and their sections, the
// report beside its list with the actions that used to sit on every row, and the section address took 1,063 bytes,
// 853 more than the 210 left; the stylesheet (4.3 kB gz before, about 3 kB now) is in the HTML shell and does not count.
const ADMIN_BUDGET_GZ = 16.75 * 1024;
let admin;
try {
  admin = readFileSync(join(root, "dist", "admin.js"));
} catch {
  console.error("check-bundle: dist/admin.js missing — run `pnpm build:widget` first");
  process.exit(1);
}
const adminGz = gzipSync(admin).length;
// The account screens (Gate 2) are a module of their own, loaded only by their five pages.
// 9 kB gz: sign-in, setup, passkeys and sessions, users and tokens with their dialogs.
const AUTH_BUDGET_GZ = 9 * 1024;
let auth;
try {
  auth = readFileSync(join(root, "dist", "auth.js"));
} catch {
  console.error("check-bundle: dist/auth.js missing — run `pnpm build:widget` first");
  process.exit(1);
}
const authGz = gzipSync(auth).length;
console.log(`auth bundle: ${kb(auth.length)} kB min · ${kb(authGz)} kB gz (budget ${kb(AUTH_BUDGET_GZ)} kB gz)`);
if (authGz > AUTH_BUDGET_GZ) {
  console.error(`check-bundle: auth OVER BUDGET by ${kb(authGz - AUTH_BUDGET_GZ)} kB gz`);
  process.exit(1);
}
console.log(`admin bundle: ${kb(admin.length)} kB min · ${kb(adminGz)} kB gz (budget ${kb(ADMIN_BUDGET_GZ)} kB gz)`);
if (adminGz > ADMIN_BUDGET_GZ) {
  console.error(`check-bundle: admin OVER BUDGET by ${kb(adminGz - ADMIN_BUDGET_GZ)} kB gz`);
  process.exit(1);
}
