import { test, expect } from "@playwright/test";
import { CONFIG, installMocks } from "./helpers";

const placeholder = /in your own words/i;
const send = { name: "Send", exact: true } as const;

test("happy path: type → send → issue created", async ({ page }) => {
  await installMocks(page, { post1: { v: 1, status: "created", id: "1", issueUrl: "https://github.com/acme/site/issues/1" } });
  await page.goto("/");
  await page.getByRole("button", { name: "Feedback" }).click();
  await page.getByPlaceholder(placeholder).fill("the save button does nothing");
  const [req] = await Promise.all([page.waitForRequest("**/api/feedback**"), page.getByRole("button", send).click()]);
  const payload = req.postDataJSON();
  expect(payload.feedbackId).toBeTruthy();
  expect(payload.message).toContain("save button");
  expect(payload.pageUrl).toContain("/");
  await expect(page.getByText("Thanks, got it.")).toBeVisible();
  await expect(page.getByRole("link", { name: "View ticket" })).toHaveAttribute("href", /github\.com/);
  await page.getByRole("button", { name: "Report something else" }).click();
  await expect(page.getByPlaceholder(placeholder)).toHaveValue("");
});

test("host events: feedbackkit:open before the panel shows, feedbackkit:close once per close, also after sending", async ({ page }) => {
  await installMocks(page, { post1: { v: 1, status: "created", id: "1" } });
  await page.addInitScript(() => {
    const log: string[] = [];
    (window as unknown as { fkLog: string[] }).fkLog = log;
    const panelHidden = () => (document.querySelector("[data-feedbackkit=host]")?.shadowRoot?.querySelector(".fk-backdrop") as HTMLElement | null)?.hidden;
    window.addEventListener("feedbackkit:open", () => log.push(`open:${panelHidden() ? "before" : "after"}`));
    window.addEventListener("feedbackkit:close", () => log.push("close"));
  });
  const log = () => page.evaluate(() => (window as unknown as { fkLog: string[] }).fkLog);
  await page.goto("/");
  await page.getByRole("button", { name: "Feedback" }).click();
  await expect(page.getByPlaceholder(placeholder)).toBeVisible();
  await page.evaluate(() => (window as unknown as { FeedbackKit: { open(): void } }).FeedbackKit.open()); // already open: no second event
  expect(await log()).toEqual(["open:before"]);
  await page.getByRole("button", { name: "Close" }).click();
  expect(await log()).toEqual(["open:before", "close"]);
  await page.getByRole("button", { name: "Feedback" }).click();
  await page.getByPlaceholder(placeholder).fill("the save button does nothing");
  await page.getByRole("button", send).click();
  await expect(page.getByText("Thanks, got it.")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  expect(await log()).toEqual(["open:before", "close", "open:before", "close"]);
});

test("follow_up: shows ONE conversational question, freetext answer → created", async ({ page }) => {
  await installMocks(page, {
    post1: { v: 1, status: "follow_up", question: "What did you expect to happen?", extracted: { repro: "clicked save" }, summary: "Save action fails" },
    post2: { v: 1, status: "created", id: "2", issueUrl: "https://github.com/acme/site/issues/2", type: "bug", summary: "Save action fails" },
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Feedback" }).click();
  await page.getByPlaceholder(placeholder).fill("save broken");
  await page.getByRole("button", send).click();
  await expect(page.locator("#fk-question")).toHaveText("What did you expect to happen?"); // single natural question
  const [req] = await Promise.all([
    page.waitForRequest("**/api/feedback**"),
    page.locator("#fk-answer").fill("it should save the form"),
    page.getByRole("button", send).click(),
  ]);
  expect(req.postDataJSON().followUpText).toContain("save the form"); // freetext answer, not per-field
  expect(req.postDataJSON().summary).toBe("Save action fails");
  expect(req.postDataJSON().autoTyped).toBeUndefined(); // a type the widget chose stays fixed
  await expect(page.getByText("Thanks, got it.")).toBeVisible();
  await expect(page.locator(".fk-summary")).toHaveText("Save action fails"); // how it was understood
  await expect(page.locator(".fk-card .fk-tag")).toHaveText("Bug");
});

test("auto-type: no type picker, no type sent; the gateway's pick is shown and completed", async ({ page }) => {
  await installMocks(page, {
    config: {
      ...CONFIG,
      autoType: true,
      types: [...CONFIG.types, { type: "idea", label: "Idea", fields: [{ key: "problem", label: "Problem", kind: "longtext", required: true }] }],
    },
    post1: { v: 1, status: "follow_up", question: "Which problem would it solve?", extracted: {}, summary: "Dark mode", type: "idea" },
    post2: { v: 1, status: "created", id: "6", type: "idea", summary: "Dark mode for the editor" },
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Feedback" }).click();
  await expect(page.locator(".fk-tabs")).toBeHidden();
  await page.getByPlaceholder(placeholder).fill("a dark mode would be nice");
  const [req1] = await Promise.all([page.waitForRequest("**/api/feedback**"), page.getByRole("button", send).click()]);
  expect(req1.postDataJSON().type).toBeUndefined();
  await expect(page.locator(".fk-me")).toHaveText("a dark mode would be nice"); // the user's own words stay visible
  await expect(page.getByText("Filed as Idea")).toBeVisible();
  await page.locator("#fk-answer").fill("reading at night");
  const [req2] = await Promise.all([page.waitForRequest("**/api/feedback**"), page.locator("#fk-answer").press("Enter")]);
  expect(req2.postDataJSON()).toMatchObject({ type: "idea", autoTyped: true, followUpText: "reading at night" }); // the answer may still settle the type
  await expect(page.locator(".fk-summary")).toHaveText("Dark mode for the editor");
  await expect(page.getByRole("link", { name: "View ticket" })).toBeHidden(); // no issue URL → no link
});

test("auto-type: while the question settles an unclear type, no type is claimed", async ({ page }) => {
  await installMocks(page, {
    config: { ...CONFIG, autoType: true, types: [...CONFIG.types, { type: "idea", label: "Idea", fields: [{ key: "problem", label: "Problem", kind: "longtext", required: true }] }] },
    post1: { v: 1, status: "follow_up", question: "Does an export exist already, or is it missing?", extracted: {}, type: "idea", typeUnclear: true },
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Feedback" }).click();
  await page.getByPlaceholder(placeholder).fill("a PDF export would be great");
  await page.getByRole("button", send).click();
  await expect(page.locator("#fk-question")).toHaveText("Does an export exist already, or is it missing?");
  await expect(page.locator(".fk-bot .fk-tag")).toBeHidden();
});

test("what gets sent: the disclosure lists the auto-collected context", async ({ page }) => {
  await installMocks(page, { post1: {} });
  await page.goto("/");
  await page.getByRole("button", { name: "Feedback" }).click();
  const disclose = page.getByRole("button", { name: "What gets sent?" });
  await expect(page.locator("#fk-sent")).toBeHidden();
  await disclose.click();
  await expect(disclose).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#fk-sent")).toContainText("Page: /");
  await expect(page.locator("#fk-sent")).toContainText("Screenshots: no");
  await page.getByRole("button", { name: "Screenshot", exact: true }).click();
  await expect(page.locator("#fk-sent")).toContainText("Screenshots: 1", { timeout: 10_000 });
});

test("category guidance: shows the per-type hint and updates on type switch", async ({ page }) => {
  await installMocks(page, {
    config: {
      v: 1,
      enabled: true,
      locale: "en",
      askType: true,
      configVersion: 1,
      types: [
        { type: "bug", label: "Bug", guidance: "Include what you did, expected, and saw.", fields: [{ key: "repro", label: "Steps", kind: "longtext", required: true }] },
        { type: "idea", label: "Idea", guidance: "Tell us the problem this solves and who it's for.", fields: [{ key: "problem", label: "Problem", kind: "longtext", required: true }] },
      ],
    },
    post1: { v: 1, status: "created", id: "1", issueUrl: "https://github.com/acme/site/issues/1" },
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Feedback" }).click();
  await expect(page.locator(".fk-guidance")).toHaveText("Include what you did, expected, and saw.");
  await page.getByRole("button", { name: "Idea", exact: true }).click();
  await expect(page.locator(".fk-guidance")).toHaveText("Tell us the problem this solves and who it's for."); // patched, not re-rendered
});

test("LLM degrade / incomplete: accepted_incomplete → soft done", async ({ page }) => {
  await installMocks(page, { post1: { v: 1, status: "accepted_incomplete", id: "3", issueUrl: "https://github.com/acme/site/issues/3" } });
  await page.goto("/");
  await page.getByRole("button", { name: "Feedback" }).click();
  await page.getByPlaceholder(placeholder).fill("everything is broken!!");
  await page.getByRole("button", send).click();
  await expect(page.getByText("Thanks, got it.")).toBeVisible();
});

test("503 → failed keeps the report; retry resends the same submission without uploading again", async ({ page }) => {
  await installMocks(page, { post1: { v: 1, status: "created", id: "1" } });
  let uploads = 0;
  await page.route("**/api/upload**", (r) => {
    uploads++;
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ v: 1, key: `fk_test/shot-${uploads}.webp` }) });
  });
  const bodies: Array<Record<string, unknown>> = [];
  await page.route("**/api/feedback**", (r) => {
    bodies.push(r.request().postDataJSON() as Record<string, unknown>);
    if (bodies.length === 1) {
      return r.fulfill({ status: 503, headers: { "Retry-After": "5" }, contentType: "application/json", body: JSON.stringify({ v: 1, status: "error", error: "report could not be stored, please retry", code: "FK_PERSIST_FAILED", retryable: true }) });
    }
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ v: 1, status: "created", id: "1" }) });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Feedback" }).click();
  await page.getByRole("button", { name: "Screenshot", exact: true }).click();
  await expect(page.locator("#fk-sent")).toContainText("Screenshots: 1", { timeout: 10_000 });
  await page.getByPlaceholder(placeholder).fill("the export button is gone");
  await page.getByRole("button", send).click();
  await expect(page.getByRole("button", { name: /try again/i })).toBeVisible(); // failed state
  expect(uploads).toBe(1);

  await page.getByRole("button", { name: /try again/i }).click();
  await expect(page.getByText("Thanks, got it.")).toBeVisible();
  expect(bodies).toHaveLength(2);
  expect(bodies[1]!["feedbackId"]).toBe(bodies[0]!["feedbackId"]); // same submission, server dedup holds
  expect(bodies[1]!["message"]).toBe("the export button is gone");
  expect(bodies[1]!["attachmentKeys"]).toEqual(["fk_test/shot-1.webp"]);
  expect(uploads).toBe(1); // no second upload
});

test("a failed follow-up answer is resent as POST-2 with the same answer, and the text stays", async ({ page }) => {
  await installMocks(page, { post1: { v: 1, status: "follow_up", question: "What did you expect?", extracted: { repro: "click" } } });
  const answers: Array<Record<string, unknown>> = [];
  await page.route("**/api/feedback**", (r) => {
    const body = r.request().postDataJSON() as Record<string, unknown>;
    if (body["followUpText"] === undefined) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ v: 1, status: "follow_up", question: "What did you expect?", extracted: { repro: "click" } }) });
    answers.push(body);
    if (answers.length === 1) return r.abort("failed"); // network error on POST-2
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ v: 1, status: "created", id: "2" }) });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Feedback" }).click();
  await page.getByPlaceholder(placeholder).fill("save broken");
  await page.getByRole("button", send).click();
  await page.locator("#fk-answer").fill("it should save");
  await page.getByRole("button", send).click();
  await expect(page.getByRole("button", { name: /try again/i })).toBeVisible();
  await expect(page.locator("#fk-text")).toHaveValue("save broken"); // restored into the form control
  await page.getByRole("button", { name: /try again/i }).click();
  await expect(page.locator(".fk-me")).toHaveText("save broken"); // the resend shows the report
  await expect(page.getByText("Thanks, got it.")).toBeVisible();
  expect(answers).toHaveLength(2);
  expect(answers[1]).toMatchObject({ feedbackId: answers[0]!["feedbackId"], followUpText: "it should save", extracted: { repro: "click" } });
});

