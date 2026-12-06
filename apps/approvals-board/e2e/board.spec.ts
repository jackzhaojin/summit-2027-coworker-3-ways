// The board in a real browser, at 1920 x 1080 and at 1280 x 720. Every expected value comes from
// the data file (campaigns are never named here), so a data edit does not break these tests.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  FAKE_TAIL,
  campaigns,
  CAPTURES,
  COWORKER_UA,
  coworkerExchange,
  CURL_UA,
  FAKE_NETWORK,
  fakeTail,
  isReady,
  layoutProblems,
  line,
  listed,
  sessionText,
  startBoard,
  tailEvent,
  tempDir,
  toolCall,
  watchRequests,
  type LogLine,
  type Running,
} from "./helpers.ts";

const N = campaigns.length;
let boards: Running[] = [];

test.beforeAll(() => mkdirSync(CAPTURES, { recursive: true }));
test.afterEach(async () => {
  await Promise.all(boards.map((b) => b.stop()));
  boards = [];
});

async function board(opts: Parameters<typeof startBoard>[0]) {
  const b = await startBoard(opts);
  boards.push(b);
  return b;
}

/** A board started with --replay on a file written into its temp folder. */
async function replayBoard(name: string, text: string, speed = 8) {
  const temp = tempDir();
  const file = join(temp, name);
  writeFileSync(file, text);
  return board({ temp, args: ["--replay", file, "--speed", String(speed), "--max-gap", "1"] });
}

async function expectLayoutClean(page: Page, label: string) {
  const problems = await layoutProblems(page);
  expect(problems, `${label}: ${JSON.stringify(problems, null, 1)}`).toEqual([]);
}

function expectLocalOnly(seen: { urls: string[]; errors: string[] }, b: Running) {
  const outside = seen.urls.filter((u) => !u.startsWith(b.url) && !u.startsWith("data:"));
  expect(outside, "requests to any other host").toEqual([]);
  expect(seen.errors, "page errors").toEqual([]);
}

const readyCount = listed(isReady);

test("a saved session replays to its end: REPLAY, the tool call and its arguments, the matched rows, the counters", async ({ page }) => {
  const b = await replayBoard("saved-session.jsonl", sessionText(coworkerExchange({ readyToLaunch: true })));
  const seen = watchRequests(page);
  await page.goto(b.url);
  await expect(page.locator("#canvas")).toHaveAttribute("data-replay", "done", { timeout: 20_000 });

  await expect(page.locator("#badge-text")).toHaveText("REPLAY");
  await expect(page.locator("#badge")).toHaveClass(/replay/);
  const tool = page.locator(".call.tool").first();
  await expect(tool.locator(".tool-name")).toHaveText("list_campaign_approvals");
  await expect(tool.locator(".arg")).toHaveText(["readyToLaunch: true"]);
  await expect(tool.locator(".hit")).toHaveText(`${readyCount} of ${N} campaigns match in the data file`);
  await expect(page.locator("#matrix tr.hit")).toHaveCount(readyCount);
  await expect(page.locator("#matrix-panel")).toHaveClass(/focus/);
  await expect(page.locator("#n-total")).toHaveText("4");
  await expect(page.locator("#n-coworker")).toHaveText("4");
  await expect(page.locator("#n-tools")).toHaveText("1");
  await expect(page.locator("#now-text")).toHaveText(`Coworker asked our server for campaigns that are ready to launch. ${readyCount} of ${N} campaigns match in the data file.`);
  await expect(page.locator("#beats .st-beat")).toHaveCount(4);
  await expect(page.locator("#beats .st-beat.on span")).toHaveText("Tool call");
  await expect(page.locator("#bridge-tool")).toHaveText("list_campaign_approvals");
  await expect(page.locator("#bridge-bottom")).toContainText("HTTP 200");
  // the table is the data file, by launch date
  const ids = [...campaigns].sort((a, b2) => a.launchDate.localeCompare(b2.launchDate) || a.id.localeCompare(b2.id)).map((c) => c.id);
  await expect(page.locator("#matrix tr[data-id]")).toHaveCount(N);
  expect(await page.locator("#matrix tr[data-id]").evaluateAll((rows) => rows.map((r) => r.getAttribute("data-id")))).toEqual(ids);
  // the plugin card is filled from the plugin's files
  await expect(page.locator("#plugin-tools code")).not.toHaveCount(0);
  await expect(page.locator("#plugin-skill")).not.toBeEmpty();

  await page.waitForTimeout(600);
  await expectLayoutClean(page, "1920 x 1080");
  await page.screenshot({ path: join(CAPTURES, "board-replay-end.png") });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(300);
  await expectLayoutClean(page, "1280 x 720");
  await page.screenshot({ path: join(CAPTURES, "board-replay-end-1280.png") });
  expectLocalOnly(seen, b);
});

