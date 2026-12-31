#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = []
# ///
"""Check the plan of a demo and write its timeline. Needs no voice, no film and no key.

  python3 plan.py [--demo DIR] [--slot SECONDS]

Prints every part with its length and what there is to fix, and writes .demo/timeline.json: when every part, scene
and line starts and ends, and, for a line that has its clip, when each of its words is said. Pictures are drawn to
that file, and the other scripts cut, mix and check by the same times.

  WRONG   breaks something a person talking over the film depends on. Exit code 1
  TO DO   not decided yet
  CHECK   may be fine; look at it

--slot SECONDS  asks for another length of talk: which parts to press and which to leave, by each part's "keep"
                (1 always, 2 when there is room, 3 the first to go). Nothing is rendered again for it.
"""
import json
import pathlib
import re
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import demo

ROOM = 0.9              # how much of a slot the film may fill: a person is slower than a voice, and stops to breathe
CAMERA = re.compile(r"\b(zoom\w*|camera|pan(s|ned|ning)?|dolly|ken burns|push(es|ing)? in|pull(s|ing)? back|punch(es|ing)? in|parallax)\b", re.I)
NOT = re.compile(r"\b(no|not|never|without|nothing)\b[^.;,]*$", re.I)
CLAIM = re.compile(r"\b(every|all|always|never|nobody|the (?:first|only|best|fastest)(?! one\b)|\d+x)\b", re.I)
NUMBER = re.compile(r"\d[\d,.]*%?|\b(?:(?:four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty|hundred|thousand|million|billion|percent|half)\b[- ]?(?:and )?)+", re.I)
CLOSE = 0.88            # past this share of a slot, a person has no room left to breathe
PERSON = 2.4            # words a second of somebody saying it to a room, breaths and all; a voice is quicker
LONG = 45               # words in one line: more than a person says in one breath and remembers as one thing
CALLOUTS = 5


def numbers_in(text):
    return [m.group(0).strip(" -,.") for m in NUMBER.finditer(text)]


