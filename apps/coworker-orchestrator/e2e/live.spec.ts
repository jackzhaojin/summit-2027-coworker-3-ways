import { expect, test, type Locator } from "@playwright/test";

/**
 * The dashboard against Adobe's real Coworker. A person (this test) starts a live run, approves
 * the Coworker call on its card, answers Coworker's questions in the form, declines anything
 * else, and the run finishes with every rule kept and no raw id on screen.
 *
 * Opt-in: E2E_LIVE=1. It creates a Coworker conversation in your Adobe account and needs a Claude
 * token, an Adobe sign-in and COWORKER_ORG_ID (the server reads them like `npm start` does).
 * Every reply it writes refuses to change anything in Adobe.
 */
const NO_CHANGES = "Do not create or change anything in Adobe.";

test("live: approve the Coworker call, answer its questions in the form, finish clean", async ({ page }) => {
  test.skip(process.env.E2E_LIVE !== "1", "opt-in: E2E_LIVE=1 (creates a Coworker conversation in your Adobe account)");
  test.setTimeout(20 * 60_000);
  await page.addInitScript(() => localStorage.setItem("agent-coworker-prefs-v2", JSON.stringify({ presenter: false, theme: "light", mask: true })));
  await page.goto("/");
  const h = await (await page.request.get("/api/health")).json();
  expect(h.claudeToken?.set, "a Claude token").toBe(true);
  expect(h.coworker?.live?.signedIn, "an Adobe sign-in").toBe(true);
  expect(h.coworker?.live?.orgPinned, "COWORKER_ORG_ID pins the org").toBe(true);

  await page.getByText("MKT-102", { exact: true }).click();
  await page.getByRole("button", { name: "Live", exact: true }).click();
  await page.locator("select").first().selectOption("ask");
  await page.getByRole("button", { name: "Start the run" }).click();
  await expect(page).toHaveURL(/#\/runs\/run-/);
  await expect(page.getByText("LIVE COWORKER").first()).toBeVisible();

  const finished = page.locator(".now.finished");
  const approve = page.getByRole("button", { name: "Approve this call" });
  const form = page.locator(".q-form");
  const relay = page.locator(".ask-card.relay");
  // Claude's own question to the person (not a Coworker relay, not an approval).
  const question = page.locator(".ask-card:not(.relay)").filter({ hasText: "has a question for you" });
  // Act on one card, then wait for that very card to go, so no card is answered twice.
  const act = async (card: Locator, fn: () => Promise<void>) => {
    const handle = await card.elementHandle();
    await fn();
    await handle?.waitForElementState("hidden", { timeout: 60_000 }).catch(() => undefined);
  };
  for (let step = 0; step < 10; step++) {
    await expect(approve.or(form).or(relay).or(question).or(finished).first()).toBeVisible({ timeout: 8 * 60_000 });
    if (await finished.isVisible()) break;
    if (await approve.first().isVisible()) {
      await act(approve.first(), () => approve.first().click());
    } else if (await form.isVisible()) {
      // Pick the first option of each question with options; answer free-text ones so that,
      // read as consent, the reply still refuses any change.
      // The form is shown only for user_question turns. Every reply it sends carries the
      // no-changes sentence, even when every question has options.
      await act(form, async () => {
        const fields = form.locator(".q-field");
        let wrote = false;
        for (let f = 0; f < (await fields.count()); f++) {
          const field = fields.nth(f);
          const options = field.locator(".quick button");
          if (await options.count()) await options.first().click();
          else {
            await field.locator("textarea").fill(`Use sensible defaults. ${NO_CHANGES}`);
            wrote = true;
          }
        }
        if (!wrote) await fields.last().locator("textarea").fill(NO_CHANGES);
        await expect(form.locator(".q-preview pre")).toContainText(NO_CHANGES);
        await page.screenshot({ path: ".playwright-cli/live-question-form.png", fullPage: true });
        await form.getByRole("button", { name: "Send to Coworker" }).click();
      });
    } else if (await question.first().isVisible()) {
      const card = question.first();
      await act(card, async () => {
        await card.locator(".ask-form textarea").fill(`Use clearly labeled placeholders. ${NO_CHANGES}`);
        await card.locator(".ask-form").getByRole("button", { name: "Send" }).click();
      });
    } else {
      // A plan, a change or a permission: decline it in words.
      const card = relay.last();
      await act(card, async () => {
        await card.locator(".ask-form textarea").last().fill(`No. ${NO_CHANGES}`);
        await card.locator(".ask-form").getByRole("button", { name: "Send" }).last().click();
      });
    }
  }
  await expect(finished).toBeVisible({ timeout: 8 * 60_000 });
  await expect(page.getByText("Outcome").first()).toBeVisible();

  await page.getByRole("link", { name: /^Coworker/ }).click();
  await expect(page.locator(".cw-card").first()).toBeVisible();
  await page.screenshot({ path: ".playwright-cli/live-coworker-tab.png", fullPage: true });
  const text = await page.locator("main").innerText();
  expect(text, "no raw Coworker episode id on screen").not.toMatch(/\b\d{16,21}\b/);
  expect(text, "no raw org id on screen").not.toMatch(/[0-9A-F]{24}(@|_|%40)AdobeOrg/);
  await page.getByRole("link", { name: /^Trace/ }).click();
  await expect(page.getByText("Rule checks")).toBeVisible();
  await expect(page.locator(".checks li.bad")).toHaveCount(0);
});
