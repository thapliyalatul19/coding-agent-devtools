"""Prepare the two inputs the public-40 benchmark needs besides the fetched skills.

usage: python benchmarks/make_inputs.py --work DIR [--model claude-haiku-5-5]

Writes into --work (nothing else is touched):
  expansions.json   the vocabulary expansion the tool itself would make (a few headless calls to --model)
  models/potion-base-8M/   the public embedding model, downloaded and hash-checked by the tool
  skills/<name>/SKILL.md   the fetched skills copied into folders named by each skill's own frontmatter name
                    (the model sees the folder name, and the prompts label skills by frontmatter name)
  probes.jsonl      30 held-half prompts for the model probes: the first 20 skill prompts and the first 10
                    no-skill prompts of the held half of prompts.jsonl, in file order (no cherry-picking)
Needs the fetched skills (benchmarks/fetch.ps1) and network. Fetched text is read as data, never executed.
"""
import argparse
import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from too_many_skills.skills import load_dir  # noqa: E402
from too_many_skills import index as ix, expand, embed  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", required=True)
    ap.add_argument("--model", default="claude-haiku-5-5")
    a = ap.parse_args()
    os.makedirs(a.work, exist_ok=True)
    pub = os.path.join(HERE, "public-40")
    skills = load_dir(os.path.join(pub, "fetched"))
    for s in skills:
        if s.fields.get("name"):
            s.name = s.fields["name"]
    sdst = os.path.join(a.work, "skills")
    if os.path.exists(sdst):
        shutil.rmtree(sdst)
    for s in skills:
        nm = s.name if s.name and all(c.isalnum() or c in "-_" for c in s.name) else None
        if nm and not os.path.exists(os.path.join(sdst, nm)):
            os.makedirs(os.path.join(sdst, nm))
            shutil.copyfile(s.path, os.path.join(sdst, nm, "SKILL.md"))
    print(f"[skills] {len(os.listdir(sdst))} folders in {sdst}")
    docs = ix._dedupe([s for s in skills if s.model_invocable])
    exp, calls = expand.expand(docs, os.path.join(a.work, "expansions.json"), a.model)
    print(f"[expand] {len(exp)}/{len(docs)} skills expanded in {calls} call(s)")
    mdir = os.path.join(a.work, "models", "potion-base-8M")
    if not embed.available(mdir):
        embed.download(mdir)
    print(f"[model] {mdir} available: {embed.available(mdir)}")
    names = {s.name for s in docs}
    rows = [json.loads(l) for l in open(os.path.join(pub, "prompts.jsonl"), encoding="utf-8") if l.strip()]
    rows = [r for r in rows if r.get("judge_agree") is not False and not (r.get("expected") and r["expected"] not in names)]
    _, held = ix.split_tune_held(rows)
    sk = [dict(r, slice="skill") for r in held if r.get("expected")][:20]
    no = [dict(r, slice="no-skill") for r in held if not r.get("expected")][:10]
    with open(os.path.join(a.work, "probes.jsonl"), "w", encoding="utf-8") as f:
        for r in sk + no:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(f"[probes] {len(sk)} skill + {len(no)} no-skill")


if __name__ == "__main__":
    main()
