#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = []
# ///
"""The cue sheet: what the speaker reads the day before. For every part, what to press, the one point, the words, the
picture they go with, and the question somebody will ask.

  python3 cues.py [<film>.mp4] [--slot SECONDS] [--demo DIR]

Writes films/<date>-<name>-<version>-cue-sheet.html and, when Chrome, Chromium or Edge is there to print it, a PDF beside
it. Without a film it has no pictures: good enough to read the script out loud before anything is drawn or voiced.
--slot adds which parts to press when the talk is cut to that length; give it once for each length.
"""
import base64
import html
import pathlib
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import demo
import plan as planning

BROWSERS = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "msedge"]
CSS = """@page{size:Letter;margin:13mm}*{box-sizing:border-box}body{font:12pt/1.45 "Helvetica Neue",Arial,sans-serif;color:#111;max-width:190mm;margin:0 auto;padding:6mm 0}
h1{font-size:22pt;margin:0}h2{font-size:15pt;margin:20pt 0 6pt;padding-bottom:3pt;border-bottom:2pt solid #111;display:flex;justify-content:space-between;break-after:avoid}
h2 small{font-weight:400;color:#555;font-size:11pt}.g{color:#555}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:9pt 12pt;font-size:9.5pt;line-height:1.3;break-inside:avoid}.grid img{width:100%;display:block;border-radius:3pt;margin-bottom:3pt}.point{font-weight:700;margin:0 0 6pt;break-after:avoid}.r{display:grid;grid-template-columns:62mm 1fr;gap:6mm;padding:6pt 0;border-bottom:.5pt solid #ccc;break-inside:avoid}
.r.bare{grid-template-columns:1fr}.r img{width:100%;border-radius:3pt;display:block}.r p{margin:0 0 5pt}.r .g{font-size:10pt}.r .do{color:#8a4b00;font-style:italic}.q{background:#f2f2ee;border-radius:4pt;padding:7pt 10pt;margin:8pt 0;break-inside:avoid}ol{margin:4pt 0;padding-left:18pt;columns:2}kbd{font:600 10.5pt Menlo,monospace;border:.8pt solid #888;border-radius:3pt;padding:0 4pt}ul{margin:6pt 0;padding-left:16pt}"""


def picture(film, t):
    with tempfile.TemporaryDirectory() as tmp:
        f = pathlib.Path(tmp) / "p.jpg"
        r = subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", f"{t:.3f}", "-i", str(film), "-frames:v", "1", "-vf", "scale=720:-2", "-q:v", "4", str(f)], capture_output=True, text=True)
        if r.returncode or not f.exists():
            sys.exit(f"ffmpeg found no picture at {t:.1f} s: {r.stderr.strip()[-300:]}")
        return "data:image/jpeg;base64," + base64.b64encode(f.read_bytes()).decode()


