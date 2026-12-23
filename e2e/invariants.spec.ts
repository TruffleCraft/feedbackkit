import { test, expect } from "@playwright/test";
import { installMocks } from "./helpers";

const placeholder = /in your own words/i;
const send = { name: "Send", exact: true } as const;
const feedbackBtn = { name: "Feedback" } as const;
const closeBtn = { name: "Close" } as const;

test("does not steal host-page focus on load", async ({ page }) => {
  await installMocks(page, { post1: {} });
  await page.goto("/");
  await expect(page.getByRole("button", feedbackBtn)).toBeVisible(); // widget booted
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("host-input");
});

test("scroll-lock: set on open, restored on close — twice, no corruption (regression)", async ({ page }) => {
  await installMocks(page, { post1: { v: 1, status: "created", id: "1", issueUrl: "https://github.com/acme/site/issues/1" } });
  await page.goto("/");
  const overflow = () => page.evaluate(() => document.documentElement.style.overflow);

  await page.getByRole("button", feedbackBtn).click();
  expect(await overflow()).toBe("hidden");
  await page.getByRole("button", closeBtn).click();
  expect(await overflow()).toBe(""); // restored to the host's original

  // Full cycle incl. a submit, then close — must STILL restore.
  await page.getByRole("button", feedbackBtn).click();
  await page.getByPlaceholder(placeholder).fill("x");
  await page.getByRole("button", send).click();
  await expect(page.getByText("Thanks, got it.")).toBeVisible();
  await page.getByRole("button", closeBtn).click();
  expect(await overflow()).toBe("");
});

test("form input survives a DOM toggle (re-render ban)", async ({ page }) => {
  await installMocks(page, { post1: {} });
  await page.goto("/");
  await page.getByRole("button", feedbackBtn).click();
  await page.getByPlaceholder(placeholder).fill("my typed feedback");
  await page.getByRole("button", { name: "Screenshot", exact: true }).click();
  await expect(page.getByPlaceholder(placeholder)).toHaveValue("my typed feedback"); // form not rebuilt
});

test("a fresh attempt clears text, answer, and media without replacing persistent inputs", async ({ page }) => {
  await installMocks(page, { post1: { v: 1, status: "follow_up", question: "What happened?", extracted: {} } });
  await page.goto("/");
  await page.getByRole("button", feedbackBtn).click();
  const text = page.getByPlaceholder(placeholder);
  await text.evaluate((node) => node.setAttribute("data-persistent", "yes"));
  await page.locator("#fk-file").setInputFiles({ name: "old.png", mimeType: "image/png", buffer: Buffer.from([1]) });
  await page.getByRole("button", { name: "Screenshot", exact: true }).click();
  await expect(page.locator(".fk-thumbs .fk-thumb")).toHaveCount(1, { timeout: 10_000 }); // gone again after a fresh attempt
  await text.fill("old attempt");
  await page.getByRole("button", send).click();
  await page.locator("#fk-answer").fill("stale answer");
  await page.getByRole("button", closeBtn).click();
  await page.getByRole("button", feedbackBtn).click();

  await expect(text).toHaveValue("");
  await expect(text).toHaveAttribute("data-persistent", "yes");
  await expect(page.locator("#fk-answer")).toHaveValue("");
  await expect(page.locator(".fk-files .fk-thumb")).toHaveCount(0);
  await expect(page.locator(".fk-thumb")).toHaveCount(0);
});

test("renders full-viewport even when an ancestor is transformed (fixed-positioning trap)", async ({ page }) => {
  await installMocks(page, { post1: {} });
  await page.goto("/");
  await page.addStyleTag({ content: "#app { transform: translateZ(0); }" });
  await page.getByRole("button", feedbackBtn).click();
  const box = await page.locator(".fk-backdrop").boundingBox();
  const vp = page.viewportSize()!;
  // Widget appends to <body> (not #app), so its fixed backdrop covers the viewport.
  expect(box!.width).toBeGreaterThanOrEqual(vp.width - 2);
  expect(box!.height).toBeGreaterThanOrEqual(vp.height - 2);
});

