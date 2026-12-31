"""Load demo.json, the one file that holds everything about a demo that is not code, and work out when everything falls.

Every script here imports this module, and no project's facts live in the scripts. The demo folder is the current
directory, or the directory given with --demo DIR. references/demo-json.md has every key.

A demo is parts (one press of the space bar each), a part is scenes (one picture each), a scene is lines (what is said
over it). Nobody writes times down: a line lasts as long as its clip in audio/vo, or as long as its words take when
there is no clip yet, and everything after it moves.
"""
import json
import pathlib
import re
import subprocess
import sys

PACE = 2.7          # words a second, while no clip says better
LINE_GAP = 0.3      # seconds between two lines of a scene
LEAD, TAIL = 0.4, 0.6


def demo_dir(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if "-h" in argv or "--help" in argv:
        import __main__
        print((__main__.__doc__ or "").strip())
        sys.exit(0)
    d = pathlib.Path(argv[argv.index("--demo") + 1]) if "--demo" in argv else pathlib.Path.cwd()
    d = d.resolve()
    if not (d / "demo.json").exists():
        sys.exit(f"No demo.json in {d}. Run from the demo's folder, or pass --demo DIR.")
    return d


def args(argv=None):
    """The command line without --demo DIR."""
    argv = list(sys.argv[1:] if argv is None else argv)
    if "--demo" in argv:
        i = argv.index("--demo")
        del argv[i:i + 2]
    return argv


def option(argv, name, default=None):
    argv = list(argv)
    if name not in argv:
        return default, argv
    i = argv.index(name)
    if i + 1 >= len(argv):
        sys.exit(f"{name} needs a value.")
    value = argv[i + 1]
    del argv[i:i + 2]
    return value, argv


def load(here):
    try:
        d = json.loads((here / "demo.json").read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        sys.exit(f"demo.json is not valid JSON: {e}")
    d.setdefault("fps", 30)
    d.setdefault("width", 1920)
    d.setdefault("height", 1080)
    d.setdefault("voice", {})
    d.setdefault("music", {})
    d["music"].setdefault("file", "audio/music.mp3")
    d["music"].setdefault("under", 7.5)
    for key in ("name", "date", "version", "slot"):
        if key not in d:
            sys.exit(f'demo.json has no "{key}".')
    if not d.get("parts"):
        sys.exit('demo.json has no "parts".')
    seen = {}
    for p in d["parts"]:
        for key in ("id", "name", "scenes"):
            if not p.get(key):
                sys.exit(f'A part of demo.json has no "{key}": {json.dumps(p)[:80]}')
        for s in p["scenes"]:
            if not s.get("id"):
                sys.exit(f'A scene of the part "{p["id"]}" has no "id".')
            s.setdefault("lines", [])
            for l in s["lines"]:
                if not l.get("id") or not l.get("say"):
                    sys.exit(f'A line of the scene "{s["id"]}" has no "id" or no "say".')
                if l["id"] in seen:
                    sys.exit(f'Two lines are called "{l["id"]}" ({seen[l["id"]]} and {s["id"]}). A line keeps its id for good: '
                             "said another way, it gets a new one.")
                seen[l["id"]] = s["id"]
    for what in ("part", "scene"):
        ids = [p["id"] for p in d["parts"]] if what == "part" else [s["id"] for p in d["parts"] for s in p["scenes"]]
        twice = sorted({i for i in ids if ids.count(i) > 1})
        if twice:
            sys.exit(f"Two {what}s are called {', '.join(twice)}.")
    return d


def file_name(d):
    """2026-03-14-logwren-demo-v1.0.0: the date it was made, what it is, which version."""
    return f"{d['date']}-{d['name']}-{d['version']}"


def words(text):
    return len(re.findall(r"[^\s]*\w[^\s]*", text))


def seconds_of(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], capture_output=True, text=True)
    if r.returncode or not r.stdout.strip():
        sys.exit(f"ffprobe cannot read {path}: {r.stderr.strip()}")
    return float(r.stdout)


def clip(here, line):
    return here / "audio/vo" / f"{line['id']}.mp3"


def replay_seconds(scene):
    """How long a sped-up run takes on the film: "cut" is [[from, to, speed], ...] in seconds of the recording."""
    return sum((float(b) - float(a)) / float(k) for a, b, k in (scene.get("replay") or {}).get("cut", []))


def layout(here, d):
    """Every part, scene and line with its place in the film, in seconds: {"seconds", "voiced", "parts": [...]}.

    "from" and "to" are whole frames, so a cut at them is exact. A line has "at", "dur" and "voiced" (it has a clip)."""
    fps = d["fps"]
    frame = lambda t: round(round(t * fps) / fps, 6)
    t, parts, all_voiced = 0.0, [], True
    for p in d["parts"]:
        part = {"id": p["id"], "name": p["name"], "from": t, "scenes": []}
        for s in p["scenes"]:
            start, at, lines = t, t + float(s.get("lead", LEAD)), []
            for k, l in enumerate(s["lines"]):
                at += float(l.get("before", LINE_GAP if k else 0))
                c = clip(here, l)
                voiced = c.exists()
                all_voiced &= voiced
                dur = seconds_of(c) if voiced else max(0.8, words(l["say"]) / float(d["voice"].get("pace", PACE)))
                lines.append({"id": l["id"], "say": l["say"], "at": round(at, 3), "dur": round(dur, 3), "voiced": voiced})
                at += dur
            end = max(at + float(s.get("tail", TAIL)), start + float(s.get("min", 0)), start + replay_seconds(s))
            t = frame(end)
            part["scenes"].append({"id": s["id"], "name": s.get("name", s["id"]), "from": start, "to": t, "lines": lines})
        part["to"] = t
        parts.append(part)
    return {"fps": fps, "seconds": t, "voiced": all_voiced, "parts": parts}


def only(plan, ids):
    """The plan with only these parts in it, one straight after the other: what a cut to a shorter slot plays."""
    out, t = [], 0.0
    for p in plan["parts"]:
        if p["id"] not in ids:
            continue
        by = t - p["from"]
        move = lambda x, keys: {**x, **{k: round(x[k] + by, 6) for k in keys}}
        out.append({**move(p, ("from", "to")), "scenes": [{**move(s, ("from", "to")), "lines": [move(l, ("at",)) for l in s["lines"]]} for s in p["scenes"]]})
        t = out[-1]["to"]
    return {**plan, "seconds": t, "parts": out}


def slot_name(slot):
    s = int(float(slot))
    return f"-for-{s // 60}-min" if s % 60 == 0 else f"-for-{s}-s"


def lines_of(plan):
    return [l for p in plan["parts"] for s in p["scenes"] for l in s["lines"]]


def scenes_of(plan):
    return [s for p in plan["parts"] for s in p["scenes"]]


def clock(s):
    s = int(round(s))
    return f"{s // 60}:{s % 60:02d}"


def work(here):
    """Where the scripts keep what is not the demo: the timeline, sheets, reports. Keep it out of git."""
    w = here / ".demo"
    w.mkdir(exist_ok=True)
    return w


def frames_of(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", str(path)], capture_output=True, text=True)
    n = r.stdout.strip().strip(",")
    if r.returncode or not n.isdigit():
        sys.exit(f"ffprobe cannot count the frames of {path}: {r.stderr.strip()}")
    return int(n)


def must_match(film, d, plan):
    """The film has to be the film of this plan: every part is cut out of it by these times."""
    have, want = frames_of(film), round(plan["seconds"] * d["fps"])
    if abs(have - want) > 1:
        sys.exit(f"{film} has {have} frames ({have / d['fps']:.2f} s) and demo.json now takes {want} ({plan['seconds']:.2f} s). "
                 "They are not the same demo: render the film again from .demo/timeline.json, or put back the demo.json it was made from.")
