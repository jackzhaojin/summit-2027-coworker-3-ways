import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { auditLayout } from "./layout.js";

/**
 * The dashboard end to end, in a real browser, against a real server.
 * Recorded runs (fixtures/replays) need nothing; live tests start real agent runs against
 * the mock Coworker and skip when no Claude token is configured.
 */
const RUNS_DIR = resolve(".playwright-cli/e2e-runs");
const FAKE_ORG = "0123456789ABCDEF01234567@AdobeOrg"; // made up, real format

async function hasClaudeToken(page: Page): Promise<boolean> {
  const h = await (await page.request.get("/api/health")).json();
  return !!h.claudeToken?.set;
}

async function freshPrefs(page: Page, prefs: Record<string, unknown> = {}) {
  await page.addInitScript((p) => localStorage.setItem("agent-coworker-prefs-v2", JSON.stringify({ presenter: false, theme: "light", mask: true, ...p })), prefs);
}

test.beforeEach(async ({ page }) => {
  await freshPrefs(page);
});

// A failed test can leave its run waiting on a person; stop it so the next test can start one.
test.afterEach(async ({ request }) => {
  const runs = (await (await request.get("/api/runs")).json()) as Array<{ runId: string; status: string }>;
  for (const r of runs) if (["starting", "running", "waiting"].includes(r.status)) await request.post(`/api/runs/${r.runId}/stop`, { data: {} });
});

