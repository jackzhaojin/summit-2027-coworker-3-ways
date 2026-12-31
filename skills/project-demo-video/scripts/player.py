#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = ["numpy"]
# ///
"""Cut the silent film into the parts of the demo, and write two folders that a browser opens from a disk, with no
server and no network:

  films/<date>-<name>-<version>-stage/       silent. The one to talk over
  films/<date>-<name>-<version>-rehearse/    the same pictures with the voice in them. The one to watch and learn from

  python3 player.py <silent film>.mp4 [--stage | --rehearse] [--one-file] [--slot SECONDS] [--demo DIR]

  --stage, --rehearse   only that one. Without a voice (audio/vo) only the stage folder can be made
  --one-file            one page with the clips inside it, films/<...>-stage.html, and no folder: for a computer that is
                        not this one, where a page copied without its clips is a black screen
  --slot SECONDS        only the parts that fit another length of talk, picked by each part's "keep" as plan.py picks
                        them; the folder's name says how long. The film is the same one: nothing is rendered again

Each folder has one page, one MP4 for each part and, for a part with a "hold" (a short loop, demo.json), that loop.
Space starts a part, stops it and goes on; at the end of a part the picture waits. It also waits before a
line that has "wait": true in demo.json, for a long part in which a person falls behind the picture: on the stage, and in
the rehearse page once its voice is off and the speaker says it alone. The page lists every key ("?").
Open it once in the browser it will be shown in, on the machine it will be shown from.
"""
import base64
import json
import pathlib
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import demo
import plan as planning
import sound

PAGE = pathlib.Path(__file__).resolve().parent.parent / "assets/player.html"


def cut(film, fps, part, out, voice=None):
    a, b = round(part["from"] * fps), round(part["to"] * fps)
    # A quarter of a frame early, so that the first frame kept is this one. A key frame a second, so that seeking is quick.
    sound_in = ["-ss", f"{a / fps:.6f}", "-t", f"{(b - a) / fps:.6f}", "-i", voice, "-map", "0:v:0", "-map", "1:a:0", "-c:a", "aac", "-b:a", "192k"] if voice else ["-map", "0:v:0", "-an"]
    sound.ff("-ss", f"{max(0, (a - 0.25) / fps):.6f}", "-i", film, *sound_in, "-frames:v", b - a, "-c:v", "libx264", "-preset", "medium", "-crf", 17,
             "-g", fps, "-pix_fmt", "yuv420p", "-movflags", "+faststart", out)
    return (b - a) / fps


def folder(here, d, laid, film, voice, name, one_file=False):
    page = here / "films" / (f"{name}.html" if one_file else f"{name}/{name}.html")
    there = page if one_file else page.parent
    if there.exists():
        sys.exit(f"{there} is there already, and a finished cut is never written over: give demo.json the next version.")
    out = demo.work(here) / "one-file" / name if one_file else page.parent
    page.parent.mkdir(parents=True, exist_ok=True)
    (out / "clips").mkdir(parents=True, exist_ok=True)
    fps, parts = d["fps"], laid["parts"]
    of = {p["id"]: p for p in d["parts"]}
    with ThreadPoolExecutor(3) as ex:
        seconds = list(ex.map(lambda ip: cut(film, fps, ip[1], out / "clips" / f"{ip[0] + 1:02d}.mp4", voice), enumerate(parts)))
    clips = []
    for i, (p, s) in enumerate(zip(parts, seconds)):
        c = {"play": f"clips/{i + 1:02d}.mp4", "seconds": round(s, 4), "name": p["name"],
             "sections": [{"name": x["name"], "from": round(x["from"] - p["from"], 3)} for x in p["scenes"]]}
        if voice:       # the words are for whoever is learning them; the stage folder does not carry the script
            c["lines"] = [{"say": l["say"], "at": round(l["at"] - p["from"], 3)} for x in p["scenes"] for l in x["lines"]]
        waits = {l["id"] for x in of[p["id"]]["scenes"] for l in x["lines"] if l.get("wait")}
        c["waits"] = [round(l["at"] - p["from"] - 0.15, 3) for x in p["scenes"] for l in x["lines"] if l["id"] in waits]
        hold = of[p["id"]].get("hold")
        if hold:
            sound.ff("-i", here / hold, "-an", "-c:v", "libx264", "-crf", 17, "-pix_fmt", "yuv420p", "-movflags", "+faststart", out / "clips" / f"{i + 1:02d}-hold.mp4")
            c["hold"] = f"clips/{i + 1:02d}-hold.mp4"
        clips.append(c)
    data = {"title": d.get("title", d["name"]), "version": d["version"], "date": d["date"], "fps": fps, "width": d["width"], "height": d["height"], "voice": bool(voice), "slot": float(d["slot"]), "clips": clips}
    files = [c[k] for c in clips for k in ("play", "hold") if k in c] if one_file else []
    packed = "".join(f'<script type="text/plain" data-clip="{f}">{base64.b64encode((out / f).read_bytes()).decode()}</script>\n' for f in files)
    text = PAGE.read_text(encoding="utf-8").replace("/*DEMO*/ null", json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")).replace("<!--CLIPS-->", packed)
    page.write_text(text, encoding="utf-8")
    print(f"{page}\n  {'with the voice, to rehearse with' if voice else 'silent, to talk over'}: {len(clips)} parts, {demo.clock(sum(seconds))}"
          + (f", all in this one file of {page.stat().st_size / 1e6:.0f} MB" if one_file else ""))


if __name__ == "__main__":
    here = demo.demo_dir()
    slot, rest = demo.option(demo.args(), "--slot")
    only, one_file = [a for a in rest if a in ("--stage", "--rehearse")], "--one-file" in rest
    rest = [a for a in rest if a not in only and a != "--one-file"]
    if len(rest) != 1 or rest[0].startswith("--"):
        sys.exit("player.py <silent film>.mp4 [--stage | --rehearse] [--one-file] [--slot SECONDS]")
    film = pathlib.Path(rest[0]).resolve()
    d = demo.load(here)
    laid = demo.layout(here, d)
    demo.must_match(film, d, laid)
    name = demo.file_name(d)
    if slot:
        ids, total = planning.shorter(d, laid, float(slot))
        if total > float(slot):
            sys.exit(f'The parts with "keep": 1 take {demo.clock(total)} and do not fit {demo.clock(float(slot))}.')
        order = [p["id"] for p in laid["parts"]]
        print(f"For {demo.clock(float(slot))}: parts {', '.join(str(order.index(i) + 1) for i in ids)} of {len(order)}, {demo.clock(total)}")
        laid = {**laid, "parts": [p for p in laid["parts"] if p["id"] in ids]}
        name += demo.slot_name(slot)
        d = {**d, "slot": float(slot)}
    if "--rehearse" not in only or "--stage" in only:
        folder(here, d, laid, film, None, f"{name}-stage", one_file)
    if "--stage" not in only or "--rehearse" in only:
        if not laid["voiced"] and not only:
            print("No rehearse folder: some lines have no clip in audio/vo yet.")
        else:
            whole = demo.layout(here, d)
            voice = demo.work(here) / "voice.wav"
            sound.voice_track(here, whole, voice)
            folder(here, d, laid, film, voice, f"{name}-rehearse", one_file)
