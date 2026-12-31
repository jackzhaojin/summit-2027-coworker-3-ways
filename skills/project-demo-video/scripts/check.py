#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = ["numpy"]
# ///
"""Measure a finished film of the demo against its plan. Changes nothing.

  python3 check.py <film>.mp4 [--silent] [--slot SECONDS] [--demo DIR]      --slot: the film sound.py --slot made
  python3 check.py <film>.mp4 --any               a film with no demo.json: the picture and the levels only

  length        the film is as long as the plan
  camera        the picture never zooms, pans or slides as a whole (a cut from one picture to the next is fine)
  flashes       nothing flashes more than three times a second
  voice, music  each holds its own level from start to end; the music can be heard, and is not over the voice
  clipping      the loudest moment is under full scale
  words         every line can be made out over the music (needs whisper-cli, and WHISPER_MODEL set to its model file)

--silent says the film is meant to have no sound, and fails one that does. A film with no sound and without --silent
fails. What could not be measured is printed as SKIPPED, never as a pass.

It also writes two kinds of sheet to look at. .demo/scenes-*.jpg has every scene near its first frame, in the middle and
at its end: a word in the last picture that is not in the first one arrived while somebody was talking. .demo/callouts.jpg
has the picture while each callout is up: is the thing that is lit the thing that is said? No script can tell that, or
whether a picture is any good, and an agent cannot hear.
"""
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import demo
import sound

GW, GH, HZ = 320, 180, 4             # the picture is measured this small, this often
BLOCK, REACH = 20, 6                 # squares of it, and how far one is looked for
ZOOM, SLIDE = 0.012, 1.2             # a second: 1.2% bigger or smaller, or this many pixels of 320 sideways
RATE = 16000
HOLD = {"voice": 2.0, "music": 0.8}  # dB a sound may move over the film
UNDER = (4.5, 14.0)                  # dB the music sits under the voice while somebody speaks

results = []


def say(name, ok, detail):
    ok = None if ok is None else bool(ok)       # numpy's own False is not the False that is counted below
    results.append((name, ok))
    print(f"{'PASS' if ok else 'SKIPPED' if ok is None else 'FAIL'}  {name}: {detail}", flush=True)


# ── the picture ────────────────────────────────────────────────────────────

def small(film, hz, w, h):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(film), "-an", "-vf", f"fps={hz},scale={w}:{h}:flags=area,format=gray", "-f", "rawvideo", "-"], capture_output=True)
    if r.returncode or not r.stdout:
        sys.exit(f"ffmpeg cannot read the picture of {film}: {r.stderr.decode()[-300:]}")
    return np.frombuffer(r.stdout, np.uint8).reshape(-1, h, w)


def shifts(a, b):
    """For the squares of `a` that have something in them: where they are, and how far each has gone in `b`, to a fraction
    of a pixel. A square that is not found again is left out."""
    a, b = a.astype(np.float32), b.astype(np.float32)
    ys, xs = range(REACH, GH - BLOCK - REACH + 1, BLOCK), range(REACH, GW - BLOCK - REACH + 1, BLOCK)
    spots, moved = [], []
    side = 2 * REACH + 1
    for y in ys:
        for x in xs:
            p = a[y:y + BLOCK, x:x + BLOCK]
            # Something with edges both ways: a plain area, or one straight line, looks the same wherever it goes.
            if min(np.abs(np.diff(p, axis=0)).mean(), np.abs(np.diff(p, axis=1)).mean()) < 1.6:
                continue
            area = b[y - REACH:y + BLOCK + REACH, x - REACH:x + BLOCK + REACH]
            w = np.lib.stride_tricks.sliding_window_view(area, (BLOCK, BLOCK))
            cost = np.abs(w - p).mean((2, 3))
            j, i = divmod(int(cost.argmin()), side)
            if cost[j, i] > 0.35 * np.abs(p - p.mean()).mean() + 1.5:
                continue
            fine = []
            for k, c in ((i, cost[j]), (j, cost[:, i])):
                fine.append(k - REACH + (0.5 * (c[k - 1] - c[k + 1]) / (c[k - 1] - 2 * c[k] + c[k + 1] + 1e-6) if 0 < k < side - 1 else 0))
            spots.append((x + BLOCK / 2 - GW / 2, y + BLOCK / 2 - GH / 2))
            moved.append(fine)
    return np.array(spots), np.array(moved)


