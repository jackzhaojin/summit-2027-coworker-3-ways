#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = []
# ///
"""Say the lines of the demo with ElevenLabs: one clip per line, audio/vo/<line id>.mp3, with its character times
beside it in <line id>.json. This is the only script that spends anything.

  python3 voice.py --dry-run [PART ...]   what would be said and how many characters it is. No call, no key needed
  python3 voice.py [PART ...]             say the lines that have no clip yet, a part of the demo in one request
  python3 voice.py --alone LINE ...       say each of these lines in a request of its own
  python3 voice.py --try NAME [PART]      the first part (or the one named) with another voice or other settings, from
                                          "voice.candidates": audio/try/NAME-<line id>.mp3, for the speaker to choose by ear
  --demo DIR                              the demo's folder

A clip that is there is never made again, whatever its line says now: the speaker has heard it. A line said another
way gets a new id. To have a line said once more, move its two files away.

A part is one request because lines said one by one come back like different takes. What comes back is kept as it
came (audio/raw/), then cut between its lines at the quietest moment before the next line's first sound. Where there
is no pause to cut at, neither line gets a clip and both are named: say those with --alone.

From demo.json, "voice":
  "model", "settings"   sent as they are ("eleven_v4", stability 0.5, similarity 0.75 without them)
  "voice_id"            or, for a cloned voice, ELEVENLABS_VOICE_ID in the environment or a .env file, so that the id
                        is not in a file somebody publishes
  "tempo"               speeds every clip up after it comes back, at the same pitch (1.1 is a little brisker)
  "lead_in"             a sentence said first in every request and cut off: it takes the sound a request opens on
  "respell"             {"live": "lyve"}: words sent another way because the voice says them wrong

The key is ELEVENLABS_API_KEY, in the environment or a .env file in the demo's folder or one of the four above it.
It is never printed.
"""
import array
import base64
import json
import math
import os
import pathlib
import re
import subprocess
import sys
import urllib.error
import urllib.request

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import demo

SEP = "\n\n"
RATE = 44100
BACK, AHEAD = 0.30, 0.10    # a cut is looked for from this long before the next line's first sound to this long after it
WINDOW, NEAR = 0.03, 6      # it is the middle of the quietest 30 ms there: of the moments within 6 dB of that, the one nearest the first sound
PAUSE = 25                  # dB under the speech: less than this is no pause, and nothing is cut


def find(name, here):
    if os.environ.get(name):
        return os.environ[name]
    for folder in [here, *list(here.parents)[:4]]:
        env = folder / ".env"
        for l in env.read_text(encoding="utf-8").splitlines() if env.is_file() else []:
            m = re.match(rf"\s*(?:export\s+)?{name}\s*=\s*(.+)", l)
            if m and m.group(1).strip().strip("\"'"):
                return m.group(1).strip().strip("\"'")
    return None


