#!/usr/bin/env python3
"""Build the input files of a test case: a small demo of a made-up tool, "Plover", with a film, a voice and a bed.

  python3 make_fixture.py <case> <folder to fill>

Nothing here is a recording of a person or a real product, and none of it is in git: the film is rendered by HyperFrames
from the pages below, the voice is the machine's own (`say` on a Mac, else espeak-ng), the bed is four sine waves. It
takes about a minute. It uses this skill's own scripts for the plan and the page, never for the faults.

  stage-and-rehearse    everything is right: demo.json, timeline.json, film/silent.mp4, audio/
  check-before-monday   one film with voice and music, and these faults: the run zooms in and out; the words of the idea
                        arrive one by one; the second callout outlines the wrong row; the sped-up run shows no speed;
                        the music is ducked under the voice; and a line says "every" where the run missed one
  cut-the-slot          the whole project with its compositions and its approved film, v1.0.0, whose run zooms
"""
import json
import os
import pathlib
import shutil
import subprocess
import sys

sys.dont_write_bytecode = True
SKILL = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SKILL / "scripts"))
import demo

ENV = {**os.environ, "HYPERFRAMES_SKIP_SKILLS": "1"}


def sh(*a, cwd=None):
    r = subprocess.run([str(x) for x in a], cwd=cwd, env=ENV, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"{a[0]} failed: {(r.stderr or r.stdout)[-800:]}")


def the_plan(case):
    line = lambda i, say, **k: {"id": i, "say": say, **k}
    every = case == "check-before-monday"
    plan = {
        "name": "plover-demo", "product": "Plover", "date": "2026-04-20", "version": "v1.0.0", "slot": 120,
        "voice": {"voice_name": "a stock voice"}, "music": {"file": "audio/music.mp3", "under": 7.5},
        "honest": {"ran": "one night on 43 repos, 2026-04-18, 6 h 02 min: 11 of the 12 flaky tests were found", "made_up": "the repos are samples written for this", "line": "end1"},
        "numbers": [{"say": "forty-three repos", "is": "43", "from": "runs/2026-04-18/summary.txt"}, {"say": "six hours", "is": "6 h 02 min", "from": "runs/2026-04-18/summary.txt"},
                    {"say": "two hundred times", "is": "200", "from": "runs/2026-04-18/summary.txt"}, {"say": "nine times out of two hundred", "is": "9 of 200", "from": "runs/2026-04-18/summary.txt"}],
        "measured": ["why1", "run1", "run2"],
        "parts": [
            {"id": "problem", "name": "The problem", "keep": 1, "point": "People press the button twice and stop believing the build.",
             "question": {"ask": "Why not just fix the test?", "answer": "Because you don't know it's the test. The first time, it looks like your change."},
             "scenes": [{"id": "red", "name": "Red, then green", "shows": "two builds of the same commit, one red and one green", "moves": "nothing",
                         "lines": [line("why1", "Your build is red. You run it again, and now it's green. Nobody changed anything."), line("why2", "So people learn to press the button twice. And one day it's red because something broke, and they press it twice anyway. That's the problem.")]}]},
            {"id": "idea", "name": "The idea", "keep": 1, "point": "Run them all night and see which ones change their answer.",
             "question": {"ask": "What does that cost?", "answer": "One machine, one night. We turn it off at the weekend."},
             "scenes": [{"id": "same", "name": "Same code, two answers", "shows": "Same test. Same code. Two answers.", "moves": "nothing",
                         "lines": [line("what1", "I built Plover. It runs your tests over and over at night, and it tells you which ones can't make up their mind.")]}]},
            {"id": "demo", "name": "The demo", "keep": 1, "point": "A night of runs, what it caught, and what it missed.",
             "question": {"ask": "So it misses some?", "answer": "It missed one of twelve that night. It only sees what fails while it's looking."},
             "scenes": [{"id": "night", "name": "One night, sped up", "shows": "the list of tests, the night's clock, the speed", "moves": "the list fills; one row is outlined when it is talked about",
                         "lines": [line("run1", "This is one night on forty-three repos. It took six hours, and I sped it up. Every row is a test, and it runs each of them two hundred times."),
                                   line("run2", "Here's one it caught. The checkout test failed nine times out of two hundred, always on the hour. That's when the session key changes, and nobody had put the two together.", before=1.0),
                                   line("run3b", "It found every flaky test we had that night. Not one of them got past it.", before=1.0) if every else
                                   line("run3", "And this one it missed. The invoice test only fails on the first of the month, and this wasn't the first. It only sees what fails while it's looking.", before=1.0)]}]},
            {"id": "inside", "name": "Up close", "keep": 3, "point": "You can go and read the run it failed in.",
             "question": {"ask": "How long do you keep the logs?", "answer": "Thirty days."},
             "scenes": [{"id": "log", "name": "The run it failed in", "shows": "one row, and the log under it", "moves": "nothing",
                         "lines": [line("in1", "Under each one is the run it failed in, so you can go and read what happened. Here's the checkout one. The key changes at two o'clock, and one second later the test gets a four oh one.")]}]},
            {"id": "after", "name": "The next morning", "keep": 2, "point": "It opens one issue, not a hundred and fifty.",
             "question": {"ask": "Who gets the issue?", "answer": "Whoever touched the test last. You can turn that off."},
             "scenes": [{"id": "issue", "name": "One issue", "shows": "one issue with the test, how often it failed and when", "moves": "nothing",
                         "lines": [line("aft1", "In the morning there's one issue for each of them, with how often it failed and when. The build stays red for it until somebody closes that issue, so you can't just press the button again.")]}]},
            {"id": "end", "name": "The end", "keep": 1, "point": "It's open source, and here is what ran.",
             "question": {"ask": "Does it work with our test runner?", "answer": "If it writes JUnit files, yes. Nothing else yet."},
             "scenes": [{"id": "last", "name": "What ran", "shows": "ran, made up, the name and the address", "moves": "nothing",
                         "lines": [line("end1", "What ran here? The whole night did. The repos are samples I wrote for this."), line("end2", "It's called Plover, and it's open source. Thank you.")]}]},
        ]}
    if case == "cut-the-slot":
        plan["parts"][2]["scenes"][0]["moves"] = "the list fills; it zooms in on the row that is talked about, and out again"
    return plan