test("home: work items, setup, recorded runs", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /owns the goal/ })).toBeVisible();
  for (const ref of ["MKT-101", "MKT-102", "MKT-103", "MKT-104", "MKT-105", "MKT-106"]) await expect(page.getByText(ref, { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Mock Coworker", { exact: true })).toBeVisible();
  await expect(page.getByText("(recorded)").first()).toBeVisible();
  // Picking a work item fills the form.
  await page.getByText("MKT-104", { exact: true }).click();
  await expect(page.getByPlaceholder("What should the agent achieve?")).toHaveValue(/last season's campaign results/);
});

test("replay a recorded run: story, Coworker, trace checks, report", async ({ page }) => {
  await page.goto("/#/runs/replay-create-audience");
  await expect(page.getByRole("heading", { name: "Set up the lapsed trail runners audience for the spring campaign" })).toBeVisible();
  await expect(page.getByText("MOCK COWORKER").first()).toBeVisible();
  await page.getByRole("button", { name: "Replay" }).click();
  await expect(page.getByText("REPLAY", { exact: true })).toBeVisible();
  await expect(page.getByText("MOCK COWORKER").first()).toBeVisible();
  await page.getByLabel("Replay speed").selectOption("16");
  await expect(page.getByText("Outcome").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(".now.finished")).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Exit replay" }).click();

  await page.getByRole("link", { name: /^Coworker/ }).click();
  await expect(page.getByText("Conversation 1")).toBeVisible();
  await expect(page.getByText("This is your reply to Coworker, sent word for word.")).toBeVisible();
  await expect(page.getByText("Coworker wants you to approve a plan").first()).toBeVisible();
  // Mock lookups are marked as mock too, not only the conversation.
  await expect(page.locator(".lookup .mode-badge.mock").first()).toBeVisible();

  await page.getByRole("link", { name: /^Trace/ }).click();
  await expect(page.getByText("Rule checks")).toBeVisible();
  await expect(page.locator(".checks li.bad")).toHaveCount(0);
  await expect(page.getByText(/\d+\/\d+ hold/)).toBeVisible();
  await expect(page.locator(".wf-bar.coworker").first()).toBeVisible();

  await page.getByRole("link", { name: "Report" }).click();
  await expect(page.locator(".report")).toContainText("Run report: Set up the lapsed trail runners audience");
});

test("a recorded brief: Coworker's questions from its structured reply, and the line meant for the calling agent", async ({ page }) => {
  await page.goto("/#/runs/replay-campaign-brief/coworker");
  const card = page.locator(".cw-card").first();
  await expect(card.locator(".host-notice")).toContainText("To the calling agent:");
  await expect(card.locator(".suspend-qs li")).toHaveCount(2);
  await expect(card.locator(".suspend-qs")).toContainText("Which audience should the brief target?");
  await expect(page.getByText("This is your reply to Coworker, sent word for word.")).toBeVisible();
});

test("the ask tool under the name the run used, and Coworker's artifact summaries apart from its answer", async ({ page }) => {
  // A recording from before Adobe renamed the tool keeps the old name.
  await page.goto("/#/runs/replay-campaign-brief/coworker");
  await expect(page.locator(".cw-card .cw-tool").first()).toHaveText("ask_aep_agent");
  await expect(page.locator(".cw-view")).not.toContainText("ask_coworker");

  mkdirSync(RUNS_DIR, { recursive: true });
  const t0 = Date.now();
  const runId = `run-e2e-renamed-${t0}`;
  const answer = "# Campaign brief\n\nReady for review.";
  const artifactSummaries = "- Brief: spring re-engagement, email and web";
  const response = `${answer}\n\n**Coworker artifact summaries**\n\n${artifactSummaries}`;
  const turn = { status: "completed", response, episode_id: "mock-ep-0001", artifacts: [{ type: "brief" }] };
  const ev = (i: number, body: Record<string, unknown>) => JSON.stringify({ ...body, v: 1, runId, seq: i, ts: new Date(t0 + i * 1000).toISOString() });
  writeFileSync(
    resolve(RUNS_DIR, `${runId}.jsonl`),
    [
      ev(0, { type: "run.started", request: { goal: "Renamed tool", trigger: { kind: "manual" }, coworker: "mock", coworkerActions: "allow" }, app: { name: "t", version: "0" }, environment: {} }),
      ev(1, { type: "policy.tools", server: "coworker", label: "Coworker", mode: "mock", tools: [{ name: "ask_coworker", decision: "allow", why: "named for this run" }] }),
      ev(2, { type: "tool.call", callId: "c1", fq: "mcp__coworker__ask_coworker", server: "coworker", tool: "ask_coworker", category: "coworker", input: { message: "Draft the brief" } }),
      ev(3, { type: "permission.decision", callId: "c1", tool: "ask_coworker", decision: "allow", by: "policy" }),
      ev(4, { type: "tool.result", callId: "c1", ok: true, durationMs: 4000, text: "{}", textChars: 2, structured: turn }),
      ev(5, { type: "coworker.turn", callId: "c1", message: "Draft the brief", continuing: false, turn, notes: [], answer, artifactSummaries, durationMs: 4000, mock: true }),
      ev(6, { type: "outcome", status: "done", summary: "Done.", deliverable: "# Brief", nextActions: [], openQuestions: [] }),
      ev(7, { type: "run.finished", status: "completed", ok: true, durationMs: 7000 }),
    ].join("\n") + "\n",
  );
  await expect.poll(async () => (await page.request.get(`/api/runs/${runId}`)).status(), { timeout: 15_000 }).toBe(200);
  await page.goto(`/#/runs/${runId}/coworker`);
  const card = page.locator(".cw-card").first();
  await expect(card.locator(".cw-tool")).toHaveText("ask_coworker");
  await expect(card.locator(".cw-answer")).toContainText("Ready for review.");
  await expect(card.locator(".cw-answer")).not.toContainText("spring re-engagement");
  await expect(card.getByText("Coworker's summaries of its artifacts")).toBeVisible();
  await expect(card.getByText("Brief: spring re-engagement, email and web")).toBeVisible();
  expect(await auditLayout(page, { floor: 11, capsFloor: 10 })).toEqual([]);
  // The Story feed draws it as a Coworker card too, and the trace names the tool and keeps its rules.
  await page.goto(`/#/runs/${runId}/story`);
  await expect(page.locator(".cw-card .cw-tool")).toHaveText("ask_coworker");
  await page.goto(`/#/runs/${runId}/trace`);
  await expect(page.locator("table.kv th", { hasText: "ask_coworker" })).toBeVisible();
  await expect(page.locator(".checks li.bad")).toHaveCount(0);
  await page.goto(`/#/runs/${runId}/report`);
  await expect(page.locator(".report")).toContainText("ask_coworker: completed");
  await expect(page.locator("body")).not.toContainText("ask_aep_agent");
});

test("masking: ids, emails, the ticket ref and REDACT_TERMS never show, not even before the terms arrive", async ({ page }) => {
  mkdirSync(RUNS_DIR, { recursive: true });
  const t0 = Date.now();
  // A new id each time: the server loads logs left by earlier test runs when it starts.
  const runId = `run-e2e-mask-${t0}`;
  const ev = (i: number, body: Record<string, unknown>) => JSON.stringify({ ...body, v: 1, runId, seq: i, ts: new Date(t0 + i * 1000).toISOString() });
  writeFileSync(
    resolve(RUNS_DIR, `${runId}.jsonl`),
    [
      ev(0, { type: "run.started", request: { goal: "Masking test", trigger: { kind: "manual", ref: "BLUEFINCH-42", requester: "someone@example.com" }, coworker: "live", coworkerActions: "off" }, app: { name: "t", version: "0" }, environment: {} }),
      ev(1, { type: "agent.text", text: `Working in ${FAKE_ORG} for Bluefinch Retail now.` }),
      ev(2, { type: "run.finished", status: "completed", ok: true, durationMs: 2000 }),
    ].join("\n") + "\n",
  );
  // The server picks up new log files on its next scan (every 1.5 s).
  await expect.poll(async () => (await page.request.get(`/api/runs/${runId}`)).status(), { timeout: 15_000 }).toBe(200);
  // Record anything raw that ever reaches the page, even for one frame.
  const RAW = [FAKE_ORG, "someone@example.com", "BLUEFINCH", "Bluefinch"];
  await page.addInitScript((raw) => {
    const w = window as unknown as { __leaks: string[] };
    w.__leaks = [];
    new MutationObserver(() => {
      const text = document.body?.innerText ?? "";
      for (const r of raw) if (text.includes(r) && !w.__leaks.includes(r)) w.__leaks.push(r);
    }).observe(document, { subtree: true, childList: true, characterData: true });
  }, RAW);
  // REDACT_TERMS come with /api/health: answer it late, with terms, to prove the run waits for them.
  await page.route("**/api/health", async (route) => {
    const res = await route.fetch();
    const h = await res.json();
    await new Promise((r) => setTimeout(r, 1500));
    await route.fulfill({ response: res, json: { ...h, redactTerms: ["BLUEFINCH", "Bluefinch Retail"] } });
  });
  await page.goto(`/#/runs/${runId}`);
  await expect(page.getByText("Masking test").first()).toBeVisible({ timeout: 15_000 });
  const body = page.locator("body");
  await expect(body).toContainText("<org-id>@AdobeOrg");
  await expect(body).toContainText("<redacted>-42");
  await expect(body).toContainText("for <redacted> now");
  expect(await page.evaluate(() => (window as unknown as { __leaks: string[] }).__leaks)).toEqual([]);
  await page.keyboard.press("m");
  await expect(body).toContainText(FAKE_ORG);
  await expect(body).toContainText("BLUEFINCH-42");
});

test("a run left waiting by another process (a terminal, or a crash) does not block starting a new one", async ({ page }) => {
  mkdirSync(RUNS_DIR, { recursive: true });
  const runId = `run-e2e-orphan-${Date.now()}`;
  const t0 = Date.now();
  const ev = (i: number, body: Record<string, unknown>) => JSON.stringify({ ...body, v: 1, runId, seq: i, ts: new Date(t0 + i * 1000).toISOString() });
  writeFileSync(
    resolve(RUNS_DIR, `${runId}.jsonl`),
    [
      ev(0, { type: "run.started", request: { goal: "Orphaned run", trigger: { kind: "cli" }, coworker: "mock", coworkerActions: "allow" }, app: { name: "t", version: "0" }, environment: {} }),
      ev(1, { type: "run.status", status: "waiting", phase: "waiting on a person" }),
    ].join("\n") + "\n",
  );
  await expect.poll(async () => (await page.request.get(`/api/runs/${runId}`)).status(), { timeout: 15_000 }).toBe(200);
  await page.goto("/");
  // Orphans from earlier suite runs stay in the folder (shown as interrupted): find this one by id.
  await expect(page.locator(`.runrow[href="#/runs/${runId}"]`)).toContainText("Orphaned run");
  await page.getByText("MKT-101", { exact: true }).click();
  const start = page.getByRole("button", { name: "Start the run" });
  if (await hasClaudeToken(page)) await expect(start).toBeEnabled();
  await expect(page.getByText("A run is active.")).toHaveCount(0);
});

test("a run followed read-only shows Coworker's prompt but offers no replies, and never the agent's options", async ({ page }) => {
  mkdirSync(RUNS_DIR, { recursive: true });
  const runId = `run-e2e-relay-${Date.now()}`;
  const t0 = Date.now();
  const ev = (i: number, body: Record<string, unknown>) => JSON.stringify({ ...body, v: 1, runId, seq: i, ts: new Date(t0 + i * 1000).toISOString() });
  writeFileSync(
    resolve(RUNS_DIR, `${runId}.jsonl`),
    [
      ev(0, { type: "run.started", request: { goal: "Followed relay", trigger: { kind: "cli" }, coworker: "mock", coworkerActions: "allow" }, app: { name: "t", version: "0" }, environment: {} }),
      ev(1, { type: "run.status", status: "waiting", phase: "waiting on a person" }),
      ev(2, { type: "human.request", requestId: "ask-e2e-relay", question: "Rename the audience to Gold loyalty members?", kind: "coworker_relay", coworkerKind: "plan_approval", episodeId: "mock-ep-0001", options: ["Agent-written yes"] }),
    ].join("\n") + "\n",
  );
  await expect.poll(async () => (await page.request.get(`/api/runs/${runId}`)).status(), { timeout: 15_000 }).toBe(200);
  await page.goto(`/#/runs/${runId}`);
  const card = page.locator(".ask-card.relay");
  await expect(card.getByText("Rename the audience to Gold loyalty members?")).toBeVisible();
  await expect(page.getByText("This run was started in the terminal: answer there.")).toBeVisible();
  await expect(card.locator(".quick button")).toHaveCount(0);
  await expect(card.locator("textarea")).toHaveCount(0);
  await expect(page.getByText("Agent-written yes")).toHaveCount(0);
});

test("presenter mode and theme follow the keyboard", async ({ page }) => {
  await page.goto("/#/runs/replay-campaign-brief");
  await expect(page.locator(".now")).toBeVisible();
  await page.keyboard.press("p");
  await expect(page.locator("body")).toHaveClass(/presenter/);
  await expect(page.locator(".back")).toBeHidden();
  await page.keyboard.press("t");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.keyboard.press("Escape");
  await expect(page.locator("body")).not.toHaveClass(/presenter/);
});

test("narrow screens: no sideways scrolling, with and without tokens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const noOverflow = async (label: string) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, label).toBeLessThanOrEqual(1);
  };
  for (const url of ["/", "/#/runs/replay-create-audience", "/#/runs/replay-create-audience/trace"]) {
    await page.goto(url);
    await page.waitForTimeout(500);
    await noOverflow(url);
  }
  // A fresh clone has no tokens: the setup card then shows long words (variable names, commands).
  await page.route("**/api/health", async (route) => {
    const res = await route.fetch();
    const h = await res.json();
    await route.fulfill({ response: res, json: { ...h, claudeToken: { ...h.claudeToken, set: false }, coworker: { ...h.coworker, live: { ...h.coworker.live, signedIn: false } } } });
  });
  await page.goto("/");
  await expect(page.getByText("Paste CLAUDE_CODE_OAUTH_TOKEN into .env")).toBeVisible();
  await noOverflow("/ without tokens");
});