def ask(here, voice, text):
    key = find("ELEVENLABS_API_KEY", here) or sys.exit("No ELEVENLABS_API_KEY in the environment or a .env file. Nothing was made.")
    named = voice.get("voice_id")
    who = (named if named and not str(named).startswith("YOUR_") else find("ELEVENLABS_VOICE_ID", here)) or sys.exit(
        'No voice: put "voice_id" in demo.json, or ELEVENLABS_VOICE_ID in the environment or a .env file. Nothing was made.')
    body = {"text": text, "model_id": voice.get("model", "eleven_v4"),
            "voice_settings": voice.get("settings", {"stability": 0.5, "similarity_boost": 0.75})}
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{who}/with-timestamps?output_format=mp3_44100_128",
                                 data=json.dumps(body).encode(), headers={"xi-api-key": key, "Content-Type": "application/json", "User-Agent": "demo-video-scripts/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        sys.exit(f"ElevenLabs answered {e.code}: {e.read().decode(errors='replace')[:300]}")


def samples(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "s16le", "-ac", "1", "-ar", str(RATE), "-"], capture_output=True, check=True).stdout
    x = array.array("h")
    x.frombytes(raw[: len(raw) // 2 * 2])
    if sys.byteorder == "big":
        x.byteswap()
    return x


def level(x):
    return 10 * math.log10(sum(v * v for v in x) / max(1, len(x)) / 32768 ** 2 + 1e-12)


def speech_level(x):
    """The level where somebody is speaking: 50 ms at a time, what is within 30 dB of the loudest."""
    k = RATE // 20
    p = [level(x[i:i + k]) for i in range(0, len(x) - k + 1, k)] or [-120.0]
    loud = [10 ** (v / 10) for v in p if v > max(p) - 30]
    return 10 * math.log10(sum(loud) / len(loud))


def quietest(x, lo, hi, first):
    """(second, dB) of the quietest WINDOW that starts between lo and hi seconds, or (None, None) when there is no room.
    Of the moments nearly as quiet as that, the one nearest `first`, the next line's first sound: a breath after a line
    stays with that line, and the next clip does not open on silence."""
    w, step = int(WINDOW * RATE), RATE // 500
    a, b = max(0, int(lo * RATE)), min(len(x) - int(WINDOW * RATE), int(hi * RATE))
    if b < a:
        return None, None
    power = [0]
    for v in x[a:b + w]:
        power.append(power[-1] + v * v)
    found = [(10 * math.log10((power[i - a + w] - power[i - a]) / w / 32768 ** 2 + 1e-12), i) for i in range(a, b + 1, step)]
    floor = max(min(found)[0], -75)
    best = min((i for db, i in found if db <= floor + NEAR), key=lambda i: abs((i + w / 2) / RATE - first))
    return (best + w / 2) / RATE, level(x[best:best + w])


def spoken(voice, text):
    for word, as_ in voice.get("respell", {}).items():
        text = re.sub(rf"\b{re.escape(word)}\b", as_, text)
    return text


def say(here, voice, name, lines, folder, prefix=""):
    """Say these lines in one request and cut them apart. Returns {line id: why it has no clip}."""
    lead = (voice.get("lead_in") or "").strip()
    texts = ([lead] if lead else []) + [spoken(voice, l["say"]) for l in lines]
    d = ask(here, voice, SEP.join(texts))
    raw = here / "audio/raw"
    raw.mkdir(parents=True, exist_ok=True)
    n = len(list(raw.glob(f"{name}-*.mp3"))) + 1
    sent = raw / f"{name}-{n}.mp3"
    sent.write_bytes(base64.b64decode(d["audio_base64"]))
    sent.with_suffix(".json").write_text(json.dumps(d["alignment"]), encoding="utf-8")
    return cut(voice, sent, [None] * bool(lead) + [l["id"] for l in lines], folder, prefix)


def cut(voice, sent, ids, folder, prefix=""):
    """One clip per line out of one request, in `folder`. An id of None is the lead-in: said and thrown away."""
    al = json.loads(sent.with_suffix(".json").read_text(encoding="utf-8"))
    ch, st, en = al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]
    said = "".join(ch).split(SEP)
    if len(said) != len(ids):
        return {i: f"the request came back as {len(said)} pieces, not {len(ids)}" for i in ids if i}
    x = samples(sent)
    speech, total = speech_level(x), len(x) / RATE
    spans, o = [], 0
    for text in said:
        spans.append((o, o + len(text)))
        o += len(text) + len(SEP)
    edges = [0.0]
    for (a, b), (c, _) in zip(spans, spans[1:]):
        letter = next((j for j in range(b - 1, a - 1, -1) if ch[j].isalnum()), b - 1)
        t, db = quietest(x, max(st[c] - BACK, en[letter]), st[c] + AHEAD, st[c])
        edges.append(t if t is not None and speech - db >= PAUSE else None)
    edges.append(total)
    tempo, left = float(voice.get("tempo") or 1), {}
    # Through a WAV: ffmpeg can refuse to go from MP3 to MP3 when the piece is short ("inadequate AVFrame plane padding").
    wav = sent.with_suffix(".cut.wav")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(sent), "-ac", "1", "-ar", str(RATE), str(wav)], check=True)
    folder.mkdir(parents=True, exist_ok=True)
    for (a, b), i, t0, t1 in zip(spans, ids, edges, edges[1:]):
        if i is None:
            continue
        if t0 is None or t1 is None:
            left[i] = "no pause " + " or ".join(w for w, t in (("before it", t0), ("after it", t1)) if t is None)
            continue
        mp3 = folder / f"{prefix}{i}.mp3"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", f"{t0:.3f}", "-to", f"{t1:.3f}", "-i", str(wav),
                        "-af", f"afade=t=in:d=0.008,afade=t=out:st={max(0, t1 - t0 - 0.012):.3f}:d=0.012" + (f",atempo={tempo}" if tempo != 1 else ""),
                        "-ac", "1", "-ar", str(RATE), "-c:a", "libmp3lame", "-b:a", "192k", str(mp3)], check=True)
        at = lambda v: round(max(0.0, min(v, t1) - t0) / tempo, 4)
        mp3.with_suffix(".json").write_text(json.dumps({"characters": ch[a:b], "character_start_times_seconds": [at(v) for v in st[a:b]],
                                                        "character_end_times_seconds": [at(v) for v in en[a:b]]}), encoding="utf-8")
        print(f"  ok {mp3.name}: {(t1 - t0) / tempo:.2f} s")
    wav.unlink()
    return left


