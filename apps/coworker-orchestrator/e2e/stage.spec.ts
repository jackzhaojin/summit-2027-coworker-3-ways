import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { auditLayout } from "./layout.js";

/**
 * The digital twin stage (pattern 2), in a real browser against a real server.
 *
 * What is expected is computed from the campaign data file with the approvals server's own rules
 * (restated here, apart from the app), never by naming a campaign, so a data edit never breaks
 * these tests. The recorded twin run ships in fixtures/replays; the live test starts a real agent
 * run against the mock Coworker and skips without a Claude token.
 * Captures of every beat go to .playwright-cli/e2e-stage/ for a person to look at.
 */
const SHOTS = resolve(".playwright-cli/e2e-stage");
const RUNS_DIR = resolve(".playwright-cli/e2e-runs");
const FIXTURE = "replay-twin-launch-readiness";
const BEATS = ["signal", "plan", "ask", "approve", "answer", "learn", "done"] as const;

interface Raw {
  id: string;
  name: string;
  status: string;
  launchDate: string;
  owner: { name: string; role: string };
  approvals: Array<{ decision: string; approver: { name: string; role: string } }>;
  assets: Array<{ status: string }>;
  blockers: Array<{ owner: string }>;
}
const DATA = JSON.parse(readFileSync(resolve("../../mcp-servers/campaign-approvals/data/campaigns.json"), "utf8")) as { campaigns: Raw[] };
/** What each campaign is, by the approvals server's rules. */
const truth = (c: Raw) =>
  c.status === "approved"
    ? c.approvals.every((a) => a.decision === "approved") && c.blockers.length === 0 && c.assets.every((a) => a.status === "approved")
      ? "ready"
      : "blocked"
    : ({ in_review: "review", changes_requested: "changes", draft: "draft", live: "live" } as Record<string, string>)[c.status]!;
const EXPECTED = Object.fromEntries(DATA.campaigns.map((c) => [c.id, truth(c)]));
const READY = DATA.campaigns.filter((c) => truth(c) === "ready");

async function freshPrefs(page: Page, prefs: Record<string, unknown> = {}) {
  await page.addInitScript((p) => localStorage.setItem("agent-coworker-prefs-v2", JSON.stringify({ presenter: false, theme: "dark", mask: true, ...p })), prefs);
}

async function openStage(page: Page, runId: string, query = "") {
  await page.goto(`/#/stage/${runId}${query ? `?${query}` : ""}`);
  await expect(page.locator('.st-viewport[data-ready="1"]')).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => document.fonts.ready);
}

async function hasClaudeToken(page: Page): Promise<boolean> {
  const h = await (await page.request.get("/api/health")).json();
  return !!h.claudeToken?.set;
}

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/ERR_CONNECTION_REFUSED|favicon/.test(m.text()) && errors.push(m.text()));
  await freshPrefs(page);
});
test.afterEach(async ({ request }) => {
  expect(errors, "no errors in the page").toEqual([]);
  const runs = (await (await request.get("/api/runs")).json()) as Array<{ runId: string; status: string }>;
  for (const r of runs) if (["starting", "running", "waiting"].includes(r.status)) await request.post(`/api/runs/${r.runId}/stop`, { data: {} });
});

test("the twin's memory is calendar, people and playbooks, with no approval status in it", async ({ request }) => {
  const twin = await (await request.get("/api/twin")).json();
  expect(twin.calendar).toHaveLength(DATA.campaigns.length);
  for (const c of twin.calendar) expect(Object.keys(c).sort()).toEqual(["id", "launchDate", "name"]);
  for (const p of twin.people) expect(Object.keys(p).sort()).toEqual(["name", "role"]);
  // Everyone who owns or approves a campaign is a person the twin knows.
  const known = new Set(twin.people.map((p: { name: string }) => p.name));
  for (const c of DATA.campaigns) {
    expect(known.has(c.owner.name)).toBe(true);
    for (const a of c.approvals) expect(known.has(a.approver.name)).toBe(true);
  }
  const text = JSON.stringify({ calendar: twin.calendar, people: twin.people });
  for (const word of ["approved", "in_review", "changes_requested", "pending", "blocker", "decision"]) expect(text).not.toContain(word);
  expect(twin.playbooks.length).toBeGreaterThan(0);
});