test("a full-height page stays exactly as tall as the window (no scrollbar from the live region)", async ({ page }) => {
  await installMocks(page, { post1: {} });
  await page.route("**/full.html", (r) => r.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><html><head><meta charset="utf-8"><title>full</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{height:100%;margin:0}main{height:100%}</style></head><body><main></main><script src="/widget.js" data-project="fk_test"></script></body></html>` }));
  await page.goto("/full.html");
  await expect(page.getByRole("button", feedbackBtn)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0);
});

test("panel is lower-right on desktop with a light scrim, full-screen on phones", async ({ page }) => {
  await installMocks(page, { post1: {} });
  await page.goto("/");
  await page.getByRole("button", feedbackBtn).click();
  const panelLocator = page.locator(".fk-panel");
  await panelLocator.evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished)));
  const panel = (await panelLocator.boundingBox())!;
  const vp = page.viewportSize()!;
  if (vp.width > 600) {
    expect(vp.height - panel.y - panel.height).toBeLessThanOrEqual(22);
    expect(vp.width - panel.x - panel.width).toBeLessThanOrEqual(22);
  } else {
    expect(panel.x).toBeLessThanOrEqual(1);
    expect(panel.y).toBeLessThanOrEqual(1);
    expect(panel.width).toBeGreaterThanOrEqual(vp.width - 1);
    expect(panel.height).toBeGreaterThanOrEqual(vp.height - 1);
    // The input sits at the bottom of the sheet, the head at the top.
    const composer = (await page.locator(".fk-composer").boundingBox())!;
    expect(vp.height - composer.y - composer.height).toBeLessThanOrEqual(40);
  }
  const backdrop = page.locator(".fk-backdrop");
  await expect(backdrop).toHaveCSS("background-color", "rgba(0, 0, 0, 0.05)");
  await expect(backdrop).toHaveCSS("backdrop-filter", "none");
});

test("phones: the page is pinned while open and returns to its scroll position", async ({ page }) => {
  await installMocks(page, { post1: {} });
  await page.goto("/");
  test.skip(page.viewportSize()!.width > 600, "phone layout only");
  await expect(page.getByRole("button", feedbackBtn)).toBeVisible();
  // Setup only: under parallel load the first scroll can land before layout settles, so retry it.
  await expect.poll(() => page.evaluate(() => (window.scrollTo(0, 300), window.scrollY))).toBe(300);
  await page.getByRole("button", feedbackBtn).click();
  await expect(page.locator(".fk-panel")).toBeVisible();
  await expect.poll(() => page.evaluate(() => [document.body.style.position, document.body.style.top])).toEqual(["fixed", "-300px"]);
  await page.getByRole("button", closeBtn).click();
  await expect.poll(() => page.evaluate(() => [document.body.style.position, window.scrollY])).toEqual(["", 300]);
});

test("a click outside minimizes the form and keeps its text (#170)", async ({ page }) => {
  await installMocks(page, { post1: {} });
  await page.goto("/");
  test.skip(page.viewportSize()!.width <= 600, "no outside area on phones");
  await page.getByRole("button", feedbackBtn).click();
  await page.getByPlaceholder(/in your own words/i).fill("half a thought");
  await page.mouse.click(10, 10);
  await expect(page.locator(".fk-panel")).toBeHidden();
  await expect(page.getByRole("button", { name: "Open report" })).toBeFocused();
  await page.getByRole("button", { name: "Open report" }).click();
  await expect(page.getByPlaceholder(/in your own words/i)).toHaveValue("half a thought");
});

test("host theme follows document data-theme and falls back to color scheme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await installMocks(page, { post1: {} });
  await page.goto("/");
  const host = page.locator('[data-feedbackkit="host"]');
  await expect(host).not.toHaveAttribute("data-theme");
  await page.getByRole("button", feedbackBtn).click();
  await expect(page.locator(".fk-panel")).toHaveCSS("background-color", "rgb(32, 32, 34)"); // dark --fk-bg #202022

  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
  await expect(host).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".fk-panel")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  await expect(host).toHaveAttribute("data-theme", "dark");
});

test("host theming: tokens set on the host element override the widget's own, in either theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await installMocks(page, { post1: {} });
  await page.goto("/");
  await page.addStyleTag({
    content: '[data-feedbackkit="host"]{--fk-accent:rgb(88, 114, 99);--fk-accent-ink:rgb(251, 250, 247);--fk-accent-2:rgb(136, 171, 152);--fk-bg:rgb(251, 250, 247);--fk-radius:16px;--fk-radius-box:12px;--fk-weight-title:500}',
  });
  await page.getByRole("button", feedbackBtn).click();
  await expect(page.locator(".fk-panel")).toHaveCSS("background-color", "rgb(251, 250, 247)"); // beats the dark default
  await expect(page.locator(".fk-composer .fk-send")).toHaveCSS("background-color", "rgb(88, 114, 99)");
  await expect(page.locator(".fk-mark rect").first()).toHaveCSS("fill", "rgb(88, 114, 99)");
  await expect(page.locator(".fk-mark rect").last()).toHaveCSS("fill", "rgb(136, 171, 152)");
  if (page.viewportSize()!.width > 600) await expect(page.locator(".fk-panel")).toHaveCSS("border-radius", "16px"); // phones: full screen, no radius
  await expect(page.locator(".fk-composer")).toHaveCSS("border-radius", "12px");
  await expect(page.locator(".fk-h").first()).toHaveCSS("font-weight", "500");
});