def check(d, plan):
    wrong, todo, look = [], [], []
    lines = {l["id"]: l["say"] for l in demo.lines_of(plan)}
    told = [str(n.get("say", "")).lower() for n in d.get("numbers", []) if n.get("from")]

    ends = {}       # where each recording has got to
    slot, length = float(d["slot"]), plan["seconds"]
    if length > slot:
        wrong.append(f"the film takes {demo.clock(length)} and the slot is {demo.clock(slot)}: cut lines, or a part")
    elif length > slot * ROOM:
        look.append(f"the film takes {demo.clock(length)} of a {demo.clock(slot)} slot. Leave a tenth of it ({demo.clock(slot * ROOM)} at most): a person is slower than the voice")

    for p, laid in zip(d["parts"], plan["parts"]):
        own = [l for s in p["scenes"] for l in s["lines"]]
        film, person = laid["to"] - laid["from"], sum(demo.words(l["say"]) for l in own) / PERSON
        lit = [c["line"] for s in p["scenes"] for c in (s.get("replay") or {}).get("callouts", []) if isinstance(c, dict) and c.get("line")] or [l["id"] for l in own[1:]]
        if film > 20 and person > film * 1.1 and lit and not any(l.get("wait") for l in own):
            look.append(f'part "{p["id"]}" is {film:.0f} s of film, and a person says it in about {person:.0f}: they fall behind the picture. "wait": true on a line where the picture changes (of {", ".join(lit)}) stops it there on the stage until the next press. It needs no new film')
    said = live(plan["parts"])
    if said > slot:
        wrong.append(f"a person needs about {demo.clock(said)} to say these words to a room, and the slot is {demo.clock(slot)}. The voice being quicker does not help them")

    for p, laid in zip(d["parts"], plan["parts"]):
        if not p.get("point"):
            todo.append(f'part "{p["id"]}": no "point", the one thing people should take from it')
        q = p.get("question") or {}
        if not (q.get("ask") and q.get("answer")):
            todo.append(f'part "{p["id"]}": no "question" with "ask" and "answer": what will somebody ask here, and what is the true answer?')
        if p.get("keep") not in (1, 2, 3):
            todo.append(f'part "{p["id"]}": no "keep" (1 always, 2 when there is room, 3 the first to go), so a shorter slot has no answer')
        for s in p["scenes"]:
            where = f'scene "{s["id"]}"'
            if not s.get("shows"):
                todo.append(f'{where}: no "shows", what is on the screen from its first frame')
            for key in ("shows", "moves"):
                for m in CAMERA.finditer(s.get(key, "")):
                    if not NOT.search(s[key][:m.start()]):
                        wrong.append(f'{where}: "{m.group(0)}" in its "{key}". The picture stands still under a person who is talking: light the thing up where it is')
                        break
            r = s.get("replay")
            if r:
                if not r.get("from"):
                    wrong.append(f'{where}: the replay has no "from": which recording or run is it?')
                cut = r.get("cut") or []
                if not cut:
                    todo.append(f'{where}: the replay has no "cut": [[from, to, speed], ...] in seconds of the recording')
                if any(float(a) != float(b) for (_, b, _), (a, _, _) in zip(cut, cut[1:])) and not r.get("jumps_said"):
                    wrong.append(f'{where}: the cut leaves some of the run out. Speed up what is dull, so that it is one run from start to end, or say what is left out and set "jumps_said"')
                before = ends.get(r.get("from"))
                if cut and before is not None and abs(float(cut[0][0]) - before) > 1 and not r.get("jumps_said"):
                    wrong.append(f'{where}: this run stopped at {before:g} s in the scene before and goes on at {float(cut[0][0]):g} s. Go on where it stopped, or say what is left out and set "jumps_said"')
                if cut:
                    ends[r.get("from")] = float(cut[-1][1])
                if any(float(k) != 1 for _, _, k in cut) and not r.get("speed_on_screen"):
                    wrong.append(f'{where}: it is sped up and "speed_on_screen" is not true: the speed is on the picture the whole time')
                if not r.get("callouts"):
                    todo.append(f'{where}: no "callouts": the three to {CALLOUTS} moments that are called out')
                elif len(r["callouts"]) > CALLOUTS:
                    wrong.append(f'{where}: {len(r["callouts"])} callouts. More than {CALLOUTS} in one run is a list; about one every half minute')
            for l in s["lines"]:
                n = demo.words(l["say"])
                if n > LONG:
                    look.append(f'line "{l["id"]}": {n} words. Split it: nobody remembers more than {LONG} as one thing')
                if re.search("[\u2010-\u2015\u2212]", l["say"]):
                    look.append(f'line "{l["id"]}": a long dash. It is not how people talk; use a full stop or a comma')
                bare = [x for x in numbers_in(l["say"]) if not any(x.lower() in t or (t and t in x.lower()) for t in told)]
                if bare:
                    todo.append(f'line "{l["id"]}": {", ".join(bare)} has no source in "numbers"')
                claims = sorted({m.group(0).lower() for m in CLAIM.finditer(l["say"])})
                if claims and l["id"] not in d.get("measured", []):
                    look.append(f'line "{l["id"]}" says {", ".join(claims)}: true as said? Then name the line in "measured"')

    name = d.get("product")
    if not name:
        todo.append('no "product": what the thing is called when it is said out loud')
    else:
        first = next((l for l in demo.lines_of(plan) if name.lower() in l["say"].lower()), None)
        opening = {l["id"] for s in d["parts"][0]["scenes"] for l in s["lines"]}
        if first is None:
            look.append(f'no line says "{name}"')
        elif first["id"] in opening:
            wrong.append(f'"{name}" is named in the first part (line "{first["id"]}"). The problem comes first: a name is an answer, and nobody has the question yet')

    for i in nameless(d, plan):
        look.append(f'part "{i}" is where people first hear what {name} is, and its "keep" lets it be dropped: make it 1, or say it again in a part that stays')

    h = d.get("honest") or {}
    if not h.get("ran") or not h.get("made_up"):
        todo.append('"honest" needs "ran" (what really ran) and "made_up" (what did not, or "nothing")')
    elif h.get("line") not in lines:
        wrong.append('"honest" names no "line" that says it out loud. People find out anyway; let them hear it from the speaker')

    if not any(s.get("replay") for p in d["parts"] for s in p["scenes"]):
        look.append("no scene is a replay of a real run: a demo that shows only drawings of the thing is a presentation about it")
    silent = [l["id"] for l in demo.lines_of(plan) if not l["voiced"]]
    if silent:
        todo.append(f"{len(silent)} of {len(lines)} lines have no clip yet, so the times are estimates")
    return wrong, todo, look


def live(parts):
    """How long a person takes over these parts: each one as long as they talk or as its picture runs, whichever is more."""
    return sum(max(p["to"] - p["from"], sum(demo.words(l["say"]) for s in p["scenes"] for l in s["lines"]) / PERSON) for p in parts)