if __name__ == "__main__":
    here = demo.demo_dir()
    rest, slots = demo.args(), []
    while "--slot" in rest:
        s, rest = demo.option(rest, "--slot")
        slots.append(float(s))
    d = demo.load(here)
    laid = demo.layout(here, d)
    film = pathlib.Path(rest[0]).resolve() if rest else None
    if film:
        demo.must_match(film, d, laid)
    e = html.escape
    scenes = demo.scenes_of(laid)
    images = {}
    if film:
        with ThreadPoolExecutor(6) as ex:
            images = dict(zip([s["id"] for s in scenes], ex.map(lambda s: picture(film, s["to"] - 0.15), scenes)))
    order = [p["id"] for p in laid["parts"]]
    out = [f"<h1>{e(d.get('title', d.get('product') or d['name']))}</h1><div class=g>{e(d['version'])}, {e(d['date'])}. The film takes {demo.clock(laid['seconds'])}"
           + ("" if laid["voiced"] else " (estimated)") + f", the slot is {demo.clock(float(d['slot']))}. The words are a suggestion: say it your way, the picture waits at the end of each part.</div>",
           "<p><b>There is no film yet, and this is the moment to change anything.</b> Read it out loud once with a clock. Where you say a line differently, write down what you said: your version is the one that stays. A line in brackets is something to do, not to say.</p>" if not film else
           "<ul><li><b>To learn it:</b> open the <i>rehearse</i> folder. It has the voice. <kbd>R</kbd> says a part again, <kbd>T</kbd> shows the words, <kbd>V</kbd> turns the voice off so that you say it.</li>"
           "<li><b>To present:</b> open the <i>stage</i> folder. It is silent. <kbd>Space</kbd> starts a part, stops it and goes on; <kbd>N</kbd> or a clicker's next goes straight to the next stop, when you have said it all; <kbd>1</kbd> to <kbd>9</kbd> go straight to one; <kbd>?</kbd> lists the rest.</li>"
           "<li><b>If you cannot be there:</b> the one MP4 with voice and music plays by itself.</li></ul>"]
    first = [next((l["say"] for s in p["scenes"] for l in s["lines"]), "") for p in laid["parts"]]
    begins = [e(" ".join(w.split()[:9])) + (" ..." if len(w.split()) > 9 else "") for w in first]
    out.append("<p><b>The first words of each part</b>, which is what to know cold. The rest comes back with them:</p>"
               + ("<div class=grid>" + "".join(f"<div><img src='{images[p['scenes'][-1]['id']]}'><b>{i}</b> {w}</div>" for i, (p, w) in enumerate(zip(laid["parts"], begins), 1)) + "</div>" if film
                  else "<ol>" + "".join(f"<li>{w}</li>" for w in begins) + "</ol>"))
    for s in slots:
        ids, total = planning.shorter(d, laid, s)
        left = [p["name"] for p in laid["parts"] if p["id"] not in ids]
        out.append(f"<p><b>Cut to {demo.clock(s)}:</b> press {', '.join(f'<kbd>{order.index(i) + 1}</kbd>' for i in ids)} ({demo.clock(total)} of film, about {demo.clock(planning.live([p for p in laid['parts'] if p['id'] in ids]))} for a person). "
                   + (f"Leave out {e(', '.join(left))}." if left else "Nothing has to go.") + ("" if planning.fits(laid, ids, s) else " <b>Still tight:</b> only the parts you always need are left.") + "</p>")
    for i, (p, x) in enumerate(zip(d["parts"], laid["parts"]), 1):
        out.append(f"<h2><span>{i}. {e(p['name'])}</span><small>{demo.clock(x['from'])}, {round(x['to'] - x['from'])} s</small></h2>")
        if p.get("point"):
            out.append(f"<p class=point>{e(p['point'])}</p>")
        for s in x["scenes"]:
            shows = next((q.get("shows", "") for q in p["scenes"] if q["id"] == s["id"]), "")
            img = f"<img alt='' src='{images[s['id']]}'>" if s["id"] in images else ""
            do = {l["id"]: l["do"] for q in p["scenes"] for l in q["lines"] if l.get("do")}
            stop = {l["id"] for q in p["scenes"] for l in q["lines"] if l.get("wait")}
            said = "".join((f"<p class=g>The picture waits here: press <kbd>Space</kbd>.</p>" if l["id"] in stop else "") + f"<p>{e(l['say'])}</p>" + (f"<p class=do>({e(do[l['id']])})</p>" if l["id"] in do else "") for l in s["lines"]) or "<p class=g>Nothing is said here.</p>"
            out.append(f"<div class='r{'' if img else ' bare'}'>{img}<div>{said}{'' if img else f'<p class=g>On screen: {e(shows)}</p>'}</div></div>")
        q = p.get("question") or {}
        if q.get("ask"):
            out.append(f"<div class=q><b>{e(q['ask'])}</b><br>{e(q.get('answer') or 'NO ANSWER YET')}</div>")
    h = d.get("honest") or {}
    if h.get("ran") or h.get("made_up"):
        out.append(f"<h2><span>What ran, and what did not</span></h2><p><b>Ran:</b> {e(str(h.get('ran', '')))}<br><b>Did not:</b> {e(str(h.get('made_up', '')))}</p>")
    f = here / "films" / f"{demo.file_name(d)}-cue-sheet.html"
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(f"<!doctype html><html lang=en><meta charset=utf-8><title>{e(d['name'])} cue sheet</title><style>{CSS}</style><body>{''.join(out)}</body></html>", encoding="utf-8")
    print(f)
    exe = next((b for b in BROWSERS if pathlib.Path(b).exists() or shutil.which(b)), None)
    pdf = f.with_suffix(".pdf")
    if exe:
        pdf.unlink(missing_ok=True)
        with tempfile.TemporaryDirectory() as tmp:
            try:
                subprocess.run([exe, "--headless=new", "--disable-gpu", f"--user-data-dir={tmp}", "--no-pdf-header-footer", f"--print-to-pdf={pdf}", f.as_uri()], capture_output=True, timeout=60)
            except subprocess.TimeoutExpired:
                pass
    print(pdf if pdf.exists() else "No PDF: print the page from a browser.")