test("a recorded twin run plays its beats in order, each held long enough to read", async ({ page }) => {
  await openStage(page, FIXTURE, "speed=2");
  await expect(page.getByTestId("badge")).toHaveText(/Replay/i);
  await expect(page.locator(".st-badge.mock")).toBeVisible();
  const seen: Array<{ beat: string; at: number }> = [];
  const t0 = Date.now();
  await expect
    .poll(
      async () => {
        const beat = (await page.locator(".st-viewport").getAttribute("data-beat")) ?? "";
        if (seen.at(-1)?.beat !== beat) seen.push({ beat, at: Date.now() - t0 });
        return beat;
      },
      { timeout: 90_000, intervals: [100] },
    )
    .toBe("done");
  const order = seen.map((s) => BEATS.indexOf(s.beat as (typeof BEATS)[number]));
  expect(order).toEqual([...order].sort((a, b) => a - b));
  for (const b of ["signal", "plan", "ask", "answer", "learn", "done"]) expect(seen.map((s) => s.beat)).toContain(b);
  // Every beat but the last stays on screen at least 1.5 s at 2x (the hold is 3.4 s at 1x).
  for (let i = 0; i + 1 < seen.length; i++) expect(seen[i + 1]!.at - seen[i]!.at, `${seen[i]!.beat} held`).toBeGreaterThan(1500);
});

test("before Coworker answers nothing is coloured; after, every campaign is coloured as the data says", async ({ page }) => {
  for (const beat of ["signal", "plan", "ask"]) {
    await openStage(page, FIXTURE, `beat=${beat}`);
    await expect(page.locator(".st-viewport")).toHaveAttribute("data-beat", beat);
    const statuses = await page.locator(".tw-camp").evaluateAll((els) => els.map((e) => e.getAttribute("data-status")));
    expect(statuses, `${beat}: uncoloured`).toEqual(statuses.map(() => ""));
    await expect(page.locator(".tw-person.lit")).toHaveCount(0);
    await expect(page.getByTestId("answer")).toHaveCount(0);
  }
  await openStage(page, FIXTURE, "beat=answer");
  const read = Object.fromEntries(await page.locator(".tw-camp").evaluateAll((els) => els.map((e) => [e.getAttribute("data-id"), e.getAttribute("data-status")])));
  expect(read).toEqual(EXPECTED);
  const answer = page.getByTestId("answer");
  await expect(answer).toContainText(`${READY.length} of ${DATA.campaigns.length} campaigns`);
  for (const c of READY.slice(0, 3)) await expect(answer.locator(`.tw-row[data-id="${c.id}"]`)).toContainText(c.name);
  // The ready campaigns' names are drawn on the calendar.
  for (const c of READY) await expect(page.locator(`.tw-camp[data-id="${c.id}"] .tw-name`)).toHaveText(c.name);
  // Only people Coworker's answer names are lit, and some are.
  const lit = await page.locator(".tw-person.lit .tw-pname").allTextContents();
  expect(lit.length).toBeGreaterThan(0);
  const said = await page.evaluate(async () => {
    const r = await (await fetch("/api/runs/replay-twin-launch-readiness")).json();
    return r.events.filter((e: { type: string }) => e.type === "coworker.turn").map((e: { answer: string }) => e.answer).join("\n");
  });
  for (const name of lit) expect(said).toContain(name);
});

