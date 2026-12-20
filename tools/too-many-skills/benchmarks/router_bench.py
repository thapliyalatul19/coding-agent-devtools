"""Router accuracy on a labelled prompt set: tune the floor on one half, score the held half.

usage: python benchmarks/router_bench.py --skills DIR --prompts FILE --expansions FILE [--model-dir DIR]
                                         --out FILE [--held] [--look-log FILE] [--note TEXT]
Without --held only the tune half is scored (as often as you like). With --held the held half is scored once
and the look is appended to --look-log; the rule is at most 3 looks per prompt set.
DIR holds <name>/SKILL.md folders. Prompts: JSONL with id, prompt, expected (name or null), judge_agree.
"""
import argparse
import datetime
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from too_many_skills.skills import load_dir  # noqa: E402
from too_many_skills import index as ix, embed  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--skills", required=True)
    ap.add_argument("--prompts", required=True)
    ap.add_argument("--expansions")
    ap.add_argument("--model-dir")
    ap.add_argument("--out", required=True)
    ap.add_argument("--held", action="store_true")
    ap.add_argument("--look-log")
    ap.add_argument("--note", default="")
    ap.add_argument("--use-frontmatter-name", action="store_true")
    ap.add_argument("--max-false-push", type=float, default=0.08)
    ap.add_argument("--extra", help="more labelled prompts, split on their own so the first split never changes")
    ap.add_argument("--nearmiss", help="blind-judged no-skill near-miss requests, split on their own")
    ap.add_argument("--default-floor", action="store_true",
                    help="score with the floor the tool ships (cli.DEFAULT_FLOOR_*), not one tuned on this set")
    a = ap.parse_args()

    skills = load_dir(a.skills)
    if a.use_frontmatter_name:
        for s in skills:
            if s.fields.get("name"):
                s.name = s.fields["name"]
    names = {s.name for s in skills if s.model_invocable}
    rows = [json.loads(l) for l in open(a.prompts, encoding="utf-8") if l.strip()]
    excluded = [r["id"] for r in rows if r.get("expected") and r["expected"] not in names]
    rows = [r for r in rows if r.get("judge_agree") is not False and not (r.get("expected") and r["expected"] not in names)]
    tune, held = ix.split_tune_held(rows)
    n_held_first = sum(1 for r in held if r.get("expected"))
    if a.extra:
        xr = [json.loads(l) for l in open(a.extra, encoding="utf-8") if l.strip()]
        xr = [r for r in xr if r.get("judge_agree") is not False and not (r.get("expected") and r["expected"] not in names)]
        xt, xh = ix.split_tune_held(xr, seed="too-many-skills-extra")
        tune += xt
        held += xh
        excluded += [r["id"] for r in xr if r.get("expected") and r["expected"] not in names]
    nm_held_ids = set()
    if a.nearmiss:
        nr = [json.loads(l) for l in open(a.nearmiss, encoding="utf-8") if l.strip()]
        nr = [dict(r, expected=None) for r in nr if r.get("judge_agree") is not False]
        nt, nh = ix.split_tune_held(nr, seed="too-many-skills-nearmiss")
        tune += nt
        held += nh
        nm_held_ids = {r["id"] for r in nh}
    ex = json.load(open(a.expansions, encoding="utf-8")) if a.expansions and os.path.isfile(a.expansions) else {}
    model = embed.StaticModel(a.model_dir) if a.model_dir and embed.available(a.model_dir) else None
    idx = ix.build(skills, expansions=ex, model=model)
    if a.default_floor:
        from too_many_skills import cli
        tuned = {"fused": model is not None, "floor": dict(cli.DEFAULT_FLOOR_FUSED if model else cli.DEFAULT_FLOOR_BM25),
                 "source": "shipped default"}
    else:
        tuned = ix.tune_floor(idx, tune, model=model, max_false_push=a.max_false_push)
    ix.set_floor(idx, tuned)
    res = {"skills_indexed": len(idx["names"]), "prompts_used": len(rows), "excluded_not_invocable": excluded,
           "tune": {k: v for k, v in ix.evaluate(idx, tune, model=model).items() if k not in ("misses", "false_pushes")},
           "floor": tuned, "arms": "bm25+emb" if model else "bm25", "expansions": bool(ex)}
    if a.held:
        e = ix.evaluate(idx, held, model=model)
        res["held"] = e
        first_ids = {r["id"] for r in held if not str(r["id"]).startswith("X-") and r["id"] not in nm_held_ids}
        e1 = ix.evaluate(idx, [r for r in held if r["id"] in first_ids], model=model)
        res["held_first_split"] = {k: v for k, v in e1.items() if k not in ("false_pushes",)}
        e2 = ix.evaluate(idx, [r for r in held if str(r["id"]).startswith("X-")], model=model)
        res["held_extra_split"] = {k: v for k, v in e2.items() if k not in ("false_pushes",)}
        if nm_held_ids:
            e3 = ix.evaluate(idx, [r for r in held if r["id"] in nm_held_ids], model=model)
            res["held_nearmiss"] = e3
            e = ix.evaluate(idx, [r for r in held if r["id"] not in nm_held_ids], model=model)
            res["held"] = e
        if a.look_log:
            with open(a.look_log, "a", encoding="utf-8") as f:
                f.write(json.dumps({"utc": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
                                    "prompts": os.path.basename(a.prompts), "note": a.note, "arms": res["arms"],
                                    "held_top2": e["top2"], "held_n": e["n_skill"], "held_false_push": e["false_push"],
                                    "held_n_none": e["n_none"], "first_split_top2": e1["top2"], "first_split_n": e1["n_skill"],
                                    "first_split_false_push": e1["false_push"], "first_split_n_none": e1["n_none"],
                                    "floor": tuned["floor"],
                                    "nearmiss_pushed": res.get("held_nearmiss", {}).get("false_push"),
                                    "nearmiss_n": res.get("held_nearmiss", {}).get("n_none")}) + "\n")
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    json.dump(res, open(a.out, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    t = res["tune"]
    print(f"tune top2 {t['top2']}/{t['n_skill']} false-push {t['false_push']}/{t['n_none']} floor {tuned['floor']}")
    if a.held:
        h = res["held"]
        print(f"HELD top2 {h['top2']}/{h['n_skill']} ({h['top2_rate']:.1%}) false-push {h['false_push']}/{h['n_none']}")
        f1 = res["held_first_split"]
        print(f"  first split top2 {f1['top2']}/{f1['n_skill']} false-push {f1['false_push']}/{f1['n_none']}")
        if res["held_extra_split"]["n_skill"] or res["held_extra_split"]["n_none"]:
            f2 = res["held_extra_split"]
            print(f"  extra split top2 {f2['top2']}/{f2['n_skill']} false-push {f2['false_push']}/{f2['n_none']}")
        if "held_nearmiss" in res:
            print(f"  near-miss no-skill: router named a skill on {res['held_nearmiss']['false_push']}/{res['held_nearmiss']['n_none']}")


if __name__ == "__main__":
    main()
