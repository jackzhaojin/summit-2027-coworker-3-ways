#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = []
# ///
"""Speed up the recording of a real run, for the scenes that replay one.

  python3 replay.py [SCENE ...] [--demo DIR]

For every scene with a "replay" in demo.json: takes the recording "from" and plays its "cut", a list of [from, to,
speed] in seconds of the recording, into assets/footage/<scene>.mp4. No sound, no labels: the scene draws the clock,
the speed and the callouts over it (assets/scenes/run.html), from the same numbers.
"""
import pathlib
import subprocess
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import demo

if __name__ == "__main__":
    here = demo.demo_dir()
    named = demo.args()
    d = demo.load(here)
    scenes = [s for p in d["parts"] for s in p["scenes"] if s.get("replay") and (not named or s["id"] in named)]
    if not scenes or (named and len(scenes) != len(named)):
        sys.exit("No such scene with a \"replay\" in demo.json.")
    for s in scenes:
        src, cut = here / s["replay"].get("from", ""), s["replay"].get("cut")
        if not cut:
            sys.exit(f'{s["id"]}: no "cut" in its replay.')
        if not src.is_file():
            sys.exit(f'{s["id"]}: no recording at {src}.')
        have = demo.seconds_of(src)
        if max(float(b) for _, b, _ in cut) > have + 0.5:
            sys.exit(f'{s["id"]}: the cut goes to {max(float(b) for _, b, _ in cut):g} s and the recording is {have:.1f} s long.')
        out = here / "assets/footage" / f"{s['id']}.mp4"
        out.parent.mkdir(parents=True, exist_ok=True)
        fps = d["fps"]
        parts = [f"[0:v]trim={a}:{b},setpts=(PTS-STARTPTS)/{k},fps={fps}[v{i}]" for i, (a, b, k) in enumerate(cut)]
        chain = ";".join(parts) + ";" + "".join(f"[v{i}]" for i in range(len(cut))) + f"concat=n={len(cut)}:v=1:a=0,format=yuv420p[v]"
        # Held on its last frame for a moment, so that the scene never runs out of picture.
        r = subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-filter_complex", chain.replace("format=yuv420p", "tpad=stop_mode=clone:stop_duration=1,format=yuv420p"),
                            "-map", "[v]", "-an", "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-g", str(fps), "-movflags", "+faststart", str(out)], capture_output=True, text=True)
        if r.returncode:
            sys.exit(f"ffmpeg failed: {r.stderr.strip()[-600:]}")
        run = sum(float(b) - float(a) for a, b, _ in cut)
        print(f"{out.relative_to(here)}: {demo.clock(run)} of the run in {demo.replay_seconds(s):.1f} s, at " + ", ".join(f"{float(k):g}x" for _, _, k in cut))