def nameless(d, plan, kept=None):
    """The part that first says the product's name, when it can go (or is not in `kept`): without it the room watches a
    demo of something nobody has told them about. The end alone does not count: by then it is too late."""
    name = (d.get("product") or "").lower()
    keep = {p["id"]: p.get("keep", 2) for p in d["parts"]}
    saying = [p["id"] for p in plan["parts"][:-1] if name and any(name in l["say"].lower() for s in p["scenes"] for l in s["lines"])]
    if not saying or any((i in kept) if kept is not None else keep[i] == 1 for i in saying):
        return []
    return saying[:1]


def fits(plan, ids, slot):
    """Do these parts fit: the film with a tenth to spare, and a person saying them?"""
    parts = [p for p in plan["parts"] if p["id"] in ids]
    return sum(p["to"] - p["from"] for p in parts) <= slot * ROOM and live(parts) <= slot


def shorter(d, plan, slot):
    """Which parts to press for another slot, so that the film fits and so does a person saying it: the least needed go
    first, the longest of them before the others."""
    keep = {p["id"]: p.get("keep", 2) for p in d["parts"]}
    long = {p["id"]: p["to"] - p["from"] for p in plan["parts"]}
    left = [p["id"] for p in plan["parts"]]
    while not fits(plan, left, slot):
        can = [i for i in left if keep[i] > 1]
        if not can:
            break
        left.remove(max(can, key=lambda i: (keep[i], long[i])))
    return left, sum(long[i] for i in left)


def word_times(here, line):
    """When each word of a voiced line is said, from its clip's character times."""
    f = demo.clip(here, line).with_suffix(".json")
    if not f.exists():
        return []
    a = json.loads(f.read_text(encoding="utf-8"))
    out, word, start, end = [], "", 0.0, 0.0
    for c, s, e in list(zip(a["characters"], a["character_start_times_seconds"], a["character_end_times_seconds"])) + [(" ", 0, 0)]:
        if c.isspace():
            if word:
                out.append([word, round(line["at"] + start, 3), round(line["at"] + end, 3)])
            word = ""
        else:
            start = s if not word else start
            word, end = word + c, e
    return out


if __name__ == "__main__":
    here = demo.demo_dir()
    asked, rest = demo.option(demo.args(), "--slot")
    d = demo.load(here)
    plan = demo.layout(here, d)

    print(f"{demo.file_name(d)}: {demo.clock(plan['seconds'])} in {len(plan['parts'])} parts, for a slot of {demo.clock(float(d['slot']))}"
          + ("" if plan["voiced"] else " (estimated: not every line has its voice)") + f". A person takes about {demo.clock(live(plan['parts']))} over it")
    for i, (p, laid) in enumerate(zip(d["parts"], plan["parts"]), 1):
        n = sum(demo.words(l["say"]) for s in laid["scenes"] for l in s["lines"])
        print(f"  {i}  {demo.clock(laid['from']):>5}  {laid['to'] - laid['from']:5.0f} s  keep {p.get('keep', '?')}  {len(laid['scenes'])} scenes, {n:3d} words  {p['name']}")

    if asked:
        ids, total = shorter(d, plan, float(asked))
        order = [p["id"] for p in d["parts"]]
        out = [p["name"] for p in d["parts"] if p["id"] not in ids]
        print(f"For {demo.clock(float(asked))}: press {', '.join(str(order.index(i) + 1) for i in ids)} ({demo.clock(total)} of film, about {demo.clock(live([p for p in plan['parts'] if p['id'] in ids]))} for a person). Leave out: {', '.join(out) or 'nothing'}."
              + ("" if fits(plan, ids, float(asked)) else ' STILL TOO LONG for a person to say, with only the "keep": 1 parts left: lines have to go, and which ones is the speaker\'s to say.'))
        if fits(plan, ids, float(asked)) and live([p for p in plan["parts"] if p["id"] in ids]) > float(asked) * CLOSE:
            print("  That is close, with no time for a pause. Tell the speaker so, and agree now on one line to leave out if they run over.")
        for i in nameless(d, plan, ids):
            print(f'  Then nobody hears what {d["product"]} is before the demo of it: that is said in "{next(p["name"] for p in d["parts"] if p["id"] == i)}". Keep that part and leave another out, or have the speaker say it in a sentence.')

    for l in demo.lines_of(plan):
        if l["voiced"]:
            l["words"] = word_times(here, l)
    f = demo.work(here) / "timeline.json"
    f.write_text(json.dumps(plan, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"wrote {f.relative_to(here)}")

    wrong, todo, look = check(d, plan)
    for tag, found in (("WRONG", wrong), ("TO DO", todo), ("CHECK", look)):
        for x in found:
            print(f"{tag}  {x}")
    if not wrong and not todo:
        print("The plan holds together.")
    sys.exit(1 if wrong else 0)
