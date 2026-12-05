#!/usr/bin/env node
// Renders an HTML animation in docs/ to an animated GIF, so it plays on GitHub with nothing to run.
//
// The page must set window.__anim = { duration, render(t) } and accept ?capture, like
// docs/2026-12-05-coworker-over-mcp.html. This script steps render(t) frame by frame in Chromium,
// writes PNG frames to .playwright-cli/gif-frames/<name>/ (gitignored), then encodes them with ffmpeg
// (palettegen and paletteuse). Frames that do not change are kept once, with a longer delay.
//
// Needs: `npm ci` in apps/coworker-orchestrator (Playwright and its Chromium come from there) and
// ffmpeg on PATH.
//
// Usage, from the repo root:
//   node docs/tools/render-gif.mjs docs/2026-12-05-coworker-over-mcp.html
//   node docs/tools/render-gif.mjs <page.html> --width 1120 --fps 10 --colors 96   (the defaults)
//   node docs/tools/render-gif.mjs <page.html> --stills 5,18,40   (PNG stills only, for checking a layout)
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(join(root, "apps", "coworker-orchestrator", "package.json"));
const { chromium } = require("playwright");

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
};
const input = args.find((a) => a.endsWith(".html"));
if (!input) {
  console.error("Usage: node docs/tools/render-gif.mjs <page.html> [--width 1120] [--fps 10] [--colors 96] [--out file.gif] [--stills 5,18]");
  process.exit(2);
}
const pagePath = resolve(input);
const width = Number(opt("width", "1120"));
const height = Math.round((width * 9) / 16);
const fps = Number(opt("fps", "10"));
const colors = Number(opt("colors", "96"));
const out = resolve(opt("out", pagePath.replace(/\.html$/, ".gif")));
const frames = join(root, ".playwright-cli", "gif-frames", basename(pagePath, ".html"));
const stills = opt("stills", "");

rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
await page.goto(`${pathToFileURL(pagePath).href}?capture`);
await page.waitForFunction(() => window.__anim && document.fonts.status === "loaded");
const duration = await page.evaluate(() => window.__anim.duration);

if (stills) {
  for (const t of stills.split(",").map(Number)) {
    await page.evaluate((x) => window.__anim.render(x), t);
    const file = join(frames, `still-${t}.png`);
    await page.screenshot({ path: file });
    console.log(file);
  }
  await browser.close();
  process.exit(0);
}

const count = Math.round(duration * fps);
for (let i = 0; i < count; i++) {
  await page.evaluate((x) => window.__anim.render(x), i / fps);
  await page.screenshot({ path: join(frames, `${String(i).padStart(5, "0")}.png`) });
}
await browser.close();

const pattern = join(frames, "%05d.png");
const palette = join(frames, "palette.png");
const ffmpeg = (list) => execFileSync("ffmpeg", ["-v", "error", "-y", ...list], { stdio: "inherit" });
ffmpeg(["-framerate", String(fps), "-i", pattern, "-vf", `palettegen=max_colors=${colors}:stats_mode=full`, palette]);
ffmpeg([
  "-framerate", String(fps), "-i", pattern, "-i", palette,
  "-lavfi", "mpdecimate=hi=384:lo=192:frac=0.2[x];[x][1:v]paletteuse=dither=none:diff_mode=rectangle",
  "-fps_mode", "vfr", "-loop", "0", out,
]);
const mb = (statSync(out).size / 1024 / 1024).toFixed(2);
console.log(`${count} frames at ${fps} fps, ${width}x${height}, ${colors} colors: ${out} (${mb} MB)`);