if __name__ == "__main__":
    here = demo.demo_dir()
    trying, rest = demo.option(demo.args(), "--try")
    dry, alone = "--dry-run" in rest, "--alone" in rest
    named = [a for a in rest if not a.startswith("--")]
    unknown = [a for a in rest if a.startswith("--") and a not in ("--dry-run", "--alone")]
    if unknown:
        sys.exit(f"No option {', '.join(unknown)}. See --help.")
    d = demo.load(here)
    parts = {p["id"]: [l for s in p["scenes"] for l in s["lines"]] for p in d["parts"]}
    every = {l["id"]: l for ls in parts.values() for l in ls}
    voice = d["voice"]
    if trying:
        if trying not in voice.get("candidates", {}):
            sys.exit(f'No "{trying}" in "voice.candidates" of demo.json (there: {", ".join(voice.get("candidates", {})) or "none"}).')
        voice = {**voice, **voice["candidates"][trying]}
        named = named[:1] or [d["parts"][0]["id"]]
    bad = [n for n in named if n not in (every if alone else parts)]
    if bad:
        sys.exit(f"No {'line' if alone else 'part'} called {', '.join(bad)} in demo.json.")
    has = lambda l: demo.clip(here, l).exists() and demo.clip(here, l).with_suffix(".json").exists()
    if alone:
        jobs = [(i, [every[i]]) for i in named if not has(every[i])]
    else:
        jobs = [(n, [l for l in ls if trying or not has(l)]) for n, ls in parts.items() if not named or n in named]
        jobs = [(n, ls) for n, ls in jobs if ls]
    size = lambda ls: len(SEP.join([voice.get("lead_in") or ""] + [spoken(voice, l["say"]) for l in ls]))
    for n, ls in jobs:
        print(f"{n}: {', '.join(l['id'] for l in ls)} ({size(ls)} characters)")
    print(f"{sum(len(ls) for _, ls in jobs)} lines to say in {len(jobs)} requests, {sum(size(ls) for _, ls in jobs)} characters; {sum(has(l) for l in every.values())} of {len(every)} lines have their clip")
    if dry:
        sys.exit(0)
    left = {}
    for n, ls in jobs:
        print(n)
        if trying:
            left.update(say(here, voice, f"try-{trying}-{n}", ls, here / "audio/try", f"{trying}-"))
        else:
            left.update(say(here, voice, n, ls, here / "audio/vo"))
    for i, why in left.items():
        print(f"NO CLIP  {i}: {why}. Say it by itself: voice.py --alone {i}")
    sys.exit(1 if left else 0)