test("a raw wrangler capture replays to its end with the same calls, and nothing from the request headers shows", async ({ page }) => {
  const status = campaigns[0]!.status;
  const lines = coworkerExchange({ status });
  const b = await replayBoard("raw-capture.jsonl", lines.map(tailEvent).join(""));
  const seen = watchRequests(page);
  await page.goto(b.url);
  await expect(page.locator("#canvas")).toHaveAttribute("data-replay", "done", { timeout: 20_000 });
  await expect(page.locator("#badge-text")).toHaveText("REPLAY");
  await expect(page.locator(".call")).toHaveCount(4);
  await expect(page.locator(".call.tool .arg")).toHaveText([`status: ${status}`]);
  await expect(page.locator("#matrix tr.hit")).toHaveCount(listed((c: { status: string }) => c.status === status));
  await expect(page.locator("#n-coworker")).toHaveText("4");
  await expect(page.locator("body")).not.toContainText("203.0.113.7");
  await expectLayoutClean(page, "raw capture at its end");
  expectLocalOnly(seen, b);
});

test("live from the tail: LIVE, calls arrive, a Coworker call lights Coworker, another client gets its own node", async ({ page }) => {
  const temp = tempDir();
  const go = (n: number) => join(temp, `go-${n}`);
  const exchange: LogLine[] = coworkerExchange({ readyToLaunch: true });
  const last = campaigns[campaigns.length - 1]!;
  const tailCmd = fakeTail(temp, [
    { waitFile: go(1), text: tailEvent(line(CURL_UA, "tools/list")) },
    ...exchange.map((l, i) => ({ waitFile: i === 0 ? go(2) : undefined, waitMs: i === 0 ? 0 : 120, text: tailEvent(l) })),
    { waitFile: go(3), text: tailEvent(toolCall(CURL_UA, "get_campaign_approval", { campaign: last.id })) },
  ]);
  const b = await board({ temp, env: { BOARD_TAIL_CMD: tailCmd } });
  const seen = watchRequests(page);
  await page.goto(b.url);

  await expect(page.locator("#badge-text")).toHaveText("LIVE");
  await expect(page.locator("#badge")).toHaveClass(/live/);
  await expect(page.locator("#notice")).toContainText("Waiting for MCP requests");
  await expect(page.locator("#now-text")).toContainText("Waiting for MCP requests");
  await expect(page.locator("#cw-tile")).toHaveClass(/idle/);
  await expectLayoutClean(page, "live, before any call");

  // a client that is not Coworker
  writeFileSync(go(1), "");
  await expect(page.locator(".call")).toHaveCount(1);
  await expect(page.locator("#path")).toHaveAttribute("data-lead", "other");
  await expect(page.locator("#node-other")).toBeVisible();
  await expect(page.locator("#other-label")).toHaveText("curl");
  await expect(page.locator("#node-coworker")).toBeHidden();
  await expect(page.locator("#side-adobe")).toContainText("not Coworker");
  await expect(page.locator("#now-text")).toHaveText("curl listed our server's tools.");

  // Coworker's exchange
  writeFileSync(go(2), "");
  await expect(page.locator("#n-total")).toHaveText("5");
  await expect(page.locator("#path")).toHaveAttribute("data-lead", "coworker");
  await expect(page.locator("#node-coworker")).toHaveClass(/lit/);
  await expect(page.locator("#cw-tile")).not.toHaveClass(/idle/);
  await expect(page.locator("#matrix tr.hit")).toHaveCount(readyCount);
  await expect(page.locator("#n-coworker")).toHaveText("4");
  await expect(page.locator("#n-tools")).toHaveText("1");
  await expect(page.locator("#coworker-sub")).toHaveText(COWORKER_UA);
  await expect(page.locator("#now-text")).toContainText("Coworker asked our server for campaigns that are ready to launch.");
  await expect(page.locator("#beats .st-beat")).toHaveCount(4);
  await expect(page.locator("#beats")).toHaveClass(/cw/);
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(CAPTURES, "board-live-coworker.png") });
  await expectLayoutClean(page, "live, Coworker's tool call");

  // another client asks for one campaign
  writeFileSync(go(3), "");
  await expect(page.locator("#n-total")).toHaveText("6");
  await expect(page.locator("#path")).toHaveAttribute("data-lead", "other");
  await expect(page.locator("#matrix tr.hit")).toHaveCount(1);
  await expect(page.locator(`#matrix tr.hit[data-id="${last.id}"]`)).toHaveCount(1);
  await expect(page.locator("#now-text")).toHaveText(`curl asked our server for one campaign: "${last.id}". ${last.id} ${last.name}, from the data file.`);
  await expect(page.locator(".call").first().locator(".caller")).toContainText("curl");
  await expectLayoutClean(page, "live, another client");
  expectLocalOnly(seen, b);
});