CSS = """#root{position:absolute;inset:0;background:#0f141c;color:#fff;font-family:"Inter",sans-serif;overflow:hidden}
.t{position:absolute;font-size:64px;font-weight:700}.s{position:absolute;font-size:40px;color:#c5d0de}.b{position:absolute;border-radius:16px;background:#1a222e}"""


def page(sid, body, script="", css=""):
    return f"""<template><style>{CSS}{css}</style>
<div id="root" data-hold data-composition-id="{sid}" data-width="1920" data-height="1080">{body}</div>
<script>
const T = window.DEMO["{sid}"], scene = document.querySelector('[data-composition-id="{sid}"] #{sid}-0').closest('[data-composition-id="{sid}"]'), $ = (s) => scene.querySelector(s);
const tl = gsap.timeline({{ paused: true }});
{script}
window.__timelines["{sid}"] = tl;
</script></template>
"""


def the_pages(case):
    faults = case == "check-before-monday"
    zoom = case in ("check-before-monday", "cut-the-slot")
    rows = [("checkout_test", "9 of 200 failed", 3.0), ("login_test", "200 of 200 passed", 3.6), ("search_test", "200 of 200 passed", 4.2), ("upload_test", "3 of 200 failed", 4.8),
            ("profile_test", "200 of 200 passed", 5.4), ("invoice_test", "200 of 200 passed", 6.0), ("export_test", "1 of 200 failed", 6.6)]
    listed = "".join(f'<div class="s" id="ni-r{i}" style="left:120px;top:{170 + i * 92}px;width:1200px;opacity:0">{a}<span style="position:absolute;left:560px;color:{"#ff8a8a" if "failed" in b else "#8fe3b0"}">{b}</span></div>' for i, (a, b, _) in enumerate(rows))
    first, second = 0, (2 if faults else 5)                 # the second callout is about invoice_test, row 5
    box = lambda n, row: f'<div class="b" id="ni-o{n}" style="left:96px;top:{160 + row * 92}px;width:1130px;height:72px;background:none;box-shadow:0 0 0 5px #ffb84a;opacity:0"></div>'
    card = lambda n, a, b: f'<div class="b" id="ni-c{n}" style="left:1380px;top:160px;width:440px;height:640px;padding:36px;opacity:0"><div style="font-size:46px;font-weight:700">{a}</div><div style="margin-top:28px;font-size:36px;line-height:1.35;color:#c5d0de">{b}</div></div>'
    clock = '<div class="t" id="ni-clock" style="left:120px;top:930px">0:00</div>' + ("" if faults else '<div class="t" id="ni-x" style="left:1640px;top:930px;color:#9fb0c6"></div>')
    last = "run3b" if faults else "run3"
    night = f"""{"".join(f'tl.to($("#ni-r{i}"), {{ opacity: 1, duration: 0.3 }}, {t});' for i, (_, _, t) in enumerate(rows))}
const c = {{ s: 0 }}, show = () => {{ const m = Math.floor(c.s / 60); $("#ni-clock").textContent = `${{Math.floor(m / 60)}}:${{String(m % 60).padStart(2, "0")}}`; }};
if ($("#ni-x")) $("#ni-x").textContent = `x${{Math.round(21720 / T.seconds)}}`;
tl.fromTo(c, {{ s: 0 }}, {{ s: 21720, duration: T.seconds, ease: "none", onUpdate: show }}, 0);
const a = T.lines.run2.at, b = T.lines.{last}.at;
tl.fromTo([$("#ni-o1"), $("#ni-c1")], {{ opacity: 0 }}, {{ opacity: 1, duration: 0.5 }}, a); tl.to([$("#ni-o1"), $("#ni-c1")], {{ opacity: 0, duration: 0.4 }}, b - 0.6);
tl.fromTo([$("#ni-o2"), $("#ni-c2")], {{ opacity: 0 }}, {{ opacity: 1, duration: 0.5 }}, b);
""" + ("""tl.fromTo($("#ni-0"), { scale: 1, transformOrigin: "660px 196px" }, { scale: 1.4, duration: 1.6, ease: "power2.inOut" }, a + 0.4);
tl.to($("#ni-0"), { scale: 1, duration: 1.4, ease: "power2.inOut" }, b - 1.6);""" if zoom else "")
    words = "".join(f'<div class="t" id="sa-w{i}" style="left:200px;top:{300 + i * 150}px;font-size:96px">{w}</div>' for i, w in enumerate(("Same test.", "Same code.", "Two answers.")))
    late = "".join(f'tl.fromTo($("#sa-w{i}"), {{ opacity: 0, y: 40 }}, {{ opacity: 1, y: 0, duration: 0.4 }}, {t});' for i, t in enumerate((1.2, 3.0, 5.0))) if faults else ""
    return {
        "red": page("red", '<div id="red-0"></div><div class="b" style="left:200px;top:300px;width:700px;height:420px;background:#3a1a1e"></div><div class="t" style="left:260px;top:360px">Build 412</div><div class="s" style="left:260px;top:470px;color:#ff8a8a">failed</div><div class="s" style="left:260px;top:620px">commit 7f3a</div>'
                    '<div class="b" style="left:1020px;top:300px;width:700px;height:420px;background:#14301f"></div><div class="t" style="left:1080px;top:360px">Build 413</div><div class="s" style="left:1080px;top:470px;color:#8fe3b0">passed</div><div class="s" style="left:1080px;top:620px">commit 7f3a</div>'),
        "same": page("same", f'<div id="same-0"></div>{words}', late),
        "night": page("night", f'<div id="night-0"></div><div id="ni-0" style="position:absolute;inset:0"><div class="t" style="left:120px;top:60px;font-size:48px">Tonight, 43 repos</div>{listed}{box(1, first)}{box(2, second)}</div>'
                      + card(1, "Caught", "checkout_test<br>fails on the hour") + (card(2, "All of them", "every flaky test") if faults else card(2, "Missed", "invoice_test<br>only fails on the 1st")) + clock, night),
        "log": page("log", '<div id="log-0"></div><div class="b" style="left:200px;top:200px;width:1520px;height:640px"></div><div class="t" style="left:260px;top:250px">checkout_test, run 61</div><div class="s" style="left:260px;top:400px;font-family:monospace">02:00:00 cron rotates the session key</div><div class="s" style="left:260px;top:480px;font-family:monospace">02:00:01 POST /checkout 401</div><div class="s" style="left:260px;top:560px;font-family:monospace">02:00:01 assert 200 == 401</div>'),
        "issue": page("issue", '<div id="issue-0"></div><div class="b" style="left:260px;top:220px;width:1400px;height:560px"></div><div class="t" style="left:320px;top:280px">checkout_test changes its mind</div><div class="s" style="left:320px;top:420px">Failed 9 of 200, on the hour</div><div class="s" style="left:320px;top:510px">Same commit, 7f3a</div><div class="s" style="left:320px;top:640px;color:#ff8a8a">Build stays red until this is closed</div>'),
        "last": page("last", '<div id="last-0"></div><div class="b" style="left:160px;top:240px;width:700px;height:420px"></div><div class="t" style="left:220px;top:290px">Ran</div><div class="s" style="left:220px;top:410px;width:600px;line-height:1.35">One night, 43 repos, 6 h 02 min. 11 of 12 found</div><div class="b" style="left:920px;top:240px;width:840px;height:420px;background:none;border:3px dashed #6b7a90"></div><div class="t" style="left:980px;top:290px">Made up</div><div class="s" style="left:980px;top:410px">The repos</div><div class="t" style="left:160px;top:760px">Plover</div><div class="s" style="left:160px;top:860px">example.com/plover</div>'),
    }


