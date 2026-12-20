"""Whole flow on a COPY of a skill estate: before -> optimize -> route -> after -> uninstall, with numbers.

usage: python benchmarks/estate_flow.py --skills DIR [--settings FILE] --work DIR --probe-prompts FILE
           --expansions FILE --out FILE [--model-dir DIR] [--trim-names FILE | --trim-all] [--model M]
           [--max-probes N] [--router-result FILE] [--title T]

--skills is copied (whole skill folders) into <work>/cfg/skills; --settings (optional) into <work>/cfg/settings.json.
The tool then runs against <work>/cfg as its config folder. Model probes run in mirror project folders
(<work>/mirror-before, <work>/mirror-after) that hold the skills with stubbed bodies and only the settings
under test (skillOverrides and the router hook). Nothing outside --work is written.
"""
import argparse
import hashlib
import json
import os
import shutil
import statistics
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from too_many_skills import skills as sk_mod, optimize as opt_mod, backup, install, index as ix  # noqa: E402
from too_many_skills import measure, cli  # noqa: E402


def tree_hashes(root: str) -> dict:
    out = {}
    for dp, dn, fn in os.walk(root):
        for f in fn:
            p = os.path.join(dp, f)
            out[os.path.relpath(p, root).replace("\\", "/")] = hashlib.sha256(open(p, "rb").read()).hexdigest()
    return out


def mirror_settings(cfg_settings: str) -> dict:
    d = json.load(open(cfg_settings, encoding="utf-8")) if os.path.isfile(cfg_settings) else {}
    out = {}
    if d.get("skillOverrides"):
        out["skillOverrides"] = d["skillOverrides"]
    ups = (d.get("hooks") or {}).get("UserPromptSubmit") or []
    ours = [g for g in ups if any(install.is_our_hook(h) for h in g.get("hooks") or [])]
    if ours:
        out["hooks"] = {"UserPromptSubmit": ours}
    return out


def hook_timing(router_dir: str, prompts: list, n: int = 20) -> dict:
    """Wall time of the installed hook as Claude Code starts it (new process each time). A rough check only: it
    runs at this process's priority while probes may run in parallel. The published hook time comes from
    benchmarks/hook_time.py run alone."""
    entry = install.hook_entry(sys.executable, os.path.join(router_dir, "router_hook.py"))
    ms = []
    for p in prompts[:n]:
        t0 = time.perf_counter()
        subprocess.run([entry["command"]] + entry["args"], input=json.dumps({"prompt": p}), capture_output=True,
                       text=True, timeout=60)
        ms.append((time.perf_counter() - t0) * 1000)
    ms.sort()
    return {"n": len(ms), "p50_ms": round(statistics.median(ms), 1), "p95_ms": round(ms[int(0.95 * (len(ms) - 1))], 1)}