test("a live mock run: approval, Coworker's plan relayed to a person, outcome, checks", async ({ page }) => {
  await page.goto("/");
  test.skip(!(await hasClaudeToken(page)), "needs a Claude token");
  await page.getByText("MKT-105", { exact: true }).click();
  await page.locator("select").first().selectOption("ask");
  await page.getByRole("button", { name: "Start the run" }).click();
  await expect(page).toHaveURL(/#\/runs\/run-/);
  // 1. Approve the first Coworker turn.
  await expect(page.getByRole("button", { name: "Approve this call" })).toBeVisible({ timeout: 120_000 });
  await expect(page).toHaveTitle(/Needs you/);
  await page.getByRole("button", { name: "Approve this call" }).click();
  // 2. Coworker asks to approve its plan: the person answers through the relay card.
  await expect(page.getByText("Coworker wants you to approve a plan").first()).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText("relayed by Claude, word for word")).toBeVisible();
  await page.locator(".quick").getByRole("button", { name: "approve" }).click();
  // 3. The run finishes with an outcome.
  await expect(page.locator(".now.finished")).toBeVisible({ timeout: 180_000 });
  await expect(page.getByText("Outcome").first()).toBeVisible();
  await page.getByRole("link", { name: /^Coworker/ }).click();
  await expect(page.getByText("This is your reply to Coworker, sent word for word.")).toBeVisible();
  await page.getByRole("link", { name: /^Trace/ }).click();
  await expect(page.locator(".checks li.bad")).toHaveCount(0);
});