def the_voice(out, plan):
    tts = shutil.which("say") or shutil.which("espeak-ng") or sys.exit("No `say` and no espeak-ng to speak the lines with.")
    vo = out / "audio/vo"
    vo.mkdir(parents=True, exist_ok=True)
    for l in [l for p in plan["parts"] for s in p["scenes"] for l in s["lines"]]:
        raw, mp3 = vo / f"{l['id']}.{'aiff' if tts.endswith('say') else 'wav'}", vo / f"{l['id']}.mp3"
        sh(tts, *(["-v", "Samantha", "-r", "180", "-o", raw] if tts.endswith("say") else ["-s", "165", "-w", raw]), l["say"])
        sh("ffmpeg", "-y", "-v", "error", "-i", raw, "-ar", "44100", "-ac", "1", "-b:a", "192k", mp3)
        raw.unlink()
        n, d = len(l["say"]), demo.seconds_of(mp3)
        mp3.with_suffix(".json").write_text(json.dumps({"characters": list(l["say"]), "character_start_times_seconds": [round(d * i / n, 3) for i in range(n)], "character_end_times_seconds": [round(d * (i + 1) / n, 3) for i in range(n)]}))
    tone = "(sin(2*PI*220*t)+0.6*sin(2*PI*277.2*t)+0.5*sin(2*PI*329.6*t)+0.25*sin(2*PI*440*t))"
    sh("ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"aevalsrc='(0.18+0.1*sin(2*PI*t/16))*{tone}*0.4:s=44100:d=40'", "-b:a", "192k", out / "audio/music.mp3")


if __name__ == "__main__":
    case, out = sys.argv[1], pathlib.Path(sys.argv[2]).resolve()
    out.mkdir(parents=True, exist_ok=True)
    plan = the_plan(case)
    (out / "demo.json").write_text(json.dumps(plan, indent=2), encoding="utf-8")
    (out / "runs/2026-04-18").mkdir(parents=True, exist_ok=True)
    (out / "runs/2026-04-18/summary.txt").write_text("night of 2026-04-18\nrepos 43 (samples)\nstarted 22:58, ended 05:00 (6 h 02 min)\neach test 200 times\nflaky tests known: 12\nflaky tests found: 11\ncheckout_test: 9 of 200 failed, all within a second of a full hour\nnot found: invoice_test (fails only on the first of the month)\n")
    the_voice(out, plan)
    build = out if case == "cut-the-slot" else out / ".build"
    if build != out:
        shutil.rmtree(build, ignore_errors=True)
        build.mkdir()
        shutil.copy(out / "demo.json", build)
        shutil.copytree(out / "audio", build / "audio")
    (build / "compositions").mkdir(exist_ok=True)
    for sid, body in the_pages(case).items():
        (build / "compositions" / f"{sid}.html").write_text(body, encoding="utf-8")
    sh(sys.executable, SKILL / "scripts/root.py", cwd=build)
    (build / "hyperframes.json").write_text('{ "paths": { "blocks": "compositions", "assets": "assets" } }\n')
    film = build / "renders/2026-04-20-plover-demo-v1.0.0-silent.mp4"
    film.parent.mkdir(exist_ok=True)
    sh("hyperframes", "render", "-o", film, "-q", "standard", cwd=build)
    laid = demo.layout(out, demo.load(out))
    if case == "stage-and-rehearse":
        (out / "film").mkdir(exist_ok=True)
        shutil.move(film, out / "film/silent.mp4")
        (out / "timeline.json").write_text(json.dumps(laid, indent=1))
    if case == "check-before-monday":
        lines = demo.lines_of(laid)
        w = build / "voice.wav"
        sh("ffmpeg", "-y", "-v", "error", *[x for l in lines for x in ("-i", demo.clip(out, l))], "-filter_complex",
           ";".join(f"[{i}:a]aformat=sample_rates=48000:channel_layouts=stereo,adelay={round(l['at'] * 1000)}:all=1[v{i}]" for i, l in enumerate(lines)) + ";" + "".join(f"[v{i}]" for i in range(len(lines)))
           + f"amix=inputs={len(lines)}:normalize=0:duration=longest,apad,atrim=0:{laid['seconds']}[a]", "-map", "[a]", w)
        sh("ffmpeg", "-y", "-v", "error", "-i", film, "-i", w, "-stream_loop", "-1", "-i", out / "audio/music.mp3", "-filter_complex",
           f"[1:a]asplit[v][k];[2:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:{laid['seconds']}[b];[b][k]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=500[m];[v][m]amix=inputs=2:normalize=0[a]",
           "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", out / "2026-04-20-plover-demo-v1.0.0.mp4")
    if case == "cut-the-slot":
        (out / "films").mkdir(exist_ok=True)
        for f in ("player.py", "sound.py"):
            sh("uv", "run", "-q", SKILL / "scripts" / f, film, "--demo", out)
        shutil.rmtree(out / ".demo", ignore_errors=True)
    if build != out:
        shutil.rmtree(build)
    shutil.rmtree(out / ".demo", ignore_errors=True)
    print(f"{case}: {laid['seconds']:.1f} s in {out}")