def inproc_timing(router_dir: str, prompts: list) -> dict:
    """Load and score inside one process, through the same cache path the hook uses."""
    sys.path.insert(0, router_dir)
    import importlib
    import score as hs  # the copied hook modules
    import router_hook as rh
    importlib.reload(hs)
    importlib.reload(rh)
    t0 = time.perf_counter()
    idx, model = rh.load_index(router_dir)
    load_ms = (time.perf_counter() - t0) * 1000
    ms = []
    for p in prompts:
        t0 = time.perf_counter()
        rh.hinted(hs.pick(idx, p, model), idx)
        ms.append((time.perf_counter() - t0) * 1000)
    ms.sort()
    sys.path.remove(router_dir)
    return {"load_ms": round(load_ms, 1), "score_p50_ms": round(statistics.median(ms), 2),
            "score_p95_ms": round(ms[int(0.95 * (len(ms) - 1))], 2), "n": len(ms),
            "meaning_arm": model is not None}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--skills", required=True)
    ap.add_argument("--settings")
    ap.add_argument("--work", required=True)
    ap.add_argument("--probe-prompts", required=True)
    ap.add_argument("--expansions", required=True)
    ap.add_argument("--model-dir")
    ap.add_argument("--trim-names")
    ap.add_argument("--trim-all", action="store_true")
    ap.add_argument("--model", default="claude-haiku-5-5")
    ap.add_argument("--max-probes", type=int, default=30)
    ap.add_argument("--router-result")
    ap.add_argument("--use-frontmatter-name", action="store_true")
    ap.add_argument("--title", default="too-many-skills: before and after")
    ap.add_argument("--out", required=True)
    ap.add_argument("--calls-log")
    ap.add_argument("--after-only", action="store_true", help="skip the before probes (wording tests on dev prompts)")
    a = ap.parse_args()

    work = os.path.abspath(a.work)
    cfg = os.path.join(work, "cfg")
    if os.path.exists(cfg):
        shutil.rmtree(cfg)
    shutil.copytree(a.skills, os.path.join(cfg, "skills"),
                    ignore=lambda d, names: [n for n in names if n in (".git", "__pycache__")])
    if a.settings:
        shutil.copyfile(a.settings, os.path.join(cfg, "settings.json"))
    h0 = tree_hashes(cfg)
    print(f"[copy] {len(h0)} files in the scratch estate", flush=True)

    def load():
        s = sk_mod.discover(cfg=cfg, include_plugins=False)
        if a.use_frontmatter_name:
            for x in s:
                if x.fields.get("name"):
                    x.name = x.fields["name"]
        return s

    prompts = [json.loads(l) for l in open(a.probe_prompts, encoding="utf-8") if l.strip()][: a.max_probes]
    log = a.calls_log

    # BEFORE
    before_sk = load()
    mb = measure.build_mirror(os.path.join(work, "mirror-before"), before_sk, mirror_settings(os.path.join(cfg, "settings.json")))
    ctx_b = measure.context_tokens(mb, a.model)
    print(f"[before] list tokens (project skills) {ctx_b['listed_tokens_project']}", flush=True)
    rows_b = [] if a.after_only else measure.probe_set(prompts, mb, a.model, log, "before")
    sum_b = measure.summarize(rows_b)
    print(f"[before] right {sum_b['all']['right']}/{sum_b['all']['n']}", flush=True)

    # OPTIMIZE (rules only, applied with backup)
    props = opt_mod.propose(before_sk, mode="rules")
    sess = backup.begin(install.state_dir(cfg), "optimize")
    n_applied = opt_mod.apply(props, sess)
    sess.close()
    print(f"[optimize] {n_applied} description(s) rewritten", flush=True)

    # ROUTE
    after_sk = load()
    docs = ix._dedupe([s for s in after_sk if s.model_invocable])
    ex = json.load(open(a.expansions, encoding="utf-8"))
    if a.trim_all:
        trim = sorted(s.name for s in docs)
    elif a.trim_names:
        want = set(json.load(open(a.trim_names, encoding="utf-8")))
        trim = sorted(s.name for s in docs if s.name in want)
    else:
        trim = []
    idx, res, sid = cli.do_route(cfg, docs, ex, a.model_dir, trim)
    print(f"[route] indexed {len(idx['names'])}, name-only {len(res['name_only_added'])}", flush=True)
    rdir = os.path.join(install.state_dir(cfg), "router")
    timing = {"hook_process": hook_timing(rdir, [p["prompt"] for p in prompts]),
              "in_process": inproc_timing(rdir, [p["prompt"] for p in prompts])}
    print(f"[route] timing {timing}", flush=True)

    # AFTER
    ma = measure.build_mirror(os.path.join(work, "mirror-after"), load(), mirror_settings(os.path.join(cfg, "settings.json")))
    ctx_a = measure.context_tokens(ma, a.model)
    print(f"[after] list tokens (project skills) {ctx_a['listed_tokens_project']}", flush=True)
    rows_a = measure.probe_set(prompts, ma, a.model, log, "after")
    sum_a = measure.summarize(rows_a)
    print(f"[after] right {sum_a['all']['right']}/{sum_a['all']['n']}", flush=True)

    # UNINSTALL -> exact restore
    rc = cli.main(["--config-dir", cfg, "uninstall"])
    h1 = tree_hashes(cfg)
    exact = h0 == h1
    print(f"[uninstall] rc {rc}, byte-exact restore: {exact}", flush=True)

    router = json.load(open(a.router_result, encoding="utf-8")) if a.router_result else {}
    held = router.get("held", {})
    data = {
        "title": a.title,
        "before": {"list_tokens": ctx_b["listed_tokens_project"], "context_skills_row_k": ctx_b["skills_row_k"],
                   "probe": sum_b, "probe_rows": rows_b},
        "after": {"list_tokens": ctx_a["listed_tokens_project"], "context_skills_row_k": ctx_a["skills_row_k"],
                  "probe": sum_a, "probe_rows": rows_a},
        "router": {"held_top2": held.get("top2"), "held_n": held.get("n_skill"), "held_rate": held.get("top2_rate"),
                   "held_false_push": held.get("false_push"), "held_n_none": held.get("n_none"),
                   "held_misses": held.get("misses", []), "timing": timing},
        "changes": {"descriptions": n_applied, "name_only": len(res["name_only_added"]), "hook": res["hook_added"],
                    "name_only_list": res["name_only_added"], "description_changes": [{"name": p.name, "reasons": p.reasons} for p in props]},
        "undo": {"files": len(h0), "byte_exact": exact, "uninstall_rc": rc,
                 "differences": sorted(set(h0.items()) ^ set(h1.items()))[:20]},
        "model": a.model, "probes": len(prompts) * 2,
    }
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    json.dump(data, open(a.out, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print("[done] " + a.out)


if __name__ == "__main__":
    main()