test("a mock brief: Coworker's questions answered in the form, and that exact text sent", async ({ page }) => {
  await page.goto("/");
  test.skip(!(await hasClaudeToken(page)), "needs a Claude token");
  await page.getByText("MKT-102", { exact: true }).click();
  await page.getByRole("button", { name: "Start the run" }).click();
  const form = page.locator(".q-form");
  await expect(form).toBeVisible({ timeout: 120_000 });
  await expect(page.locator(".ask-card.relay").getByText("I can draft the brief once I know who it is for and where it runs.")).toBeVisible();
  await form.getByRole("button", { name: "Lapsed trail runners (90 days)" }).click();
  await form.getByRole("button", { name: "email", exact: true }).click();
  await form.getByRole("button", { name: "web", exact: true }).click();
  await expect(form.locator(".q-preview pre")).toHaveText("Audience: Lapsed trail runners (90 days)\nChannels: email, web");
  await form.getByRole("button", { name: "Send to Coworker" }).click();
  await expect(page.locator(".now.finished")).toBeVisible({ timeout: 180_000 });
  await page.getByRole("link", { name: /^Coworker/ }).click();
  await expect(page.getByText("This is your reply to Coworker, sent word for word.")).toBeVisible();
  await expect(page.locator(".cw-card blockquote").nth(1)).toHaveText("Audience: Lapsed trail runners (90 days)\nChannels: email, web");
  await page.getByRole("link", { name: /^Trace/ }).click();
  await expect(page.locator(".checks li.bad")).toHaveCount(0);
});