test("the call list shows only whole rows, even when long arguments wrap and a font lands late", async ({ page }) => {
  const temp = tempDir();
  const longest = campaigns.reduce((a, c) => (c.name.length > a.name.length ? c : a));
  // Seen live on 2026-12-05: Coworker searched by a campaign's full name and asked for its id.
  const calls: LogLine[] = [];
  for (let i = 0; i < 4; i++) {
    calls.push(line(COWORKER_UA, "initialize"));
    calls.push(toolCall(COWORKER_UA, "get_campaign_approval", { campaign: longest.id }));
    // last, so the newest row (on top) carries the long argument
    calls.push(toolCall(COWORKER_UA, "list_campaign_approvals", { search: `${longest.name} ${longest.name}` }));
  }
  const b = await board({ temp, env: { BOARD_TAIL_CMD: fakeTail(temp, calls.map((l) => ({ waitMs: 60, text: tailEvent(l) }))) } });
  // Open the page only after every call has arrived (as a person joining a running board does):
  // the list is then filled from the snapshot before the mono font has loaded, and the font,
  // arriving later, makes the rows taller.
  await expect.poll(async () => (await (await page.request.get(`${b.url}/api/calls`)).json()).calls.length, { timeout: 15_000 }).toBe(calls.length);
  await page.goto(b.url);
  await expect(page.locator("#n-total")).toHaveText(String(calls.length));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  const fit = await page.evaluate(() => {
    const wrap = document.querySelector(".feed-wrap")!.getBoundingClientRect();
    return [...document.querySelectorAll("#feed > *")].map((c) => Math.round(c.getBoundingClientRect().bottom - wrap.bottom));
  });
  expect(fit.length).toBeGreaterThan(0);
  for (const over of fit) expect(over, "a row runs past the bottom of the list").toBeLessThanOrEqual(1);
  // A long argument wraps inside its row and is shown whole (the layout check below fails on any cut).
  await expect(page.locator(".call .arg").filter({ hasText: "search:" }).first()).toBeVisible();
  await expectLayoutClean(page, "long arguments");
});

test("a refused call and filters the board cannot repeat light no rows, and say so", async ({ page }) => {
  const lines = [toolCall(CURL_UA, "list_campaign_approvals", {}, { http: "POST 403" }), toolCall(CURL_UA, "list_campaign_approvals", { owner: "someone" })];
  const b = await replayBoard("refused.jsonl", sessionText(lines), 16);
  await page.goto(b.url);
  await expect(page.locator("#canvas")).toHaveAttribute("data-replay", "done", { timeout: 20_000 });
  await expect(page.locator(".call")).toHaveCount(2);
  await expect(page.locator(".call .http.bad")).toHaveText(["403"]);
  await expect(page.locator(".call.tool .hit.server-side")).toHaveText(["all filters applied on the server"]);
  await expect(page.locator("#matrix tr.hit")).toHaveCount(0);
  await expect(page.locator("#matrix-panel")).not.toHaveClass(/focus/);
  await expect(page.locator("#now-text")).toHaveText("curl called list_campaign_approvals on our server. Our server applied the filters itself; the board cannot repeat them.");
  await expect(page.locator("#beats .st-beat.bad")).toHaveCount(1);
  await expectLayoutClean(page, "refused and unrepeatable");
});