test("the stage says only what the run did: mock, policy, the launch countdown from the data", async ({ page }) => {
  await openStage(page, FIXTURE, "beat=done");
  await expect(page.locator(".tw-cw .st-chip.gold")).toHaveText("mock");
  await expect(page.getByTestId("ask")).toContainText("Allowed by this run's policy");
  await expect(page.getByTestId("ask")).not.toContainText("A person approved");
  await expect(page.getByTestId("answer")).toContainText("A mock Coworker answered: there is no chat to open.");
  await expect(page.locator(".tw-open")).toHaveCount(0);
  // The countdown: the work item's campaign, days from the run's start (US Eastern) to its launch.
  const run = await (await page.request.get(`/api/runs/${FIXTURE}`)).json();
  const started = run.events.find((e: { type: string }) => e.type === "run.started");
  const ref = started.request.trigger.ref as string;
  const c = DATA.campaigns.find((x) => x.id === ref)!;
  const day = new Date(started.ts).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const days = Math.round((Date.parse(`${c.launchDate}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000);
  await expect(page.locator(".tw-signal")).toHaveText(new RegExp(`Signal · in ${days} days`, "i"));
  await expect(page.locator(`.tw-camp[data-id="${ref}"] .tw-name`)).toHaveText(c.name);
  await expect(page.locator(".tw-pbname").first()).toContainText(ref);
});

test("the bridge carries the ask tool's name from the recording, from the first beat on", async ({ page }) => {
  // The recording is from before Adobe renamed the tool; new runs say ask_coworker (see the count test).
  for (const beat of ["signal", "ask", "done"]) {
    await openStage(page, FIXTURE, `beat=${beat}`);
    await expect(page.locator(".tw-tool"), beat).toHaveText("ask_aep_agent");
  }
});

test("pausing at a beat is the same every time", async ({ page }) => {
  const once = async () => {
    await openStage(page, FIXTURE, "beat=learn");
    return {
      shown: await page.locator(".st-viewport").getAttribute("data-shown"),
      say: await page.getByTestId("say").textContent(),
    };
  };
  const a = await once();
  await page.reload();
  const b = await once();
  expect(b).toEqual(a);
  expect(a.say).toMatch(/^The twin remembers:/);
});

test("keys and controls: space, arrows, restart; the strip shows only when the mouse moves", async ({ page }) => {
  await openStage(page, FIXTURE, "beat=ask");
  const controls = page.locator(".st-controls");
  await expect(controls).toHaveCSS("opacity", "0");
  await page.mouse.move(400, 400);
  await page.mouse.move(420, 420);
  await expect(controls).toHaveCSS("opacity", "1");
  await expect(controls).toHaveCSS("opacity", "0", { timeout: 6000 });
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".st-viewport")).not.toHaveAttribute("data-beat", "ask");
  const after = await page.locator(".st-viewport").getAttribute("data-beat");
  expect(BEATS.indexOf(after as (typeof BEATS)[number])).toBeGreaterThan(BEATS.indexOf("ask"));
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".st-viewport")).toHaveAttribute("data-beat", "ask");
  await page.keyboard.press("r");
  await expect(page.locator(".st-viewport")).toHaveAttribute("data-beat", "signal");
  await page.keyboard.press(" ");
  const shown = await page.locator(".st-viewport").getAttribute("data-shown");
  await page.waitForTimeout(1500);
  await expect(page.locator(".st-viewport")).toHaveAttribute("data-shown", shown!);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(new RegExp(`#/runs/${FIXTURE}$`));
});

for (const size of [
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
]) {
  test(`every beat at ${size.width} x ${size.height}: nothing overlaps, nothing is cut off, nothing is under the type floor`, async ({ page }) => {
    mkdirSync(SHOTS, { recursive: true });
    await page.setViewportSize(size);
    for (const beat of BEATS) {
      await openStage(page, FIXTURE, `beat=${beat}`);
      await page.waitForTimeout(300);
      // The canvas always fits the window whole.
      const box = (await page.locator(".st-canvas").boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.y).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height + 1);
      // It fills one dimension and is centred in the other.
      expect(Math.min(Math.abs(box.width - size.width), Math.abs(box.height - size.height))).toBeLessThan(2);
      expect(Math.abs(box.x - (size.width - box.width) / 2)).toBeLessThan(2);
      expect(Math.abs(box.y - (size.height - box.height) / 2)).toBeLessThan(2);
      const findings = await auditLayout(page, { root: ".st-canvas", floor: 16, capsFloor: 14, ignore: [".st-controls"] });
      expect(findings, `${beat} at ${size.width}`).toEqual([]);
      await page.screenshot({ path: `${SHOTS}/${size.width}-${beat}.png` });
    }
  });
}

test("every run the server has opens on the stage without an error or a layout fault", async ({ page }) => {
  const runs = (await (await page.request.get("/api/runs")).json()) as Array<{ runId: string; status: string }>;
  expect(runs.length).toBeGreaterThan(0);
  for (const r of runs.filter((x) => !["starting", "running", "waiting"].includes(x.status))) {
    for (const beat of ["answer", "done"]) {
      await openStage(page, r.runId, `beat=${beat}`);
      const findings = await auditLayout(page, { root: ".st-canvas", floor: 16, capsFloor: 14, ignore: [".st-controls"] });
      expect(findings, `${r.runId} at ${beat}`).toEqual([]);
      // The pattern line in the bar is read whole, even with the mock badge beside it.
      const cut = await page.locator(".st-pattern").evaluate((e) => e.scrollWidth - e.clientWidth);
      expect(cut, `${r.runId}: the pattern line is cut`).toBeLessThanOrEqual(1);
    }
  }
});

test("a person's reply that the twin passes on is labelled as one, not as the twin's question", async ({ page }) => {
  for (const runId of ["replay-assets-collection", "replay-campaign-brief"]) {
    const run = await (await page.request.get(`/api/runs/${runId}`)).json();
    const turns = run.events.filter((e: { type: string }) => e.type === "coworker.turn");
    test.skip(!turns.some((t: { relayed?: boolean }) => t.relayed), `${runId} relays no reply`);
    await openStage(page, runId, "beat=answer");
    const last = turns[turns.length - 1] as { relayed?: boolean };
    await expect(page.getByTestId("ask").locator(".st-label span").first()).toHaveText(last.relayed ? "A person's reply, passed on" : "The twin asked");
  }
});

test("every real Coworker answer recorded on this machine reads as the data file says (skips in a fresh clone)", async ({ page }) => {
  // Live run logs stay out of git; copy the ones whose answer covers today's whole calendar,
  // recorded since the data file last changed, into this server's run folder.
  const local = resolve(".runs");
  const since = Date.parse((JSON.parse(readFileSync(resolve("../../mcp-servers/campaign-approvals/data/campaigns.json"), "utf8")) as { updatedAt: string }).updatedAt);
  const picked: string[] = [];
  if (existsSync(local)) {
    mkdirSync(RUNS_DIR, { recursive: true });
    for (const f of readdirSync(local).filter((x) => x.endsWith(".jsonl"))) {
      const lines = readFileSync(join(local, f), "utf8").split("\n").filter(Boolean);
      const turns = lines.map((l) => JSON.parse(l)).filter((e) => e.type === "coworker.turn" && !e.mock && Date.parse(e.ts) > since);
      if (!turns.some((t) => DATA.campaigns.every((c) => t.answer.includes(c.id)))) continue;
      copyFileSync(join(local, f), join(RUNS_DIR, f));
      picked.push(f.replace(/\.jsonl$/, ""));
    }
  }
  test.skip(!picked.length, "no recorded live Coworker answer on this machine");
  for (const runId of picked) {
    await expect.poll(async () => (await page.request.get(`/api/runs/${runId}`)).status(), { timeout: 15_000 }).toBe(200);
    await openStage(page, runId, "beat=done");
    const read = Object.fromEntries(await page.locator(".tw-camp").evaluateAll((els) => els.map((e) => [e.getAttribute("data-id"), e.getAttribute("data-status")])));
    expect(read, runId).toEqual(EXPECTED);
  }
});

test("every recorded run, stepped beat by beat: each stop has no page error and no layout fault", async ({ page }) => {
  const runs = (await (await page.request.get("/api/runs")).json()) as Array<{ runId: string; fixture?: boolean }>;
  const fixtures = runs.filter((r) => r.fixture).map((r) => r.runId);
  expect(fixtures.length).toBeGreaterThan(3);
  let stops = 0;
  const seen = new Set<string>();
  for (const runId of fixtures) {
    await openStage(page, runId, "beat=signal");
    const total = Number(await page.locator(".st-viewport").getAttribute("data-total"));
    for (let i = 0; i < 40; i++) {
      const findings = await auditLayout(page, { root: ".st-canvas", floor: 16, capsFloor: 14, ignore: [".st-controls"] });
      const say = (await page.getByTestId("say").textContent()) ?? "";
      expect(findings, `${runId}: "${say}"`).toEqual([]);
      const label = page.locator(".tw-answer .st-label span").first();
      if (await label.count()) seen.add((await label.textContent()) ?? "");
      stops++;
      if (Number(await page.locator(".st-viewport").getAttribute("data-shown")) >= total) break;
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(150);
    }
    expect(Number(await page.locator(".st-viewport").getAttribute("data-shown")), `${runId} reached its end`).toBe(total);
  }
  expect(stops).toBeGreaterThan(fixtures.length * 4);
  // The recordings include a Coworker question for a person: its card was drawn and audited.
  expect([...seen]).toContain("Coworker asks a person");
});

test("the reading is checked against Coworker's own count: a mismatch colours nothing", async ({ page }) => {
  mkdirSync(RUNS_DIR, { recursive: true });
  const runId = `run-e2e-count-${Date.now()}`;
  const t0 = Date.now() - 60_000;
  const ready = DATA.campaigns.filter((c) => truth(c) === "ready");
  const rest = DATA.campaigns.filter((c) => truth(c) !== "ready");
  const words: Record<string, string> = { live: "Live", draft: "Draft", review: "In review", changes: "Changes requested", blocked: "Approved, not ready" };
  // Coworker's heading claims one more ready campaign than its rows show.
  const answer =
    `# Approved and ready to launch (${ready.length + 1})\n\n| Campaign | ID |\n|---|---|\n` +
    ready.map((c) => `| ${c.name} | ${c.id} |`).join("\n") +
    `\n\n# Everything else\n\n| Campaign | ID | Status |\n|---|---|---|\n` +
    rest.map((c) => `| ${c.name} | ${c.id} | ${words[truth(c)]} |`).join("\n");
  const ev = (i: number, body: Record<string, unknown>) => JSON.stringify({ ...body, v: 1, runId, seq: i, ts: new Date(t0 + i * 1000).toISOString() });
  writeFileSync(
    join(RUNS_DIR, `${runId}.jsonl`),
    [
      ev(0, { type: "run.started", request: { goal: "Count check", trigger: { kind: "manual" }, coworker: "mock", coworkerActions: "allow" }, app: { name: "t", version: "0" }, environment: {} }),
      ev(1, { type: "tool.call", callId: "c1", fq: "mcp__coworker__ask_coworker", server: "coworker", tool: "ask_coworker", category: "coworker", input: { message: "Which campaigns are ready?" } }),
      ev(2, { type: "permission.decision", callId: "c1", tool: "ask_coworker", decision: "allow", by: "policy" }),
      ev(3, { type: "coworker.turn", callId: "c1", message: "Which campaigns are ready?", continuing: false, turn: { status: "completed", response: answer }, notes: [], answer, mock: true }),
      ev(4, { type: "run.finished", status: "completed", ok: true, durationMs: 4000 }),
    ].join("\n") + "\n",
  );
  await expect.poll(async () => (await page.request.get(`/api/runs/${runId}`)).status(), { timeout: 15_000 }).toBe(200);
  await openStage(page, runId, "beat=done");
  await expect(page.locator(".tw-tool")).toHaveText("ask_coworker");
  const statuses = await page.locator(".tw-camp").evaluateAll((els) => els.map((e) => e.getAttribute("data-status")));
  expect(statuses).toEqual(statuses.map(() => ""));
  await expect(page.getByTestId("answer").locator("h3")).toHaveText(`Approved and ready to launch (${ready.length + 1})`);
});

test("a run that names no campaign leaves the playbook still", async ({ page }) => {
  const runs = (await (await page.request.get("/api/runs")).json()) as Array<{ runId: string; fixture?: boolean; trigger: { ref?: string } }>;
  const ids = new Set(DATA.campaigns.map((c) => c.id));
  const other = runs.find((r) => r.fixture && !(r.trigger.ref && ids.has(r.trigger.ref)));
  expect(other, "a recorded run that is not about a campaign").toBeTruthy();
  await openStage(page, other!.runId, "beat=done");
  await expect(page.locator(".tw-pbname").first()).not.toContainText("·");
  await expect(page.locator('.tw-step[data-step="gate"]')).toHaveClass(/\btodo\b/);
  await expect(page.locator(".tw-playbook.active")).toHaveCount(0);
});

test("masking holds on the stage: the mask gate runs before any run data shows", async ({ page }) => {
  await page.route("**/api/health", async (route) => {
    const res = await route.fetch();
    const h = await res.json();
    await new Promise((r) => setTimeout(r, 1200));
    await route.fulfill({ response: res, json: { ...h, redactTerms: ["Winter Layering"] } });
  });
  await page.addInitScript(() => {
    const w = window as unknown as { __leaks: string[] };
    w.__leaks = [];
    new MutationObserver(() => {
      if ((document.body?.innerText ?? "").includes("Winter Layering Sale launches") && !w.__leaks.length) w.__leaks.push("leak");
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await openStage(page, FIXTURE, "beat=signal");
  await expect(page.getByTestId("say")).toContainText("<redacted> Sale launches");
  expect(await page.evaluate(() => (window as unknown as { __leaks: string[] }).__leaks)).toEqual([]);
});

test("a live mock run on the stage: followed live, waits for a person, then stays at its end", async ({ page }) => {
  await page.goto("/");
  test.skip(!(await hasClaudeToken(page)), "needs a Claude token");
  const sample = (await (await page.request.get("/api/samples")).json()).find((s: { trigger: { source?: string } }) => s.trigger.source === "twin:calendar");
  const { runId } = await (
    await page.request.post("/api/runs", { data: { goal: sample.goal, context: sample.context, trigger: sample.trigger, coworker: "mock", coworkerActions: "ask" } })
  ).json();
  await openStage(page, runId);
  await expect(page.getByTestId("badge")).toHaveText(/Live/i);
  await expect(page.getByTestId("ask")).toContainText("Waiting for a person to approve the call", { timeout: 120_000 });
  await expect(page.locator(".st-viewport")).toHaveAttribute("data-beat", "approve");
  await expect(page.locator(".st-cw-tile.idle")).toBeVisible();
  // A person approves in the dashboard (here, through its API).
  const run = await (await page.request.get(`/api/runs/${runId}`)).json();
  const req = run.events.find((e: { type: string }) => e.type === "permission.request");
  await page.request.post(`/api/runs/${runId}/decisions/${req.requestId}`, { data: { decision: "allow" } });
  await expect(page.getByTestId("ask")).toContainText("A person approved this call before it left", { timeout: 30_000 });
  await expect(page.locator(".st-viewport")).toHaveAttribute("data-beat", "done", { timeout: 180_000 });
  await expect(page.getByTestId("badge")).toHaveText(/Finished/i);
  // Finished while watched: it stays at the end, it does not start over.
  await page.waitForTimeout(2000);
  await expect(page.locator(".st-viewport")).toHaveAttribute("data-beat", "done");
  const read = Object.fromEntries(await page.locator(".tw-camp").evaluateAll((els) => els.map((e) => [e.getAttribute("data-id"), e.getAttribute("data-status")])));
  expect(read).toEqual(EXPECTED);
});

test("a page check on the stage: one yes or no step, read from Coworker's opening words, and only its campaign is held back", async ({ page }) => {
  await page.goto("/");
  test.skip(!(await hasClaudeToken(page)), "needs a Claude token");
  const sample = (await (await page.request.get("/api/samples")).json()).find((s: { trigger: { source?: string } }) => s.trigger.source === "twin:pages");
  // Started the way a person does it, from the home page.
  await page.locator("button.ticket", { hasText: sample.goal }).click();
  await page.getByRole("button", { name: /Start the run/ }).click();
  await page.waitForURL(/#\/runs\//);
  await openStage(page, page.url().split("/").pop()!);
  await expect(page.locator(".st-viewport")).toHaveAttribute("data-beat", "done", { timeout: 180_000 });
  // The step this work item is about is marked as not done, and no other step is.
  await expect(page.locator('[data-step="gate"]')).toHaveClass(/blocked/);
  await expect(page.locator('[data-step="gate"]')).toContainText("Pages published");
  await expect(page.locator(".tw-step.done")).toHaveCount(0);
  await expect(page.getByTestId("answer").locator("h3")).toHaveText(/^No\b/);
  // Coworker spoke about one campaign, so one is coloured.
  const read = await page.locator(".tw-camp").evaluateAll((els) => els.filter((e) => e.getAttribute("data-status")).map((e) => `${e.getAttribute("data-id")} ${e.getAttribute("data-status")}`));
  expect(read).toEqual([`${sample.trigger.ref} blocked`]);
});