test("a mock AEM Assets collection: Coworker's plan is the only approval, the card offers only the app's replies, and a plain Approve runs it", async ({ page }) => {
  await page.goto("/");
  test.skip(!(await hasClaudeToken(page)), "needs a Claude token");
  await page.getByText("MKT-106", { exact: true }).click();
  await page.getByRole("button", { name: "Start the run" }).click();
  await expect(page).toHaveURL(/#\/runs\/run-/);
  const relay = page.locator(".ask-card.relay");
  const own = page.locator(".ask-card:not(.relay)").filter({ hasText: "has a question for you" });
  await expect(relay.or(own).first()).toBeVisible({ timeout: 120_000 });
  // The work item says "show me the plan": that is Coworker's plan, so the agent must not ask first.
  await expect(own, "the agent did not ask the person to approve the change itself").toHaveCount(0);
  await expect(relay.getByText("Coworker wants you to approve a plan")).toBeVisible();
  await expect(relay.getByText("Trail Season spring review (Coworker demo)").first()).toBeVisible();
  // Only the app's replies, never options the agent wrote.
  await expect(relay.locator(".quick button")).toHaveText(["Approve.", "No, do not run it."]);
  await expect(relay.getByText(/A plain "Approve\." runs the plan/)).toBeVisible();
  await relay.locator(".quick").getByRole("button", { name: "Approve.", exact: true }).click();
  await expect(page.locator(".now.finished")).toBeVisible({ timeout: 180_000 });
  await page.getByRole("link", { name: /^Coworker/ }).click();
  await expect(page.getByText("Collection created").first()).toBeVisible();
  await expect(page.locator(".cw-card blockquote").nth(1)).toHaveText("Approve.");
  await page.getByRole("link", { name: /^Trace/ }).click();
  await expect(page.locator(".checks li.bad")).toHaveCount(0);
});

test("stop a live mock run", async ({ page }) => {
  await page.goto("/");
  test.skip(!(await hasClaudeToken(page)), "needs a Claude token");
  await page.getByText("MKT-104", { exact: true }).click();
  await page.getByRole("button", { name: "Start the run" }).click();
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(4000);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.locator(".pill.st-stopped").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: "Approve this call" })).toHaveCount(0);
  await expect(page.locator(".spinner")).toHaveCount(0);
});

