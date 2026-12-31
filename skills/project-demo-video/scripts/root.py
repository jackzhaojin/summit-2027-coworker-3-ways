#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = []
# ///
"""Write index.html, the page HyperFrames renders the silent film from: every scene of demo.json at its time, each one
compositions/<scene id>.html. No sound and no captions: a person talks over this film.

  python3 root.py [--demo DIR]

The page also hands every scene its own times, in seconds from the scene's start, as window.DEMO["<scene id>"]:

  seconds   how long the scene lasts
  lines     {"<line id>": {"at", "dur", "words": [[word, from, to], ...]}}      (words once the line has its voice)
  replay    {"cut": [[from, to, speed], ...], "callouts": [...], "size": [w, h], "run": [from, to]}
            for a sped-up run. "run" is the whole of it: when scenes share one recording, its clock and its bar go on
            from one to the next and do not start again

A picture that hangs its moves on these moves with the voice: said again or said slower, nothing is retimed by hand.
A scene with no composition yet gets one: the starting scene that demo.json names for it ("draw": "run", "flow" or
"honest", from assets/scenes; a scene with a "replay" gets "run"), under its own name, or else a plain page with what it
is meant to show, so the film can be watched from the first day. A composition that is there is left alone, but for the
length of an element marked data-whole-scene, which is always the scene's.
"""
import html
import json
import pathlib
import re
import subprocess
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import demo
import plan as planning

GSAP = "https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"
STARTS = pathlib.Path(__file__).resolve().parent.parent / "assets/scenes"
PLAIN = """<template>
  <!-- NOT DRAWN YET. root.py wrote this page; draw the scene and take this line out, or it is written again. -->
  <style>
    #root {{ position: absolute; inset: 0; background: #10151d; color: #d5deea; font-family: "Inter", sans-serif; }}
    #{id}-t {{ position: absolute; left: 160px; top: 360px; width: 1600px; font-size: 54px; line-height: 1.35; }}
  </style>
  <div id="root" data-composition-id="{id}" data-width="{w}" data-height="{h}"><div id="{id}-t">{shows}</div></div>
  <script>window.__timelines["{id}"] = gsap.timeline({{ paused: true }});</script>
</template>
"""

def start(scene, name):
    """A starting scene under the name of the scene it is for."""
    f = STARTS / f"{name}.html"
    if not f.is_file():
        sys.exit(f'scene "{scene}": no starting scene called "{name}" (there: {", ".join(sorted(x.stem for x in STARTS.glob("*.html")))}).')
    page = f.read_text(encoding="utf-8")
    for a in ('data-composition-id="%s"', 'DEMO["%s"]', '__timelines["%s"]', "assets/footage/%s.mp4"):
        page = page.replace(a % name, a % scene)
    return page


def size_of(here, replay):
    """The recording's size in pixels, which is what the callouts' boxes are measured in."""
    f = here / replay.get("from", "")
    if not f.is_file():
        return None
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", str(f)], capture_output=True, text=True)
    return [int(x) for x in r.stdout.strip().split("x")[:2]] if "x" in r.stdout else None


if __name__ == "__main__":
    here = demo.demo_dir()
    d = demo.load(here)
    laid = demo.layout(here, d)
    w, h = d["width"], d["height"]
    of = {s["id"]: s for p in d["parts"] for s in p["scenes"]}
    times, rows, plain, begun = {}, [], [], []
    whole = {}
    for s in of.values():
        r = s.get("replay") or {}
        if r.get("cut"):
            a, b = whole.get(r.get("from"), (float("inf"), 0.0))
            whole[r.get("from")] = (min(a, float(r["cut"][0][0])), max(b, float(r["cut"][-1][1])))
    (here / "compositions").mkdir(exist_ok=True)
    for s in demo.scenes_of(laid):
        length = round(s["to"] - s["from"], 6)
        rel = lambda t: round(t - s["from"], 3)
        times[s["id"]] = {"seconds": length, "lines": {l["id"]: {"at": rel(l["at"]), "dur": l["dur"], "words": [[x, rel(a), rel(b)] for x, a, b in (planning.word_times(here, l) if l["voiced"] else [])]} for l in s["lines"]}}
        if of[s["id"]].get("replay"):
            r = of[s["id"]]["replay"]
            times[s["id"]]["replay"] = {"cut": r.get("cut", []), "callouts": r.get("callouts", []), "size": size_of(here, r) or [w, h], "run": whole.get(r.get("from"), (0, 0))}
        f = here / "compositions" / f"{s['id']}.html"
        draw = of[s["id"]].get("draw") or ("run" if of[s["id"]].get("replay") else None)
        if draw and (not f.exists() or "NOT DRAWN YET" in f.read_text(encoding="utf-8")):
            f.write_text(start(s["id"], draw), encoding="utf-8")
            begun.append(f"{s['id']} (from {draw})")
        elif not f.exists() or "NOT DRAWN YET" in f.read_text(encoding="utf-8"):
            f.write_text(PLAIN.format(id=s["id"], w=w, h=h, shows=html.escape(of[s["id"]].get("shows", s["name"]))), encoding="utf-8")
            plain.append(s["id"])
        page = f.read_text(encoding="utf-8")
        fits = re.sub(r'data-whole-scene(="")? data-duration="[^"]*"', f'data-whole-scene data-duration="{length:g}"', page)
        if fits != page:
            f.write_text(fits, encoding="utf-8")
        rows.append(f'''      <div id="{s['id']}" class="clip" data-composition-id="{s['id']}" data-composition-src="compositions/{s['id']}.html"
        data-start="{s['from']:g}" data-duration="{length:g}" data-track-index="1" data-track-kind="graphics" data-width="{w}" data-height="{h}"></div>''')
    data = json.dumps(times, ensure_ascii=False).replace("<", "\\u003c")
    (here / "index.html").write_text(f'''<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={w}, height={h}" />
    <title>{html.escape(d.get("title", d["name"]))}</title>
    <script src="{GSAP}"></script>
    <script>
      // When everything in a scene is said, from the scene's start. Written by root.py from demo.json; do not edit.
      window.DEMO = {data};
      window.__timelines = window.__timelines || {{}};
    </script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ width: {w}px; height: {h}px; overflow: hidden; background: {d.get("ground", "#10151d")}; }}
      #root {{ position: relative; width: {w}px; height: {h}px; overflow: hidden; background: {d.get("ground", "#10151d")}; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{laid['seconds']:g}" data-width="{w}" data-height="{h}">
{chr(10).join(rows)}
    </div>
    <script>window.__timelines["main"] = gsap.timeline({{ paused: true }});</script>
  </body>
</html>
''', encoding="utf-8")
    print(f"index.html: {len(rows)} scenes, {laid['seconds']:g} s" + ("" if laid["voiced"] else " (estimated: not every line has its voice)"))
    if begun:
        print(f"Begun, to make your own: {', '.join(begun)}")
    if plain:
        print(f"Not drawn yet, a plain page with what each is meant to show: {', '.join(plain)}")