test("send waits for a visible attachment upload before creating feedback", async ({ page }) => {
  await installMocks(page, { post1: { v: 1, status: "created", id: "4" } });
  await page.route("**/api/upload**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ v: 1, key: "fk_test/manual.png" }) });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Feedback" }).click();
  await page.locator("#fk-file").setInputFiles({ name: "evidence.png", mimeType: "image/png", buffer: Buffer.from([1, 2, 3]) });
  await page.getByPlaceholder(placeholder).fill("attachment must not be dropped");
  const feedback = page.waitForRequest("**/api/feedback**");
  await page.getByRole("button", send).click();
  expect((await feedback).postDataJSON().attachmentKeys).toContain("fk_test/manual.png");
});

test("an attached image can be removed: × drops it from the report and frees the cap", async ({ page }) => {
  await installMocks(page, { post1: { v: 1, status: "created", id: "6" } });
  let n = 0;
  await page.route("**/api/upload**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ v: 1, key: `fk_test/pick-${++n}.png` }) }));
  await page.goto("/");
  await page.getByRole("button", { name: "Feedback" }).click();
  await page.locator("#fk-file").setInputFiles([
    { name: "keep.png", mimeType: "image/png", buffer: Buffer.from([1]) },
    { name: "drop.png", mimeType: "image/png", buffer: Buffer.from([2]) },
  ]);
  await expect(page.locator('.fk-thumb.file[data-status="uploaded"]')).toHaveCount(2);
  await page.getByRole("button", { name: "Remove drop.png" }).click();
  await expect(page.locator(".fk-files .fk-thumb")).toHaveCount(1);
  await page.getByPlaceholder(placeholder).fill("only one image please");
  const feedback = page.waitForRequest("**/api/feedback**");
  await page.getByRole("button", send).click();
  const keys = (await feedback).postDataJSON().attachmentKeys as string[];
  expect(keys).toHaveLength(1);
  expect(keys[0]).toMatch(/^fk_test\/pick-\d\.png$/);
});

test("drop processes every file and keeps independent status chips through failure and cap rejection", async ({ page }) => {
  await installMocks(page, { post1: { v: 1, status: "created", id: "5" } });
  let upload = 0;
  await page.route("**/api/upload**", async (route) => {
    upload++;
    if (upload === 2) return route.fulfill({ status: 500, body: "failed" });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ v: 1, key: `fk_test/manual-${upload}.png` }) });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Feedback" }).click();
  await expect(page.locator("#fk-file")).toHaveAttribute("multiple", "");
  await page.locator(".fk-composer").evaluate((node) => {
    const transfer = new DataTransfer();
    for (let i = 1; i <= 6; i++) transfer.items.add(new File([String(i)], `evidence-${i}.png`, { type: "image/png" }));
    node.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
  });

  await expect(page.locator(".fk-files .fk-thumb")).toHaveCount(6);
  await expect(page.locator('.fk-thumb.file[data-status="uploaded"]')).toHaveCount(4);
  await expect(page.locator('.fk-thumb.file[data-status="failed"]')).toHaveCount(1);
  await expect(page.locator('.fk-thumb.file[data-status="limit"] img')).toHaveAttribute("alt", "evidence-6.png"); // screenshots and images share the cap of 5
  const chips = await page.locator(".fk-files img").evaluateAll((imgs) => imgs.map((i) => i.getAttribute("alt") ?? ""));
  for (let i = 1; i <= 6; i++) expect(chips.some((text) => text.includes(`evidence-${i}.png`))).toBe(true);
});

