// The pages as a speaker uses them, by key and by mouse, from the disk with the network off. smoke.py makes the pages
// and runs this: node browser.cjs <stage page> <rehearse page> <the stage as one file>
const { chromium } = require("playwright");
const { pathToFileURL } = require("url");
const [stage, rehearse, alone] = process.argv.slice(2);
let bad = 0;
const ok = (name, right, seen) => {
  if (!right) bad++;
  console.log(`${right ? "PASS" : "FAIL"}  browser: ${name}${right ? "" : `\n      ${JSON.stringify(seen)}`}`);
};

(async () => {
  const args = ["--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required", "--mute-audio"];
  const browser = await chromium.launch({ channel: "chrome", args }).catch(() => chromium.launch({ args }));
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, offline: true });
  const open = async (file) => {
    const p = await context.newPage();
    p.wrong = [];
    p.on("pageerror", (e) => p.wrong.push(String(e)));
    p.on("request", (r) => /^https?:/.test(r.url()) && p.wrong.push(`network: ${r.url()}`));
    await p.goto(pathToFileURL(file).href);
    await p.waitForFunction(() => globalThis.demo?.state().up, null, { timeout: 15000 }).catch(() => p.wrong.push("the page never got ready"));
    if (p.wrong.length) throw new Error(`${file}: ${p.wrong.join("; ")}`);
    p.now = () => p.evaluate(() => demo.state());
    // A press, then as long as this computer needs for the picture to run, wait or stop: on a busy one that is seconds.
    p.key = async (k, ms = 400) => {
      await p.keyboard.press(k);
      await p.waitForTimeout(ms);
      await p.waitForFunction(() => { const s = demo.state(); return !s.part || !s.playing || s.stopped || s.running; }, null, { timeout: 20000 });
      return p.now();
    };
    p.reach = async (t) => (await p.waitForFunction((t) => demo.state().time >= t, t, { timeout: 20000 }), p.now());
    p.rest = async () => (await p.waitForFunction(() => demo.state().stopped || !demo.state().playing, null, { timeout: 20000 }), p.now());
    p.box = (id) => p.evaluate((id) => { const e = document.getElementById(id); return getComputedStyle(e).display === "none" ? null : e.textContent; }, id);
    return p;
  };
  /** The whole demo with nothing but one key, waiting for every stop: which part, and + for a stop inside it. */
  const through = async (p, k) => {
    const stops = [];
    if (!(await p.key(k)).part) await p.key(k);
    for (let i = 0; i < 12; i++) {
      const s = await p.rest();
      stops.push(`${s.part}${s.playing ? "+" : ""}`);
      if (s.part === demo.parts && !s.playing) break;
      await p.key(k, 150);
    }
    return stops.join(" ");
  };
  const demo = { parts: 5 }, whole = "1 2 3+ 3+ 3 4 5";

  await Promise.all([
    (async () => {
      const p = await open(stage), waits = await p.evaluate(() => globalThis.demo.clips[2].waits);
      ok("the stage page says it is the silent one", /STAGE, silent/.test(await p.title()) && /SILENT/.test(await p.box("hint")), await p.title());
      let s = await p.key("Space");
      if (!s.part) s = await p.key("Space");
      ok("space starts part 1", s.part === 1 && s.running, s);
      s = await p.key("Space");
      const t = s.time;
      await p.waitForTimeout(300);
      ok("space stops it", s.stopped && (await p.now()).time === t, s);
      await p.key("Space");
      s = await p.reach(t + 0.1);
      ok("space goes on", s.running && s.time > t, s);
      s = await p.key("n");
      ok("N leaves a part with no stops in it", s.part === 2 && s.running, s);
      s = await p.key("3");
      ok("a number goes straight to its part", s.part === 3 && s.running, s);
      s = await p.key("PageDown");
      ok("a clicker's next is the next stop of this part, not the part after it", s.part === 3 && s.running && s.time >= waits[0] - 0.05, [s, waits]);
      s = await p.key("9");
      ok("a number with no part does nothing", s.part === 3, s);
      s = await p.key("PageUp");
      ok("a clicker's back is the end of the part before", s.part === 2 && !s.playing, s);
      const at = await p.locator("#line i").nth(3).boundingBox();
      await p.mouse.click(at.x + at.width / 3, at.y + at.height - 4);
      await p.waitForTimeout(500);
      ok("a click on the line goes there", (await p.now()).part === 4, await p.now());
      await p.key("v");
      await p.key("1");
      ok("there is never a clock on the stage", !(await p.box("clock")));
      await p.key("l", 50);
      ok("L hides the line", (await p.evaluate(() => getComputedStyle(document.getElementById("line")).visibility)) === "hidden");
      ok("the stage page has no errors and asks for no network", !p.wrong.length && !(await p.evaluate(() => globalThis.demo.errors.length)), p.wrong);
    })(),
    (async () => { const got = await through(await open(stage), "Space"); ok("with the space bar alone, every part and every stop comes once", got === whole, got); })(),
    (async () => { const got = await through(await open(alone), "PageDown"); ok("one file by itself, with a clicker alone, the same", got === whole, got); })(),
    (async () => {
      const p = await open(rehearse);
      ok("the rehearse page says it has the voice", /REHEARSE, with the voice/.test(await p.title()) && /WITH THE VOICE/.test(await p.box("hint")), await p.title());
      await p.key("1");
      let s = await p.reach(1);
      ok("the words are not up unless asked for", !s.words, s);
      s = await p.key("t", 100);
      const full = s.words;
      s = await p.key("t", 100);
      ok("T shows the words, then only their first letters", /^It breaks at night/.test(full || "") && /^I b a n/.test(s.words || ""), [full, s.words]);
      ok("and then nothing", !(await p.key("t", 100)).words);
      ok("no clock while the voice speaks", !(await p.box("clock")));
      await p.key("v", 200);
      ok("V turns the voice off, and a clock comes up against the slot", (await p.evaluate(() => [...document.querySelectorAll("video")].every((v) => v.muted))) && /^0:0\d of 0:40$/.test(await p.box("clock")), await p.box("clock"));
      await p.key("5");
      await p.rest();
      await p.waitForTimeout(200);
      const took = await p.box("clock");
      await p.waitForTimeout(1200);
      ok("at the end the clock stands still", /^you took 0:\d\d of 0:40$/.test(took) && (await p.box("clock")) === took, took);
      s = await p.key("3", 100);
      s = await p.rest();
      ok("with its voice off, the rehearse page stops where the stage does", s.part === 3 && s.playing && s.stopped, s);
      await p.key("v", 50);
      s = await p.key("3", 100);
      s = await p.rest();
      ok("and with the voice on, it does not", s.part === 3 && !s.playing, s);
      ok("the rehearse page has no errors and asks for no network", !p.wrong.length && !(await p.evaluate(() => globalThis.demo.errors.length)), p.wrong);
    })(),
  ]);
  await browser.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log(`FAIL  browser: ${String(e.message || e).slice(0, 600)}`); process.exit(1); });