def camera(pair):
    """What the picture did as a whole between two moments, a second apart: (zoom, sideways, down), or None. As a whole:
    over half of what is on it went the same way, by one zoom and one slide. A thing that crosses it is not that."""
    a, b = pair
    if np.abs(a.astype(np.int16) - b).mean() < 0.25:
        return None
    spots, moved = shifts(a, b)
    if len(spots) < 12 or np.ptp(spots[:, 0]) < GW * 0.3:
        return None
    keep = np.ones(len(spots), bool)
    fit = None
    for _ in range(8):
        # moved = slide + zoom * spot, for both directions at once
        n = keep.sum()
        A = np.zeros((2 * n, 3))
        A[:n, 0], A[n:, 1] = 1, 1
        A[:n, 2], A[n:, 2] = spots[keep, 0], spots[keep, 1]
        fit = np.linalg.lstsq(A, np.concatenate([moved[keep, 0], moved[keep, 1]]), rcond=None)[0]
        off = np.hypot(moved[:, 0] - fit[0] - fit[2] * spots[:, 0], moved[:, 1] - fit[1] - fit[2] * spots[:, 1])
        now = off < max(0.6, np.median(off))
        if now.sum() < 8 or (now == keep).all():
            break
        keep = now
    along = off < 0.6
    still = np.hypot(moved[:, 0], moved[:, 1]) < 0.5
    dx, dy, zoom = fit
    if along.mean() < 0.55 or (still.mean() > 0.4 and along.mean() < 0.9):
        return None
    if abs(zoom) < ZOOM and np.hypot(dx, dy) < SLIDE:
        return None
    return float(zoom), float(dx), float(dy)


def slide(pair):
    """The whole picture gone sideways between two moments, however far: (0, sideways, down), or None."""
    a, b = (p.astype(np.float32) for p in pair)
    before = np.abs(a - b).mean()
    if before < 1:
        return None
    win = np.outer(np.hanning(GH), np.hanning(GW))
    f = np.fft.rfft2((a - a.mean()) * win) * np.conj(np.fft.rfft2((b - b.mean()) * win))
    peak = np.fft.irfft2(f / (np.abs(f) + 1e-3), s=(GH, GW))
    j, i = np.unravel_index(int(peak.argmax()), peak.shape)
    dy, dx = -(j if j < GH / 2 else j - GH), -(i if i < GW / 2 else i - GW)
    if np.hypot(dx, dy) < SLIDE or abs(dx) > GW * 0.4 or abs(dy) > GH * 0.4:
        return None
    # Put back by that much, it has to be the same picture again.
    y0, y1, x0, x1 = max(0, dy), min(GH, GH + dy), max(0, dx), min(GW, GW + dx)
    after = np.abs(b[y0:y1, x0:x1] - a[y0 - dy:y1 - dy, x0 - dx:x1 - dx]).mean()
    there = np.abs(b[y0:y1, x0:x1] - a[y0:y1, x0:x1]).mean()
    return (0.0, float(dx), float(dy)) if after < 0.45 * there else None


def spans(moments, gap=1.3):
    out = []
    for t, what in moments:
        if out and t - out[-1][1] <= gap:
            out[-1][1] = t
            out[-1][2].append(what)
        else:
            out.append([t, t, [what]])
    return out


