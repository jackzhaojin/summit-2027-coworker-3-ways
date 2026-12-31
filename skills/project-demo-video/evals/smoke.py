#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = ["numpy", "pillow"]
# ///
"""Do the scripts do what they say? No model, no key, no HyperFrames, no speech: pictures are drawn, voices are noise.
Takes about a minute. Run it after changing any script.

  uv run evals/smoke.py [name ...]       names: plan, camera, sound, player, browser, voice, page

browser needs node with Playwright (NODE_PATH, when it is installed somewhere else) and Chrome. It is skipped without them.
"""
import base64
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageDraw

sys.dont_write_bytecode = True
SKILL = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SKILL / "scripts"))
import demo

bad, lock = [], threading.Lock()


def ok(name, right, seen=""):
    with lock:
        print(f"{'PASS' if right else 'FAIL'}  {name}" + ("" if right else f"\n      {str(seen)[-700:]}"), flush=True)
        if not right:
            bad.append(name)


def run(script, *a, cwd):
    r = subprocess.run([sys.executable, str(SKILL / "scripts" / script), *map(str, a)], cwd=cwd, capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


def ff(*a):
    subprocess.run(["ffmpeg", "-y", "-v", "error", *map(str, a)], check=True)


def small_plan(**more):
    line = lambda i, s: {"id": i, "say": s}
    scene = lambda i, *ls, **k: {"id": i, "name": i, "shows": "a picture", "moves": "nothing", "lines": list(ls), **k}
    part = lambda i, keep, *ss: {"id": i, "name": i.title(), "keep": keep, "point": "one thing", "question": {"ask": "Why?", "answer": "Because."}, "scenes": list(ss)}
    return {"name": "t", "product": "Thing", "date": "2026-01-02", "version": "v1.0.0", "slot": 40, "honest": {"ran": "it", "made_up": "nothing", "line": "e1"},
            "parts": [part("problem", 1, scene("a", line("a1", "It breaks at night and people are tired."), min=5)), part("idea", 2, scene("b", line("b1", "So I built Thing."), min=5)),
                      part("run", 1, scene("c", line("c1", "Here it is."), line("c2", "And that went wrong."), min=6)), part("close", 3, scene("d", line("d1", "Look at this one."), min=4)),
                      part("end", 1, scene("e", line("e1", "What ran here is the whole thing."), min=5))], **more}


def project(tmp, plan=None, voice=True):
    tmp.mkdir(parents=True, exist_ok=True)
    plan = plan or small_plan()
    (tmp / "demo.json").write_text(json.dumps(plan))
    if voice:
        (tmp / "audio/vo").mkdir(parents=True, exist_ok=True)
        rng = np.random.default_rng(1)
        for p in plan["parts"]:
            for s in p["scenes"]:
                for l in s["lines"]:
                    n = int(48000 * 1.8)
                    t = np.arange(n) / 48000
                    # Noise in syllables: something with the shape of speech and nothing in it.
                    x = np.convolve(rng.normal(0, 1, n), np.ones(12) / 12, "same") * (0.15 + 0.85 * np.abs(np.sin(2 * np.pi * 2.3 * t))) * rng.uniform(0.25, 0.6)
                    (tmp / "x.f32").write_bytes(x.astype(np.float32).tobytes())
                    ff("-f", "f32le", "-ar", 48000, "-ac", 1, "-i", tmp / "x.f32", "-b:a", "192k", tmp / "audio/vo" / f"{l['id']}.mp3")
        ff("-f", "lavfi", "-i", "aevalsrc='0.2*(sin(2*PI*220*t)+0.6*sin(2*PI*277*t))*(0.8+0.2*sin(2*PI*t/7))':s=44100:d=11", "-b:a", "192k", tmp / "audio/music.mp3")
    return plan


def picture(path, seed=3, size=(1920, 1080)):
    im, rng = Image.new("RGB", size, (16, 21, 29)), np.random.default_rng(seed)
    d = ImageDraw.Draw(im)
    for _ in range(150):
        x, y, w, h = int(rng.integers(20, size[0] - 200)), int(rng.integers(20, size[1] - 90)), int(rng.integers(30, 180)), int(rng.integers(12, 80))
        d.rectangle([x, y, x + w, y + h], outline=tuple(int(v) for v in rng.integers(90, 255, 3)), width=3)
    im.save(path)


def test_plan(tmp):
    here = tmp / "plan"
    project(here, voice=False)
    code, out = run("plan.py", "--slot", 20, cwd=here)
    ok("plan: a whole plan passes with no voice and no film", code == 0 and "WRONG" not in out, out)
    ok("plan: a shorter slot drops keep 3 first, then keep 2, never keep 1", "press 1, 3, 5" in out and "for a person). Leave out: Idea, Close" in out, out)
    ok("plan: it says when what goes is the part that explains the thing", "nobody hears what Thing is" in out and 'part "idea" is where people first hear' in out, out)

    def with_(name, change, want, code=1):
        p = small_plan()
        change(p)
        d = here / name.replace(" ", "-")
        project(d, p, voice=False)
        c, o = run("plan.py", cwd=d)
        ok(f"plan: {name}", c == code and want in o, o)
    scene = lambda p, i: p["parts"][i]["scenes"][0]
    with_("a zoom is wrong", lambda p: scene(p, 2).update(moves="it zooms in on the row"), "zooms")
    with_("a film longer than the slot is wrong", lambda p: p.update(slot=15), "the slot is 0:15")
    def long_part(p):
        q = next(q for q in p["parts"] if q["id"] == "run")
        for l in q["scenes"][0]["lines"]:
            l["say"] = "so this is what it does all night long and nobody is there " * 3
        p.update(slot=300, voice={"pace": 3.6})
    with_("a long part that a person falls behind in is pointed at", long_part, "they fall behind the picture", 0)
    def wordy(p):
        p.update(slot=60, voice={"pace": 5.0})
        for q in p["parts"]:
            q["scenes"][0]["lines"][0].update(say="so this is what it does all night long and nobody is there " * 3)
    with_("words a person cannot say in the slot are wrong, though the voice can", wordy, "a person needs about")
    with_("the name before the problem is wrong", lambda p: scene(p, 0)["lines"][0].update(say="Thing is a tool."), "named in the first part")
    with_("a sped-up run with no speed on it is wrong", lambda p: scene(p, 2).update(replay={"from": "r.mp4", "cut": [[0, 60, 10]], "callouts": ["one"]}), "speed_on_screen")
    with_("a run with a stretch left out is wrong", lambda p: scene(p, 2).update(replay={"from": "r.mp4", "cut": [[0, 20, 10], [40, 60, 10]], "speed_on_screen": True, "callouts": ["one"]}), "leaves some of the run out")
    def two(p, start):
        for i, cut in ((1, [[0, 60, 10]]), (2, [[start, 120, 10]])):
            scene(p, i).update(replay={"from": "r.mp4", "cut": cut, "speed_on_screen": True, "callouts": ["one"]})
    with_("a run that jumps between two parts is wrong", lambda p: two(p, 80), "Go on where it stopped")
    with_("nobody saying what is made up is wrong", lambda p: p["honest"].pop("line"), "says it out loud")
    with_("a number with no source is asked about", lambda p: scene(p, 2)["lines"][0].update(say="It ran forty times."), "has no source", 0)
    p = small_plan()
    scene(p, 2)["moves"] = "the row lights up, no zoom and no camera"
    project(here / "not", p, voice=False)
    c, o = run("plan.py", cwd=here / "not")
    ok("plan: saying that nothing zooms is fine", c == 0, o)


def test_camera(tmp):
    here = tmp / "camera"
    here.mkdir()
    picture(here / "a.png")
    still = ["-loop", 1, "-framerate", 30, "-t", 8, "-i", here / "a.png"]
    enc = ["-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", 18, "-pix_fmt", "yuv420p"]
    zoom = lambda z: f"scale=5760:-1,zoompan=z='{z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1920x1080:fps=30"
    films = {
        "stands still": ([*still], [], None),
        "something crosses it": ([*still, "-f", "lavfi", "-i", "color=c=orange:s=300x200:r=30:d=8"], ["-filter_complex", "[0][1]overlay=x='50+t*180':y=500:shortest=1"], None),
        "part of it goes darker": ([*still], ["-vf", "drawbox=x=0:y=0:w=900:h=1080:color=black@0.6:t=fill:enable='gt(t,3)'"], None),
        "zooms in": ([*still], ["-vf", zoom("if(between(on,60,150),1+(on-60)/90*0.35,if(gt(on,150),1.35,1))")], ("camera", "zooms in")),
        "zooms very slowly": ([*still], ["-vf", zoom("1+on/240*0.14")], ("camera", "zooms in")),
        "pans": ([*still], ["-vf", "scale=2880:-1,crop=1920:1080:x='if(between(t,2,5),(t-2)*250,if(gt(t,5),750,0))':y=200"], ("camera", "slides")),
        "flashes": ([*still], ["-vf", "drawbox=x=0:y=0:w=iw:h=ih:color=white@0.7:t=fill:enable='between(t,3,5)*lt(mod(t,0.2),0.1)'"], ("flashes", "more than three times")),
    }

    def one(item):
        name, (inputs, filt, want) = item
        f = here / f"{name.replace(' ', '-')}.mp4"
        ff(*inputs, *filt, *enc, f)
        code, out = run("check.py", f, "--any", "--silent", cwd=here)
        failed = [l for l in out.splitlines() if l.startswith("FAIL")]
        right = (code == 0 and not failed) if want is None else (code == 1 and len(failed) == 1 and want[0] in failed[0] and want[1] in failed[0])
        ok(f"check: a picture that {name} is {'fine' if want is None else 'caught'}", right, out)
    with ThreadPoolExecutor(3) as ex:
        list(ex.map(one, films.items()))


def silent_film(here, plan):
    """A picture for each part, as long as the plan says."""
    laid = demo.layout(here, demo.load(here))
    parts = []
    for i, p in enumerate(laid["parts"]):
        picture(here / f"p{i}.png", seed=20 + i)
        parts += ["-loop", 1, "-framerate", 30, "-t", f"{p['to'] - p['from']:.6f}", "-i", here / f"p{i}.png"]
    n = len(laid["parts"])
    f = here / "silent.mp4"
    ff(*parts, "-filter_complex", "".join(f"[{i}:v]" for i in range(n)) + f"concat=n={n}:v=1:a=0,format=yuv420p[v]", "-map", "[v]", "-r", 30, "-frames:v", round(laid["seconds"] * 30), "-c:v", "libx264", "-preset", "veryfast", "-crf", 16, f)
    return f, laid


def test_sound(tmp):
    here = tmp / "sound"
    f, laid = silent_film(here, project(here))
    code, out = run("sound.py", f, cwd=here)
    film = here / "films/2026-01-02-t-v1.0.0.mp4"
    ok("sound: writes the film with voice and music", code == 0 and film.exists(), out)
    code, out = run("check.py", film, cwd=here)
    ok("check: that film passes, and what it could not hear is SKIPPED", code == 0 and "PASS  music under the voice" in out, out)
    code, out = run("sound.py", f, cwd=here)
    ok("sound: never writes over a finished film", code != 0 and "never written over" in out, out)
    w = here / ".demo"

    def other(name, graph, want):
        x = here / f"{name}.mp4"
        ff("-i", f, "-i", w / "voice.wav", "-i", w / "music.wav", "-filter_complex", graph, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", x)
        c, o = run("check.py", x, cwd=here)
        ok(f"check: {name} is caught", c == 1 and any(l.startswith("FAIL") and want in l for l in o.splitlines()), o)
    other("ducked music", "[1:a]asplit[v][k];[2:a][k]sidechaincompress=threshold=0.02:ratio=6:attack=20:release=400[m];[v][m]amix=inputs=2:normalize=0[a]", "music: moves")
    other("music nobody can hear", "[2:a]volume=-12dB[m];[1:a][m]amix=inputs=2:normalize=0[a]", "music under the voice")
    other("a voice that drops away", "[1:a]volume='if(gt(t,14),0.35,1)':eval=frame[v];[v][2:a]amix=inputs=2:normalize=0[a]", "voice: moves")
    c, o = run("check.py", f, cwd=here)
    ok("check: a film with no sound fails unless --silent is said", c == 1 and "say --silent" in o, o)
    import sound
    d, last = demo.load(here), demo.lines_of(laid)[-1]
    sound.music_track(here, d, laid, here / "bed.wav")
    sound.music_track(here, d, {**laid, "seconds": laid["seconds"] + 10}, here / "longer.wav")       # the same music, not fading yet
    end, bed, longer = last["at"] + last["dur"], sound.pcm(here / "bed.wav"), sound.pcm(here / "longer.wav")
    faded = lambda a, b: sound.speech_db(longer[int(a * sound.RATE):int(b * sound.RATE)]) - sound.speech_db(bed[int(a * sound.RATE):int(b * sound.RATE)])
    down = (faded(end - 0.5, end), faded(laid["seconds"] - 0.15, laid["seconds"]))
    ok("sound: the music fades out after the last word and not under it", down[0] < 0.5 and down[1] > 8, down)
    calm, wavy = here / "audio/music.mp3", here / "wavy.wav"
    ff("-i", calm, "-af", "volume='pow(10,-0.35+0.35*sin(2*PI*t/16))':eval=frame", "-t", 32, wavy)
    ok("sound: a track that swells by itself is told from one that does not", sound.swell(wavy) > 8 > 4 > sound.swell(calm), (sound.swell(wavy), sound.swell(calm)))
    flat = sound.evened(wavy, here / "flat.wav")
    ok("sound: and evening it out leaves it at one level", sound.swell(flat) < 3 and abs(len(sound.pcm(flat)) - len(sound.pcm(wavy))) < sound.RATE // 10, (sound.swell(flat), len(sound.pcm(flat)) / sound.RATE))
    code, out = run("sound.py", f, "--slot", 20, cwd=here)
    short = here / "films/2026-01-02-t-v1.0.0-for-20-s.mp4"
    want = sum(p["to"] - p["from"] for p in laid["parts"] if p["id"] in ("problem", "run", "end"))
    ok("sound: the film for a shorter slot is the parts that fit, joined", code == 0 and abs(demo.seconds_of(short) - want) < 0.1, out)
    code, out = run("check.py", short, "--slot", 20, cwd=here)
    ok("check: that one passes too, so its voice sits on the right pictures", code == 0 and "PASS  voice" in out, out)
    plan = json.loads((here / "demo.json").read_text())
    plan["parts"][0]["scenes"][0]["min"] = 7
    (here / "demo.json").write_text(json.dumps(plan))
    c, o = run("sound.py", f, "-o", here / "new.mp4", cwd=here)
    ok("sound: refuses a film that is not the film of this plan", c != 0 and "not the same demo" in o and not (here / "new.mp4").exists(), o)


def test_player(tmp):
    here = tmp / "player"
    f, laid = silent_film(here, project(here))
    code, out = run("player.py", f, cwd=here)
    stage, learn = here / "films/2026-01-02-t-v1.0.0-stage", here / "films/2026-01-02-t-v1.0.0-rehearse"
    ok("player: writes a stage folder and a rehearse folder", code == 0 and stage.is_dir() and learn.is_dir(), out)
    kinds = lambda x: subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(x)], capture_output=True, text=True).stdout.split()
    ok("player: nothing in the stage folder has sound, everything in the other has", all(kinds(x) == ["video"] for x in stage.glob("clips/*.mp4")) and all(sorted(kinds(x)) == ["audio", "video"] for x in learn.glob("clips/*.mp4")))
    want = [round(p["to"] * 30) - round(p["from"] * 30) for p in laid["parts"]]
    ok("player: every part has exactly its own frames", [demo.frames_of(x) for x in sorted(stage.glob("clips/*.mp4"))] == want, want)
    near = []
    for i in range(5):
        a, b = (np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-ss", t, "-i", str(stage / f"clips/{i + 1:02d}.mp4"), "-frames:v", "1", "-vf", "scale=64:36,format=gray", "-f", "rawvideo", "-"], capture_output=True).stdout, np.uint8).astype(int) for t in ("0", "1"))
        near.append(float(np.abs(a - b).mean()))
    ok("player: a part's first frame is its own, not the last of the one before", max(near) < 3, near)
    pages = stage.glob("*.html"), learn.glob("*.html")
    a, b = (next(p).read_text() for p in pages)
    ok("player: the script is in the rehearse page and not in the stage page", "It breaks at night" in b and "It breaks at night" not in a)
    if shutil.which("node"):
        code_in = [x[x.rindex("<script>") + 8:x.rindex("</script>")] for x in (a, b)]
        parsed = [subprocess.run(["node", "--check", "-"], input=x, capture_output=True, text=True) for x in code_in]
        ok("player: the code in both pages is whole", all(r.returncode == 0 for r in parsed), parsed[0].stderr[-400:])
    ok("player: the pages load nothing from a network", "http://" not in a + b and "https://" not in a + b)
    code, out = run("player.py", f, "--stage", "--slot", 20, cwd=here)
    short = here / "films/2026-01-02-t-v1.0.0-for-20-s-stage"
    ok("player: a shorter slot gets a folder with only its parts", code == 0 and len(list(short.glob("clips/*.mp4"))) == 3, out)
    code, out = run("player.py", f, "--stage", "--one-file", cwd=here)
    alone = here / "films/2026-01-02-t-v1.0.0-stage.html"
    ok("player: one file has every clip inside it, and no folder is needed", code == 0 and alone.read_text().count("data-clip=\"clips/") >= 3 and "<!--CLIPS-->" not in b, out)
    code, out = run("player.py", f, "--stage", "--one-file", cwd=here)
    ok("player: that one is never written over either", code != 0 and "there already" in out, out)
    code, out = run("cues.py", cwd=here)
    sheet = (here / "films/2026-01-02-t-v1.0.0-cue-sheet.html").read_text()
    ok("cues: before there is a film, the sheet says so and names no folder", code == 0 and "There is no film yet" in sheet and "stage</i> folder" not in sheet, out)
    code, out = run("cues.py", f, "--slot", 20, cwd=here)
    sheet = (here / "films/2026-01-02-t-v1.0.0-cue-sheet.html").read_text()
    ok("cues: every line, every question and the shorter slot are on the sheet", code == 0 and all(x in sheet for x in ("So I built Thing.", "Because.", "Cut to 0:20", "data:image/jpeg")), out)


def test_browser(tmp):
    if not shutil.which("node") or subprocess.run(["node", "-e", "require('playwright')"], capture_output=True).returncode:
        print("SKIP  browser: node cannot find Playwright, so nobody has pressed a key in these pages", flush=True)
        return
    here, plan = tmp / "browser", small_plan()
    lines = plan["parts"][2]["scenes"][0]["lines"]
    lines[1].update(wait=True, before=1.0)
    lines.append({"id": "c3", "say": "This is how it was caught.", "wait": True, "before": 1.0})
    f, _ = silent_film(here, project(here, plan))
    films = here / "films"
    for more in ([], ["--stage", "--one-file"]):
        code, out = run("player.py", f, *more, cwd=here)
        if code:
            return ok("browser: the pages can be made", False, out)
    (tmp / "elsewhere").mkdir()
    alone = shutil.move(films / "2026-01-02-t-v1.0.0-stage.html", tmp / "elsewhere/talk.html")
    pages = [next((films / f"2026-01-02-t-v1.0.0-{k}").glob("*.html")) for k in ("stage", "rehearse")]
    r = subprocess.run(["node", str(SKILL / "evals/browser.cjs"), *map(str, pages), str(alone)], capture_output=True, text=True, timeout=180)
    with lock:
        print(r.stdout.strip() + r.stderr.strip()[-600:], flush=True)
        bad.extend(l for l in r.stdout.splitlines() if l.startswith("FAIL"))
        if r.returncode and not any(l.startswith("FAIL") for l in r.stdout.splitlines()):
            bad.append("browser")


def test_voice(tmp):
    """The provider is played by a stand-in: bursts of noise with a pause between them, and one pair with none."""
    here = tmp / "voice"
    project(here, voice=False)
    import voice
    calls = []

    def ask(_, v, text):
        calls.append(text)
        rng, t, ch, st, en, x = np.random.default_rng(2), 0.0, [], [], [], []
        pieces = text.split("\n\n")
        for k, p in enumerate(pieces):
            d = 1.2
            x.append(rng.normal(0, 0.2, int(44100 * d)))
            for i, c in enumerate(p):
                ch.append(c), st.append(t + d * i / len(p)), en.append(t + d * (i + 1) / len(p))
            t += d
            if k < len(pieces) - 1:
                gap = 0.0 if p.startswith("Here it is") else 0.4
                x.append(np.zeros(int(44100 * gap)))
                ch.extend("\n\n"), st.extend([t, t]), en.extend([t + gap, t + gap])
                t += gap
        (here / "x.f32").write_bytes(np.concatenate(x).astype(np.float32).tobytes())
        ff("-f", "f32le", "-ar", 44100, "-ac", 1, "-i", here / "x.f32", "-b:a", "128k", here / "x.mp3")
        return {"audio_base64": base64.b64encode((here / "x.mp3").read_bytes()).decode(), "alignment": {"characters": ch, "character_start_times_seconds": st, "character_end_times_seconds": en}}
    voice.ask = ask
    d, vo = demo.load(here), here / "audio/vo"
    d["voice"] = {"lead_in": "Okay.", "tempo": 1.1, "respell": {"Thing": "Thingg"}}
    part = {p["id"]: [l for s in p["scenes"] for l in s["lines"]] for p in d["parts"]}
    left = voice.say(here, d["voice"], "idea", part["idea"], vo)
    ok("voice: a line is cut free of the lead-in, and brisker by the tempo", not left and abs(demo.seconds_of(vo / "b1.mp3") - 1.2 / 1.1) < 0.12, demo.seconds_of(vo / "b1.mp3"))
    ok("voice: a word is respelled for the voice only", "Thingg" in calls[0] and "Thingg" not in json.dumps(d["parts"]))
    left = voice.say(here, d["voice"], "run", part["run"], vo)
    ok("voice: two lines with no pause between them are named and not cut", set(left) == {"c1", "c2"} and not (vo / "c1.mp3").exists(), left)
    before = (vo / "b1.mp3").read_bytes()
    code, out = run("voice.py", "--dry-run", cwd=here)
    ok("voice: a dry run needs no key, and leaves out what has its clip", code == 0 and "b1" not in out.split("lines to say")[0] and before == (vo / "b1.mp3").read_bytes(), out)


def test_page(tmp):
    here = tmp / "page"
    p = small_plan()
    p["parts"][2]["scenes"][0].update(replay={"from": "recordings/r.mp4", "cut": [[0, 40, 10], [40, 100, 20]], "speed_on_screen": True, "callouts": [{"title": "One", "line": "c1", "box": [10, 10, 100, 40]}]})
    project(here, p, voice=False)
    (here / "recordings").mkdir()
    ff("-f", "lavfi", "-i", "testsrc2=s=1280x720:r=5:d=100", "-pix_fmt", "yuv420p", here / "recordings/r.mp4")
    code, out = run("replay.py", cwd=here)
    ok("replay: 100 s of a run at 10x and 20x is 7 s of film", code == 0 and abs(demo.seconds_of(here / "assets/footage/c.mp4") - 8) < 0.15, out)     # and one second held
    code, out = run("root.py", cwd=here)
    page, c = (here / "index.html").read_text(), here / "compositions/c.html"
    ok("root: every scene has a page, and the run its own", code == 0 and all((here / f"compositions/{i}.html").exists() for i in "abcde") and 'DEMO["c"]' in c.read_text() and "assets/footage/c.mp4" in c.read_text(), out)
    ok("root: scenes are handed the recording's size and their own times", '"size": [1280, 720]' in page and '"c1": {"at": 0.4' in page, page[:900])
    ok("root: a run knows the whole of itself, so its clock can go on in another scene", '"run": [0.0, 100.0]' in page, page[:900])
    c.write_text(c.read_text().replace("ONE REAL RUN", "MINE"))
    run("root.py", cwd=here)
    ok("root: a scene somebody has drawn is left alone", "MINE" in c.read_text())


if __name__ == "__main__":
    tests = {k[5:]: v for k, v in globals().items() if k.startswith("test_")}
    names = sys.argv[1:] or list(tests)
    with tempfile.TemporaryDirectory() as t:
        with ThreadPoolExecutor(3) as ex:
            for f in [ex.submit(tests[n], pathlib.Path(t)) for n in names]:
                f.result()
    print("all passed" if not bad else f"{len(bad)} failed")
    sys.exit(1 if bad else 0)