test("a run started in the terminal shows up live, read-only", async ({ page }) => {
  await page.goto("/");
  test.skip(!(await hasClaudeToken(page)), "needs a Claude token");
  // Runs from earlier e2e runs stay in the folder, so find this test's run by its id, not its title.
  const runIds = async () => ((await (await page.request.get("/api/runs")).json()) as Array<{ runId: string }>).map((r) => r.runId);
  const before = new Set(await runIds());
  // node --import tsx rather than npx, so this also starts on Windows without a shell.
  const cli = spawn(process.execPath, ["--import", "tsx", "src/server/cli.ts", "--sample", "brand-assets", "--coworker", "mock", "--quiet"], {
    env: { ...process.env, ORCH_RUNS_DIR: RUNS_DIR, MOCK_LATENCY: "0.5" },
    stdio: "ignore",
  });
  try {
    let runId = "";
    await expect.poll(async () => (runId = (await runIds()).find((id) => !before.has(id)) ?? ""), { timeout: 60_000 }).not.toBe("");
    // The home page lists it without a reload.
    const row = page.locator(`a.runrow[href="#/runs/${runId}"]`);
    await expect(row).toBeVisible({ timeout: 30_000 });
    await expect(row).toContainText("Find approved hero imagery for the spring landing page");
    await row.click();
    await expect(page.getByText("running in the terminal")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0);
    await expect(page.locator(".now.finished")).toBeVisible({ timeout: 180_000 });
    await expect(page.getByText("running in the terminal")).toHaveCount(0);
  } finally {
    cli.kill();
  }
});

test("the console at 1440 x 900 and 1920 x 1080, dark and light: no text overlaps, is cut off or runs off the page", async ({ page }) => {
  const pages = (run: string) => ["/", `/#/runs/${run}`, `/#/runs/${run}/coworker`, `/#/runs/${run}/trace`, `/#/runs/${run}/report`];
  for (const theme of ["dark", "light"]) {
    await freshPrefs(page, { theme });
    for (const size of [
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(size);
      for (const url of [...pages("replay-twin-launch-readiness"), ...pages("replay-assets-collection").slice(1)]) {
        await page.goto(url);
        await expect(page.locator("main")).not.toContainText("Loading", { timeout: 15_000 });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(250);
        // The console is the operator's screen, not the stage: its floor is smaller.
        const findings = await auditLayout(page, { floor: 11, capsFloor: 10 });
        expect(findings, `${theme} ${size.width} ${url}`).toEqual([]);
      }
    }
  }
});
