#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = ["numpy"]
# ///
"""Put the voice and the music under the silent film of the demo: one MP4 that plays by itself, for watching it whole
and for when the speaker cannot be there.

  python3 sound.py <silent film>.mp4 [-o OUT.mp4] [--slot SECONDS] [--demo DIR]
                                                     default: films/<date>-<name>-<version>.mp4

--slot makes it for a shorter talk, from the parts player.py would pick for that slot, one after the other.
The picture is copied, not encoded again (with --slot it is cut and joined, so it is). Each sound gets one gain, from the first second to the last: the voice at
-16 LUFS, the music "under" dB below it (demo.json "music", 7.5 without it). The music is not turned down when somebody
speaks, and neither sound goes through a limiter that hears the other. A bed that keeps getting quieter and louder
pulls the ear off the voice. When a line is hard to hear, raise "under" for the whole film.

Lines that came back louder or softer than the others are first brought to the level of the middle one (6 dB at most).
A demo with no music file gets the voice alone, and says so.
"""
import json
import pathlib
import re
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import demo

VOICE = -16.0
PEAK = -1.5         # dBFS, before the encoder adds its own
SWELL = 6.0             # dB a track may go up and down by itself before somebody hears it as the music being turned
RATE = 48000


def ff(*args):
    r = subprocess.run(["ffmpeg", "-y", "-v", "error", *map(str, args)], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"ffmpeg failed: {r.stderr.strip()[-600:]}")


def loudness(path):
    """(integrated LUFS, true peak in dBFS)"""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
    i, p = re.findall(r"I:\s+(-?[\d.]+) LUFS", r), re.findall(r"Peak:\s+(-?[\d.]+|-inf) dBFS", r)
    if not i:
        sys.exit(f"{path} has no sound to measure.")
    return float(i[-1]), float(p[-1]) if p and p[-1] != "-inf" else -99.0


def pcm(path, rate=RATE, before=()):
    import numpy as np
    r = subprocess.run(["ffmpeg", "-v", "error", *before, "-i", str(path), "-vn", "-ac", "1", "-ar", str(rate), "-f", "f32le", "-"], capture_output=True)
    if r.returncode:
        sys.exit(f"ffmpeg cannot read {path}: {r.stderr.decode()[-300:]}")
    return np.frombuffer(r.stdout, np.float32).copy()