// An iPad (wider than a phone, touch): iOS lays the keyboard over fixed content, so the panel has to
// follow the visual viewport like the phone sheet does, and its field must be 16px so iOS does not zoom.
test.describe("on an iPad with the keyboard up", () => {
  test.use({ viewport: { width: 1133, height: 712 }, hasTouch: true, isMobile: true });

  test("the panel sits above the keyboard and the field does not zoom", async ({ page }) => {
    await installMocks(page, {});
    // a stand-in visual viewport: the keyboard takes the lower 320 px
    await page.addInitScript(() => {
      const vv = Object.assign(new EventTarget(), { height: 712, width: 1133, offsetTop: 0, offsetLeft: 0, scale: 1 });
      Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
      (window as unknown as { fkKeyboard: () => void }).fkKeyboard = () => { vv.height = 392; vv.dispatchEvent(new Event("resize")); };
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Feedback" }).click();
    const field = page.getByPlaceholder(placeholder);
    await expect(field).toBeVisible();
    expect(await field.evaluate((el) => getComputedStyle(el).fontSize)).toBe("16px");
    await page.evaluate(() => (window as unknown as { fkKeyboard: () => void }).fkKeyboard());
    await expect.poll(async () => (await field.boundingBox())!.y + (await field.boundingBox())!.height).toBeLessThanOrEqual(392);
    const panel = await page.locator(".fk-panel").boundingBox();
    expect(panel!.y + panel!.height).toBeLessThanOrEqual(392);
  });
});
