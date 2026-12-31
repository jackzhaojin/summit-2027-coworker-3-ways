#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = []
# ///
"""Does the right skill fire? Every query of trigger-eval.json is asked in a fresh `claude -p`, in a project that has this
skill and its neighbours in it and stand-ins for the files the query names (with none, a careful session looks for them,
finds nothing and asks, which says nothing about the skill). The skill it reaches for first is written down. A skill tested alone looks
better than it is: the mistakes that matter are the ones where a neighbour should have had it.

  python3 trigger_eval.py [--runs N] [--model ID] [--with DIR ...] [--out FILE] [--only N,N] [--set FILE]

--set    another list of queries, such as trigger-eval-unseen.json, which the description was never tuned on
--with   more skill folders to offer beside this one (default: the other *-video skills next to it)

The session may look at files and load a skill, and nothing else. It is stopped as soon as it has chosen. These are
real model runs on whatever account `claude` is signed in to.
"""
import argparse
import json
import pathlib
import shutil
import subprocess
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor

HERE = pathlib.Path(__file__).resolve().parent
SKILL = HERE.parent


def ask(base, number, item, model, limit=150):
    """One query in a project of its own: the skills, and stand-ins for the files the query names."""
    project = base / f"q{number}"
    if not project.exists():
        shutil.copytree(base / "skills", project / ".claude/skills")
        for f, text in item.get("files", {}).items():
            (project / f).parent.mkdir(parents=True, exist_ok=True)
            (project / f).write_text(text)
    query = item["query"]
    cmd = ["claude", "-p", query, "--output-format", "stream-json", "--verbose", "--max-turns", "6", "--allowedTools", "Skill", "Read", "Glob", "Grep", "LS",
           "--disallowedTools", "Bash", "Write", "Edit", "WebFetch", "WebSearch", "Agent", "Task"] + (["--model", model] if model else [])
    p = subprocess.Popen(cmd, cwd=project, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    start = time.time()
    try:
        for line in p.stdout:
            try:
                e = json.loads(line)
            except ValueError:
                continue
            if e.get("type") == "assistant":
                for c in e["message"].get("content", []):
                    if c.get("type") == "tool_use" and c.get("name") == "Skill":
                        return c["input"].get("skill", "?").split(":")[-1]
            if e.get("type") == "result":
                return None if not e.get("is_error") or e.get("subtype") == "error_max_turns" else "ERROR"
            if time.time() - start > limit:
                return None
        return "ERROR"
    finally:
        p.kill()
        p.wait()


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--runs", type=int, default=1)
    a.add_argument("--model")
    a.add_argument("--with", dest="others", nargs="*")
    a.add_argument("--out")
    a.add_argument("--only")
    a.add_argument("--set", default="trigger-eval.json")
    a.add_argument("--jobs", type=int, default=4)
    o = a.parse_args()
    queries = json.loads((HERE / o.set).read_text())
    if o.only:
        queries = [queries[int(i) - 1] for i in o.only.split(",")]
    others = [pathlib.Path(x) for x in o.others] if o.others is not None else [p for p in SKILL.parent.glob("*-video") if p != SKILL and (p / "SKILL.md").is_file()]
    with tempfile.TemporaryDirectory() as tmp:
        base = pathlib.Path(tmp)
        home = base / "skills"
        home.mkdir(parents=True)
        for s in [SKILL, *others]:
            (home / s.name).mkdir()
            shutil.copy(s / "SKILL.md", home / s.name)
        print(f"{len(queries)} queries, {o.runs} time(s) each; offered: {', '.join(sorted(p.name for p in home.iterdir()))}")
        jobs = [((f"{i}-{k}",), q) for i, q in enumerate(queries) for k in range(o.runs)]
        with ThreadPoolExecutor(o.jobs) as ex:
            got = list(ex.map(lambda j: ask(base, *j[0], j[1], o.model), jobs))
    rows, right = [], 0
    for i, q in enumerate(queries):
        mine = got[i * o.runs:(i + 1) * o.runs]
        hits = sum(g == SKILL.name for g in mine)
        ok = "ERROR" not in mine and (hits * 2 > len(mine)) == q["should_trigger"]
        right += ok
        rows.append({**q, "chose": mine, "ok": ok})
        print(f"{'ok  ' if ok else 'MISS'} {'yes' if q['should_trigger'] else 'no '}  {', '.join(str(g) for g in mine):42} {q['query'][:80]}")
    yes = [r for r in rows if r["should_trigger"]]
    no = [r for r in rows if not r["should_trigger"]]
    print(f"{right} of {len(rows)}: fires on {sum(r['ok'] for r in yes)} of {len(yes)} it should, stays out of {sum(r['ok'] for r in no)} of {len(no)} it should not")
    if o.out:
        pathlib.Path(o.out).write_text(json.dumps({"skill": SKILL.name, "model": o.model, "runs": o.runs, "right": right, "of": len(rows), "queries": rows}, indent=1))