def look_at_camera(film, may=()):
    """`may`: (from, to, scene, why) of the scenes that move as a whole on purpose, by "moves_whole" in demo.json."""
    x = small(film, HZ, GW, GH)
    # A second apart finds the slow moves; a quarter of a second apart, the ones that go too far in a second.
    slow = [(i, i + HZ) for i in range(0, len(x) - HZ, HZ // 2)]
    fast = [(i, i + 1) for i in range(len(x) - 1)]
    times = lambda f, k: f and tuple(v * k for v in f)
    with ThreadPoolExecutor(os.cpu_count() or 4) as ex:
        found = list(ex.map(lambda p: (p[0] / HZ, camera((x[p[0]], x[p[1]]))), slow))
        found += list(ex.map(lambda p: (p[0] / HZ, times(slide((x[p[0]], x[p[1]])) or camera((x[p[0]], x[p[1]])), HZ)), fast))
    hits = sorted((h for h in found if h[1]), key=lambda h: h[0])
    # Once can be two pictures that happen to look alike across a cut; a camera moves for longer than that.
    runs = [s for s in spans(hits) if len(s[2]) >= 2]
    names, meant = [], []
    for a, b, what in runs:
        z = float(np.median([w[0] for w in what]))
        s = float(np.median([np.hypot(w[1], w[2]) for w in what]))
        kind = f"zooms {'in' if z > 0 else 'out'}, about {abs(z) * 100:.0f}% a second" if abs(z) >= ZOOM else f"slides, about {s / GW * 100:.0f}% of its width a second"
        ok = next((m for m in may if m[0] - 1 <= a and b <= m[1] + 0.5), None)
        (meant if ok else names).append(f"{demo.clock(a)} to {demo.clock(b + 1)} it {kind}" + (f' (scene "{ok[2]}": {ok[3]})' if ok else ""))
    say("camera", not names, "; ".join(names) if names else "the picture stands still" + (" but where it is meant to move" if meant else " from start to end; only things on it move"))
    for m in meant:
        print(f"      as planned: {m}")


def look_for_flashes(film):
    """More than three flashes in a second, over a quarter of the picture: the limit of WCAG 2.3.1."""
    x = small(film, 15, 32, 18).astype(np.float32) / 255
    d = np.diff(x, axis=0)
    up, down = (d > 0.1).mean((1, 2)) > 0.25, (d < -0.1).mean((1, 2)) > 0.25
    turns = [(i, 1) for i in np.flatnonzero(up)] + [(i, -1) for i in np.flatnonzero(down)]
    turns.sort()
    alternate = [t for k, t in enumerate(turns) if k == 0 or t[1] != turns[k - 1][1]]
    bad = [alternate[k][0] / 15 for k in range(len(alternate) - 6) if alternate[k + 6][0] - alternate[k][0] <= 15]
    say("flashes", not bad, f"the picture flashes more than three times a second at {', '.join(demo.clock(s[0]) for s in spans([(b, 0) for b in bad]))}" if bad else "none")


def callouts(here, film, d, plan):
    """The picture while each callout is up: is it the right thing that is lit?"""
    at = {l["id"]: l["at"] for l in demo.lines_of(plan)}
    found = [(c, at[c["line"]]) for p in d["parts"] for s in p["scenes"] for c in (s.get("replay") or {}).get("callouts", []) if isinstance(c, dict) and c.get("line") in at]    # what is not in this film is not in `at`
    out = demo.work(here) / "callouts.jpg"
    out.unlink(missing_ok=True)
    if not found:
        return
    with tempfile.TemporaryDirectory() as tmp:
        files = []
        for i, (_, t) in enumerate(found):
            files.append(pathlib.Path(tmp) / f"{i:02d}.png")
            sound.ff("-ss", f"{t + 1.2:.3f}", "-i", film, "-frames:v", 1, "-vf", "scale=960:-2,pad=iw+8:ih+8:4:4:color=0x808080", files[-1])
        if len(files) == 1:
            sound.ff("-i", files[0], "-q:v", 4, out)
        else:
            grid = "|".join(f"{'w0' if i % 2 else 0}_{'+'.join(['h0'] * (i // 2)) or 0}" for i in range(len(files)))
            sound.ff(*[x for f in files for x in ("-i", f)], "-filter_complex", f"xstack=inputs={len(files)}:layout={grid}:fill=gray", "-q:v", 4, out)
    print(f"LOOK  {out.relative_to(here)}: is the thing that is lit the thing that is said? {', '.join(c['title'] for c, _ in found)}")


def sheets(here, film, plan):
    """Every scene near its start, in the middle and at its end."""
    scenes = demo.scenes_of(plan)
    w = demo.work(here)
    for old in w.glob("scenes-*.jpg"):
        old.unlink()
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        jobs = [(i, k, t) for i, s in enumerate(scenes) for k, t in enumerate((s["from"] + min(0.3, (s["to"] - s["from"]) / 4), (s["from"] + s["to"]) / 2, s["to"] - 0.1))]
        def grab(j):
            i, k, t = j
            sound.ff("-ss", f"{t:.3f}", "-i", film, "-frames:v", 1, "-vf", "scale=640:-2,pad=iw+8:ih+8:4:4:color=0x808080", tmp / f"{i:03d}-{k}.png")
        with ThreadPoolExecutor(6) as ex:
            list(ex.map(grab, jobs))
        made = []
        for n, a in enumerate(range(0, len(scenes), 6), 1):
            rows = range(a, min(a + 6, len(scenes)))
            files = [tmp / f"{i:03d}-{k}.png" for i in rows for k in range(3)]
            grid = "|".join(f"{'+'.join(['w0'] * k) or 0}_{'+'.join(['h0'] * r) or 0}" for r in range(len(rows)) for k in range(3))
            out = w / f"scenes-{n}.jpg"
            sound.ff(*[x for f in files for x in ("-i", f)], "-filter_complex", f"xstack=inputs={len(files)}:layout={grid}", "-q:v", 4, out)
            made.append(out)
            print(f"LOOK  {out.relative_to(here)}, top to bottom: {', '.join(scenes[i]['name'] for i in rows)}")


# ── the sound ──────────────────────────────────────────────────────────────

def db(x):
    return 20 * np.log10(np.maximum(1e-6, np.abs(x)))


def in_step(x, mix):
    """`x` moved to where it sits in the film's sound: an encoder hands it on a few samples late."""
    a, n = (0, min(len(mix), 60 * RATE))
    best = max(range(-120, 121), key=lambda lag: float(np.dot(mix[a + 200:n - 200], x[a + 200 - lag:n - 200 - lag])))
    return np.roll(x, best)


def listen(here, d, plan, film):
    w = demo.work(here)
    mix = sound.pcm(film, RATE)
    with tempfile.TemporaryDirectory() as tmp:
        v, m = pathlib.Path(tmp) / "v.wav", pathlib.Path(tmp) / "m.wav"
        sound.voice_track(here, plan, v)
        bed = sound.music_track(here, d, plan, m)
        size = len(mix)
        fit = lambda x: np.pad(x, (0, max(0, size - len(x))))[:size]
        voice = in_step(fit(sound.pcm(v, RATE)), mix)
        music = in_step(fit(sound.pcm(m, RATE)), mix) if bed else np.zeros(size, np.float32)
    # Every two seconds of the film as so much of the voice by itself and so much of the music by itself.
    step, voiced, under, alone = 2 * RATE, [], [], []
    for a in range(step, size - 2 * step, step // 2):
        y, vv, mm = mix[a:a + step], voice[a:a + step], music[a:a + step]
        spoken, played = float(vv @ vv) / step > 1e-4, float(mm @ mm) / step > 1e-7
        t = a / RATE
        if spoken and played:
            g = np.linalg.solve([[vv @ vv, vv @ mm], [vv @ mm, mm @ mm]], [y @ vv, y @ mm])
            voiced.append((t, float(db(g[0]))))
            under.append((t, float(db(g[1]))))
        elif spoken:
            voiced.append((t, float(db(y @ vv / (vv @ vv)))))
        elif played:
            alone.append((t, float(db(y @ mm / (mm @ mm)))))
    hold("voice", voiced)
    if not bed:
        say("music", None, f"no {d['music']['file']}, so there is none to measure")
        return
    if not hold("music", sorted(under + alone)):
        return
    talking = np.abs(voice) > 0.003
    gap = float(db(np.sqrt(np.square(voice[talking]).mean())) + np.median([g for _, g in voiced]) - db(np.sqrt(np.square(music[talking]).mean())) - np.median([g for _, g in under]))
    say("music under the voice", UNDER[0] <= gap <= UNDER[1], f"{gap:.1f} dB while somebody speaks ({UNDER[0]:g} to {UNDER[1]:g}: nearer it covers words, further nobody notices it)")


def hold(name, levels):
    if len(levels) < 3 or np.median([g for _, g in levels]) < -35:
        say(name, False, f"the {name} is not in the film's sound")
        return False
    g = np.array([x for _, x in levels])
    low, high = np.percentile(g, 5), np.percentile(g, 95)
    ok = high - low <= HOLD[name]
    where = [t for t, x in levels if x < np.median(g) - HOLD[name] / 2]
    say(name, ok, f"moves {high - low:.1f} dB over the film (at most {HOLD[name]:g})" + ("" if ok else f"; lower at {', '.join(demo.clock(s[0]) for s in spans([(t, 0) for t in where], 2.1)[:8])}. Something turns it down: one gain, from start to end"))
    return True


NUMERAL = re.compile(r"^(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|(twen|thir|for|fif|six|seven|eigh|nine)ty(-\w+)?|hundred|thousand|million|and|a|\d[\d,.:]*)$")


def heard(said, got):
    """How much of a line came through, by its words. Numbers are left out: a transcript writes them as digits."""
    cut = lambda s: [w for w in re.split(r"[^a-z0-9,.:-]+", re.sub("[\u2019']", "", s.lower())) if w.strip(",.:-") and not NUMERAL.match(w.strip(",.:-"))]
    want, have = [w.strip(",.:-") for w in cut(said)], [w.strip(",.:-") for w in cut(got)]
    n = 0
    for w in want:
        if w in have:
            have.remove(w)
            n += 1
    return n / len(want) if want else 1.0


def listen_to_words(film, plan):
    model, exe = os.environ.get("WHISPER_MODEL"), shutil.which("whisper-cli")
    if not exe or not model or not pathlib.Path(model).is_file():
        say("words", None, "needs whisper-cli and WHISPER_MODEL set to its model file")
        return
    lines = demo.lines_of(plan)
    with tempfile.TemporaryDirectory() as tmp:
        def one(l):
            wav = pathlib.Path(tmp) / f"{l['id']}.wav"
            sound.ff("-ss", f"{max(0, l['at'] - 0.25):.3f}", "-t", f"{l['dur'] + 0.5:.3f}", "-i", film, "-vn", "-ac", 1, "-ar", RATE, wav)
            text = subprocess.run([exe, "-m", model, "-f", str(wav), "-nt", "-np", "-t", "2"], capture_output=True, text=True).stdout.strip()
            return l["id"], heard(l["say"], text), " ".join(text.split())
        with ThreadPoolExecutor(4) as ex:
            poor = [r for r in ex.map(one, lines) if r[1] < 0.8]
    say("words", not poor, "; ".join(f'{i} ({s:.0%}): "{t}"' for i, s, t in poor) if poor else f"{len(lines)} lines, each made out over the music")


if __name__ == "__main__":
    argv = sys.argv[1:]
    slot, argv = demo.option(argv, "--slot")
    alone, quiet = "--any" in argv, "--silent" in argv
    argv = [a for a in argv if a not in ("--any", "--silent")]
    if alone:
        here, rest = pathlib.Path.cwd(), argv
    else:
        here, rest = demo.demo_dir(), demo.args(argv)
    if len(rest) != 1 or rest[0].startswith("--"):
        sys.exit("check.py <film>.mp4 [--silent] [--any]")
    film = pathlib.Path(rest[0]).resolve()
    if not film.is_file():
        sys.exit(f"No film at {film}.")
    has = bool(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", str(film)], capture_output=True, text=True).stdout.strip())
    if not alone:
        d = demo.load(here)
        plan = demo.layout(here, d)
        if slot:
            import plan as planning
            plan = demo.only(plan, planning.shorter(d, plan, float(slot))[0])
        have, want = demo.frames_of(film), round(plan["seconds"] * d["fps"])
        same = abs(have - want) <= 1
        say("length", same, f"{have} frames, and demo.json takes {want}")
    may = []
    if not alone and same:
        why = {s["id"]: s.get("moves_whole") for p in d["parts"] for s in p["scenes"]}
        may = [(s["from"], s["to"], s["id"], why[s["id"]]) for s in demo.scenes_of(plan) if why[s["id"]]]
    look_at_camera(film, may)
    look_for_flashes(film)
    if quiet:
        say("silent", not has, "there is sound in it" if has else "no sound in it, as asked")
    elif not has:
        say("sound", False, "the film has none. If it is meant to be silent, say --silent")
    else:
        i, peak = sound.loudness(film)
        say("clipping", peak <= -0.3, f"the loudest moment is {peak:.1f} dBFS, the film {i:.1f} LUFS")
        if alone:
            say("voice, music, words", None, "nothing to measure them against without demo.json and its clips")
        elif not plan["voiced"]:
            say("voice, music, words", None, "some lines have no clip in audio/vo")
        elif same:
            listen(here, d, plan, film)
            listen_to_words(film, plan)
    if not alone and same:
        sheets(here, film, plan)
        callouts(here, film, d, plan)
    bad = [n for n, ok in results if ok is False]
    print(f"{sum(ok is True for _, ok in results)} passed, {len(bad)} failed" + (f" ({', '.join(bad)})" if bad else "") + (f", {sum(ok is None for _, ok in results)} skipped" if any(ok is None for _, ok in results) else ""))
    sys.exit(1 if bad else 0)