def speech_db(x, rate=RATE):
    import numpy as np
    k = rate // 20
    p = np.square(x[: len(x) // k * k].reshape(-1, k)).mean(1) if len(x) >= k else np.array([1e-12])
    return float(10 * np.log10(p[p > p.max() * 1e-3].mean() + 1e-12))


def voice_track(here, plan, out, only=None):
    """Every line where the plan has it, at one level, as a WAV as long as the film. `only`: the ids to put in."""
    import numpy as np
    lines = [l for l in demo.lines_of(plan) if only is None or l["id"] in only]
    silent = [l["id"] for l in lines if not l["voiced"]]
    if silent:
        sys.exit(f"No clip in audio/vo for {', '.join(silent)}: make the voice first (voice.py).")
    if not lines:
        sys.exit("The demo has no lines to say.")
    clips = [pcm(demo.clip(here, l)) for l in lines]
    levels = [speech_db(c) for c in clips]
    middle = sorted(levels)[len(levels) // 2]
    x = np.zeros(int(round(plan["seconds"] * RATE)) + RATE, np.float32)
    for l, c, db in zip(lines, clips, levels):
        a = int(round(l["at"] * RATE))
        c = c * 10 ** (max(-6.0, min(6.0, middle - db)) / 20)
        x[a:a + len(c)] += c[: max(0, len(x) - a)]
    x = x[: int(round(plan["seconds"] * RATE))]
    with tempfile.TemporaryDirectory() as tmp:
        dry = pathlib.Path(tmp) / "dry.f32"
        dry.write_bytes(x.tobytes())
        raw = ["-f", "f32le", "-ar", RATE, "-ac", 1, "-i", dry]
        flat = pathlib.Path(tmp) / "flat.wav"
        ff(*raw, "-c:a", "pcm_f32le", flat)
        ff(*raw, "-af", f"volume={VOICE - loudness(flat)[0]:.2f}dB,alimiter=limit=0.74:level=0:attack=2:release=40:latency=1", "-ac", 2, "-c:a", "pcm_s16le", out)


def slow_level(x, rate=RATE):
    """How loud a track is over the three seconds around each half second, in dB, and the times of those points."""
    import numpy as np
    at = np.arange(0, max(1, len(x)), rate // 2)
    total = np.concatenate([[0.0], np.cumsum(np.square(x, dtype=np.float64))])
    a, b = np.clip(at - rate * 3 // 2, 0, len(x)), np.clip(at + rate * 3 // 2, 0, len(x))
    return at, 10 * np.log10((total[b] - total[a]) / np.maximum(1, b - a) + 1e-9)


def swell(path):
    """How far the track goes up and down by itself, in dB, leaving out its quietest and loudest twentieth."""
    import numpy as np
    level = slow_level(pcm(path))[1]
    return float(np.percentile(level, 95) - np.percentile(level, 5))


def evened(f, out):
    """The track with its own slow swells taken out, at most 9 dB each way. The beat and the attack stay as they are."""
    import numpy as np
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-vn", "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True)
    x = np.frombuffer(r.stdout, np.float32).reshape(-1, 2).copy()
    at, level = slow_level(x.mean(1))
    gain = np.interp(np.arange(len(x)), at, np.clip(np.median(level) - level, -9, 9))
    x *= (10 ** (gain / 20)).astype(np.float32)[:, None]
    raw = out.with_suffix(".f32")
    raw.write_bytes(x.tobytes())
    ff("-f", "f32le", "-ar", RATE, "-ac", 2, "-i", raw, "-c:a", "pcm_f32le", out)
    raw.unlink()
    return out


def music_track(here, d, plan, out):
    """The bed at its one level, played again from the top when it is shorter than the film, faded at the two ends. The
    last fade waits for the last word: under it, it would be music turned down while somebody speaks."""
    seconds = plan["seconds"]
    said = max((l["at"] + l["dur"] for l in demo.lines_of(plan)), default=0)
    fade = min(max(seconds - 2.5, said), seconds - 0.6)
    f = here / d["music"]["file"]
    if not f.exists():
        return False
    if d["music"].get("even"):
        f = evened(f, out.with_name("music-even.wav"))
    gain = VOICE - float(d["music"]["under"]) - loudness(f)[0]
    ff("-stream_loop", -1, "-i", f, "-af", f"aformat=sample_rates={RATE}:channel_layouts=stereo,volume={gain:.2f}dB,atrim=0:{seconds:.3f},"
       f"afade=t=in:d=0.8,afade=t=out:st={max(0, fade):.3f}:d={seconds - fade:.3f}", "-c:a", "pcm_s16le", out)
    return True


if __name__ == "__main__":
    here = demo.demo_dir()
    out, rest = demo.option(demo.args(), "-o")
    slot, rest = demo.option(rest, "--slot")
    if len(rest) != 1:
        sys.exit("sound.py <silent film>.mp4 [-o OUT.mp4] [--slot SECONDS]")
    film = pathlib.Path(rest[0]).resolve()
    d = demo.load(here)
    plan = demo.layout(here, d)
    demo.must_match(film, d, plan)
    out = pathlib.Path(out).resolve() if out else here / "films" / f"{demo.file_name(d)}{demo.slot_name(slot) if slot else ''}.mp4"
    if out.exists():
        sys.exit(f"{out} is there already, and a finished film is never written over: give demo.json the next version.")
    out.parent.mkdir(parents=True, exist_ok=True)
    w = demo.work(here)
    if slot:
        import plan as planning
        ids, _ = planning.shorter(d, plan, float(slot))
        kept = [p for p in plan["parts"] if p["id"] in ids]
        n, cuts = len(kept), [(round(p["from"] * d["fps"]), round(p["to"] * d["fps"])) for p in kept]
        ff("-i", film, "-filter_complex", f"[0:v]split={n}" + "".join(f"[s{i}]" for i in range(n)) + ";" + ";".join(f"[s{i}]trim=start_frame={a}:end_frame={b},setpts=PTS-STARTPTS[p{i}]" for i, (a, b) in enumerate(cuts))
           + ";" + "".join(f"[p{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=0[v]", "-map", "[v]", "-an", "-r", d["fps"], "-c:v", "libx264", "-crf", 16, "-pix_fmt", "yuv420p", w / "shorter.mp4")
        film, plan = w / "shorter.mp4", demo.only(plan, ids)
        print(f"For {demo.clock(float(slot))}: {', '.join(p['name'] for p in kept)}, {demo.clock(plan['seconds'])}")
    voice_track(here, plan, w / "voice.wav")
    bed = music_track(here, d, plan, w / "music.wav")
    if bed:
        # Added up, and when the sum would be too loud both go down by one and the same gain, for the whole film. A
        # limiter here would hear the two together, and turn the music down at every loud word.
        both = "[0:a][1:a]amix=inputs=2:normalize=0:duration=first"
        ff("-i", w / "voice.wav", "-i", w / "music.wav", "-filter_complex", both + "[a]", "-map", "[a]", "-c:a", "pcm_f32le", w / "mix.wav")
        over = loudness(w / "mix.wav")[1] - PEAK
        if over > 0:
            ff("-i", w / "voice.wav", "-i", w / "music.wav", "-filter_complex", f"{both},volume={-over:.2f}dB[a]", "-map", "[a]", "-c:a", "pcm_f32le", w / "mix.wav")
    ff("-i", film, "-i", w / ("mix.wav" if bed else "voice.wav"), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "224k", "-movflags", "+faststart", out)
    i, peak = loudness(out)
    print(f"{out}: {len(demo.lines_of(plan))} lines, " + (f"music {d['music']['under']} dB under the voice, both held at one level" if bed else f"the voice alone (no {d['music']['file']})")
          + f"; {i:.1f} LUFS, peak {peak:.1f} dBFS")
    if bed and not d["music"].get("even") and (own := swell(here / d["music"]["file"])) > SWELL:
        print(f'  The track itself goes up and down by {own:.0f} dB, so it will not sound like one level: "even": true in "music" takes that out, or use a steadier track.')