test("a tail that cannot start shows the setup message, without the tail's own error text", async ({ page }) => {
  const b = await board({ env: { BOARD_TAIL_CMD: [process.execPath, FAKE_TAIL, "--fail"].map((s) => `"${s}"`).join(" ") } });
  const seen = watchRequests(page);
  await page.goto(b.url);
  await expect(page.locator("#notice")).toHaveClass(/problem/);
  await expect(page.locator("#notice b")).not.toBeEmpty();
  await expect(page.locator("#badge")).not.toHaveClass(/(^|\s)live(\s|$)/);
  await expect(page.locator("body")).not.toContainText("made-up-account-marker");
  await expectLayoutClean(page, "setup message");
  await page.screenshot({ path: join(CAPTURES, "board-setup-message.png") });
  expectLocalOnly(seen, b);
});

test("network and location are masked by default, and m shows and hides them", async ({ page }) => {
  const b = await replayBoard("mask.jsonl", sessionText(coworkerExchange({ readyToLaunch: true })), 16);
  await page.goto(b.url);
  await expect(page.locator("#canvas")).toHaveAttribute("data-replay", "done", { timeout: 20_000 });
  const net = page.locator('#who .net[data-kind="network"] b');
  await expect(net).toHaveText(/^•+$/);
  await expect(page.locator('#who .net[data-kind="colo"] b')).toHaveText(/^•+$/);
  await expect(page.locator("#canvas")).not.toContainText(FAKE_NETWORK);
  await page.keyboard.press("m");
  await expect(net).toHaveText(FAKE_NETWORK);
  await page.keyboard.press("m");
  await expect(net).toHaveText(/^•+$/);
  await expect(page.locator("#canvas")).not.toContainText(FAKE_NETWORK);
});

test("the operator controls stay hidden until the mouse moves, then hide again", async ({ page }) => {
  const b = await replayBoard("controls.jsonl", sessionText(coworkerExchange({})), 16);
  await page.goto(b.url);
  await expect(page.locator("#canvas")).toHaveAttribute("data-replay", "done", { timeout: 20_000 });
  const opacity = () => page.locator("#controls").evaluate((e) => getComputedStyle(e).opacity);
  await page.waitForTimeout(400);
  expect(await opacity()).toBe("0");
  await page.mouse.move(300, 300);
  await page.mouse.move(320, 320);
  await expect.poll(opacity).toBe("1");
  await expect(page.locator("#mode-note")).toContainText("recording controls");
  await expect(page.locator("#speeds")).toBeVisible();
  await expect.poll(opacity, { timeout: 8000 }).toBe("0");
});

test("a session picked in a live board replays, then Back to live returns", async ({ page }) => {
  const temp = tempDir();
  mkdirSync(join(temp, "runs"), { recursive: true });
  writeFileSync(join(temp, "runs", "2026-01-02-184110.jsonl"), sessionText(coworkerExchange({ readyToLaunch: true })));
  const b = await board({ temp, env: { BOARD_TAIL_CMD: fakeTail(temp, []) } });
  await page.goto(b.url);
  await expect(page.locator("#badge")).toHaveClass(/live/);
  await page.mouse.move(400, 400);
  await expect(page.locator("#sessions option")).toHaveCount(2);
  await page.locator("#sessions").selectOption("2026-01-02-184110.jsonl");
  await expect(page.locator("#badge-text")).toHaveText("REPLAY");
  await expect(page.locator("#canvas")).toHaveAttribute("data-replay", "done", { timeout: 20_000 });
  await expect(page.locator("#matrix tr.hit")).toHaveCount(readyCount);
  await page.mouse.move(420, 420);
  await page.locator("#back-live").click();
  await expect(page.locator("#badge-text")).toHaveText("LIVE");
  await expect(page.locator("#badge")).toHaveClass(/live/);
  await expect(page.locator(".call")).toHaveCount(0);
});
