"""too-many-skills command line. Run `python too-many-skills.py <command> --help`."""
from __future__ import annotations

import argparse
import json
import os
import shutil
import sys

from . import __version__
from . import backup, install, scan as scan_mod, optimize as opt_mod, skills as sk_mod

DEFAULT_MODEL = "claude-haiku-5-5"
# Chosen on the dev halves of both benchmark sets pooled (never on held prompts); see benchmarks/README.md.
DEFAULT_FLOOR_FUSED = {"fused": 0.58, "fused_second": 0.6, "question": 0.8, "tie": 0.03}
DEFAULT_FLOOR_BM25 = {"score": 10.0, "second_ratio": 0.8, "min_words": 1, "high": 12.0, "question": 1e9}


def _cfg(a) -> str:
    return a.config_dir or sk_mod.config_dir()


def _skills(a):
    return sk_mod.discover(cfg=_cfg(a), project_dir=a.project)


def cmd_scan(a):
    sk = _skills(a)
    rep = scan_mod.scan(sk)
    use = None
    if not getattr(a, "no_usage", False):
        from . import usage as usage_mod
        use = usage_mod.collect(_cfg(a), 30)
        if not use["sessions"]:
            use = None
    if use is not None:
        for r in rep["skills"]:
            r["used_last_30_days"] = use["counts"].get(r["name"], 0)
        rep["usage"] = {k: use[k] for k in ("days", "files", "sessions")}
    if a.json:
        print(json.dumps(rep, indent=1, ensure_ascii=False))
    else:
        print(scan_mod.format_text(rep))
        if use is not None:
            if usage_mod.partial_note(use):
                print("\n" + usage_mod.partial_note(use))
            print(f"\nUsed in the last {use['days']} days ({use['sessions']} session file(s) read; counts only):")
            for r in rep["skills"]:
                print(f"  {r['used_last_30_days']:4d}  {r['name']}")
    if a.context:
        from .measure import context_tokens
        ct = context_tokens(a.project or os.getcwd(), a.model, project_only=False)
        print(f"\nMeasured by `claude -p /context` (model {a.model}): Skills row {ct['skills_row_k']}k tokens, "
              f"{len(ct['per_skill'])} skills listed.")
    return 0


def cmd_tune(a):
    from .tune import cmd_tune as run
    return run(a)


def cmd_optimize(a):
    sk = _skills(a)
    if a.no_model:
        props = opt_mod.propose(sk, mode="rules")
    else:
        from .probe import run_text
        editable = [s for s in sk if s.source in ("user", "project") and s.has_frontmatter and s.model_invocable]
        prompt = opt_mod.model_prompt(editable)
        est_in = len(prompt) // 4 + 6000
        print(f"Model rewrite: 1 headless call to {a.model}, about {est_in} input tokens and "
              f"{120 * len(editable)} output tokens, on your own Claude Code login. Use --no-model for rules only.")
        if not a.yes:
            print("Not run. Add --yes to spend it.")
            return 2
        text, usage = run_text(prompt, a.model, timeout_s=600)
        props = opt_mod.parse_model_reply(text, editable)
    if not props:
        print("No changes proposed.")
        return 0
    for p in props:
        print(opt_mod.unified_diff(p))
        print("  why: " + "; ".join(p.reasons))
    print(f"\n{len(props)} description change(s) proposed. Skill bodies are never edited.")
    if not a.apply:
        print("Nothing written. Re-run with --apply to write them (every file is backed up first).")
        return 0
    sess = backup.begin(install.state_dir(_cfg(a)), "optimize")
    try:
        n = opt_mod.apply(props, sess)
    finally:
        sess.close()
    print(f"Applied {n}. Undo with: python too-many-skills.py undo --session {sess.id}")
    return 0


def cmd_route(a):
    from . import index as ix, expand, embed
    cfg = _cfg(a)
    sdir = install.state_dir(cfg)
    sk = [s for s in _skills(a) if s.model_invocable]
    docs = ix._dedupe(sk)
    ver = install.cli_version()
    if ver is not None and ver < install.MIN_CLI:
        print(f"Claude Code {'.'.join(map(str, ver))} is older than {'.'.join(map(str, install.MIN_CLI))}; "
              "the hook form this tool uses is not proven there. Not installed.")
        return 2
    expansions = {}
    cache = os.path.join(sdir, "expansions.json")
    if not a.no_expand:
        est = expand.estimate(docs)
        print(f"Vocabulary expansion: {est['calls']} headless call(s) to {a.model}, about "
              f"{est['input_tokens_est']} input tokens (cached; unchanged skills are not sent again).")
        if not a.yes:
            print("Not run. Add --yes to spend it, or --no-expand for keyword-only routing (lower accuracy).")
            return 2
        expansions, calls = expand.expand(docs, cache, a.model)
    mdir = os.path.join(sdir, "models", "potion-base-8M")
    if a.embeddings and not embed.available(mdir):
        print(f"Downloading the embedding model {embed.MODEL_REPO} at {embed.MODEL_SHA[:10]} (about 30 MB, MIT licence)...")
        embed.download(mdir)
    names = {s.name for s in docs}
    ok_names = trimmable_names(docs)
    plugin_names = names - ok_names
    if a.trim_all:
        trim = sorted(ok_names)
    else:
        asked = list(a.trim or [])
        trim = [n for n in asked if n in ok_names]
        skipped = [n for n in asked if n in plugin_names]
        if skipped:
            print(PLUGIN_NOT_TRIMMED + ", ".join(skipped))
        unknown = [n for n in asked if n not in names]
        if unknown:
            print("Ignored, not a model-invocable skill: " + ", ".join(unknown))
    idx, res, sid = do_route(cfg, docs, expansions, mdir if a.embeddings else None, trim)
    print(f"Router installed: {len(idx['names'])} skills indexed, arms: {'keywords + meaning' if a.embeddings else 'keywords'}.")
    sess_id = sid
    print(f"Listed by name only: {len(res['name_only_added'])}. Start a new Claude Code session to load it.")
    print(f"Undo with: python too-many-skills.py undo --session {sess_id}   or remove everything: python too-many-skills.py uninstall")
    return 0


HINT_DESC_CHARS = 300
PLUGIN_NOT_TRIMMED = "Not trimmed (plugin skill; Claude Code ignores name-only for plugin skills): "


def trimmable_names(docs: list) -> set:
    """Names of skills a name-only entry can affect: user and project skills. Claude Code ignores
    skillOverrides for skills that come from plugins."""
    return {s.name for s in docs if s.source in ("user", "project") and not install.is_plugin_name(s.name)}


def short_desc(text: str, limit: int = HINT_DESC_CHARS) -> str:
    """The start of a description for the router hint: whole words, at most `limit` characters."""
    t = " ".join((text or "").split())
    if len(t) <= limit:
        return t
    cut = t[:limit].rsplit(" ", 1)[0]
    return cut.rstrip(",;:-") + " ..."


def do_route(cfg: str, docs: list, expansions: dict, model_dir, trim: list, floor_fused=None, floor_bm25=None):
    """Build the index, write it and the hook files, add the settings entries. Returns (index, result, session id).
    Skills listed by name only (ours or the user's own setting) get a short description in the index, which the
    hook puts into its hint, so the model can still judge whether the skill fits."""
    from . import index as ix, embed, score
    sdir = install.state_dir(cfg)
    model = embed.StaticModel(model_dir) if model_dir and embed.available(model_dir) else None
    idx = ix.build(docs, expansions=expansions, model=model)
    idx["floor"] = dict(floor_bm25 or DEFAULT_FLOOR_BM25)
    idx["floor_fused"] = dict(floor_fused or DEFAULT_FLOOR_FUSED)
    if model is not None:
        # absolute: the hook runs from whatever folder Claude Code was started in
        idx["emb"]["model_dir"] = os.path.abspath(model_dir)
    settings_path = os.path.join(cfg, "settings.json")
    try:
        own = install._read_json(settings_path).get("skillOverrides") or {}
    except ValueError:
        own = {}
    ok = trimmable_names(docs)
    plugin_names = {s.name for s in docs} - ok
    trim = [n for n in trim if n not in plugin_names]
    # an entry for a plugin skill in the user's own settings has no effect, so the skill is still fully listed
    name_only = (set(trim) | {n for n, v in own.items() if v == "name-only"}) & ok
    idx["hint_desc"] = {s.name: short_desc(s.full_listing_text) for s in docs if s.name in name_only}
    # with a trimmed list the hint names only trimmed skills; with nothing trimmed it may name any skill
    idx["hint_only"] = sorted(name_only) if name_only else None
    sess = backup.begin(sdir, "route")
    try:
        rdir = os.path.join(sdir, "router")
        ipath = os.path.join(rdir, "index.json")
        sess.save(ipath)
        sess.save(os.path.join(rdir, score.CACHE_NAME))
        if model is not None:
            sess.save(os.path.join(rdir, "index.vectors.f32"))
        ix.save(idx, ipath)
        score.write_cache(idx, os.path.join(rdir, score.CACHE_NAME), vocab=model.vocab if model else None,
                          meta=model.meta if model else None)
        res = install.install(settings_path, sdir, trim, session=sess, plugin_names=plugin_names)
    finally:
        sess.close()
    return idx, res, sess.id


def _restore_text(r: dict) -> str:
    if not r.get("verified", True):
        return ("Restore did NOT verify. Files whose bytes differ from the saved copy: "
                + ", ".join(str(m) for m in r.get("mismatches", [])))
    return (f"Restored {r.get('restored', 0)} file(s) to their saved bytes and removed {r.get('deleted', 0)} file(s) "
            "the tool had created. Every restored file matches its saved hash.")


def cmd_undo(a):
    sdir = install.state_dir(_cfg(a))
    from .tune import choose_undo_conflicts
    cancelled = False
    def choose(paths):
        nonlocal cancelled
        answer = choose_undo_conflicts(paths)
        cancelled = answer != 'keep'
        return answer
    choice = None if a.json else choose
    if getattr(a, 'keep_changed', False):
        def choice(paths):
            if not a.json:
                print('Keeping later edits; these paths will not be restored or deleted:')
                for path in paths:
                    print('  ' + path)
            return 'keep'
    if getattr(a, "last", False):
        from .tune import undo_last
        r = undo_last(sdir, on_conflict=choice)
    else:
        r = backup.undo(sdir, a.session, on_conflict=choice)
    print('Cancelled; no files changed.' if cancelled else (json.dumps(r, indent=1) if a.json else _restore_text(r)))
    if r.get("verified", True) and not a.json:
        print(f"The tool's own folder stays until `uninstall`: {sdir}")
    return 0 if r.get("verified", True) else 1


def cmd_uninstall(a):
    cfg = _cfg(a)
    sdir = install.state_dir(cfg)
    if not os.path.isdir(sdir):
        print("Nothing installed.")
        return 0
    r = backup.undo(sdir, None)
    print(json.dumps(r, indent=1) if a.json else _restore_text(r))
    if not r.get("verified", True):
        print("The state folder is kept for inspection: " + sdir)
        return 1
    shutil.rmtree(sdir)
    print("Removed " + sdir)
    return 0


def cmd_status(a):
    cfg = _cfg(a)
    sdir = install.state_dir(cfg)
    man = install._read_json(os.path.join(sdir, "installed.json")) if os.path.isdir(sdir) else {}
    sessions = backup.list_sessions(sdir) if os.path.isdir(sdir) else []
    if a.json:
        print(json.dumps({"state_dir": sdir, "installed": bool(man), "manifest": man, "sessions": sessions}, indent=1))
        return 0
    if not man and not sessions:
        print("Not installed. Config folder: " + cfg)
        return 0
    print("Router hook installed: " + ("yes" if man else "no") + (f" (in {man.get('settings')})" if man else ""))
    print(f"Skills listed by name only by this tool: {len(man.get('name_only_added', []))}")
    print(f"Backups ({len(sessions)}), newest first:")
    for x in sessions:
        print(f"  {x['id']}  {x['label']}  {x['files']} file(s)")
    print(f"State folder: {sdir}")
    return 0


def cmd_measure(a):
    from .measure import context_tokens
    ct = context_tokens(a.project or os.getcwd(), a.model, project_only=False)
    print(json.dumps({k: v for k, v in ct.items() if k != "per_skill"}, indent=1))
    print("Full before/after runs with probe calls: see benchmarks/estate_flow.py in the repository.")
    return 0


def cmd_report(a):
    from .report import write_report
    data = json.load(open(a.data, encoding="utf-8"))
    html, md = write_report(data, a.out)
    print("Wrote " + html + " and " + md)
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="too-many-skills", description="Load only the skills this prompt needs. Tighten Claude Code skill descriptions and route prompts to skills, locally.")
    ap.add_argument("--version", action="version", version=__version__)
    ap.add_argument("--config-dir", help="Claude Code config folder (default: CLAUDE_CONFIG_DIR or ~/.claude)")
    ap.add_argument("--project", help="project folder whose .claude/skills to include")
    ap.add_argument("--model", default=DEFAULT_MODEL, help="model for the optional headless calls")
    # the same options are accepted after the command too: `too-many-skills.py scan --config-dir X`
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--config-dir", default=argparse.SUPPRESS, help=argparse.SUPPRESS)
    common.add_argument("--project", default=argparse.SUPPRESS, help=argparse.SUPPRESS)
    common.add_argument("--model", default=argparse.SUPPRESS, help=argparse.SUPPRESS)
    sub = ap.add_subparsers(dest="cmd")
    _add = sub.add_parser
    sub.add_parser = lambda *x, **k: _add(*x, parents=[common], **k)
    p = sub.add_parser("scan", help="report every skill: length, cut-off, trigger, duplicates, dead references")
    p.add_argument("--json", action="store_true")
    p.add_argument("--no-usage", action="store_true", help="do not count skill uses in your session history")
    p.add_argument("--context", action="store_true", help="also measure the list size with `claude -p /context` (no model call)")
    p.set_defaults(fn=cmd_scan)
    p = sub.add_parser("tune", help="analyze every skill and write one report; --apply safe|all makes the changes")
    p.add_argument("--apply", choices=("safe", "all"), help="safe: repair broken skills only; all: also list rarely used "
                   "long skills by name only and install the router. Without --apply nothing is changed.")
    p.add_argument("--summary", action="store_true", help="print five plain lines and change nothing")
    p.add_argument("--preview", action="store_true", help="show the proposed repairs without writing a report or calling a model")
    p.add_argument("--json", action="store_true", help="with --summary: the same five numbers as JSON")
    p.add_argument("--yes", action="store_true", help="agree to the model calls and the 30 MB download (with --apply all)")
    p.add_argument("--rewrite", action="store_true", help="with --apply all --yes: also let the model rewrite descriptions (risky)")
    p.add_argument("--no-model", action="store_true", help="never call a model or download anything (keyword-only router)")
    from .tune import DEFAULT_TRIM_POLICY, POLICIES
    p.add_argument("--policy", choices=POLICIES, default=DEFAULT_TRIM_POLICY,
                   help="which skills to list by name only (default: %(default)s)")
    p.add_argument("--days", type=int, default=30, help="look-back for the usage counts")
    p.add_argument("--no-open", action="store_true", help="do not open the report in a browser")
    p.set_defaults(fn=cmd_tune)
    p = sub.add_parser("optimize", help="propose tighter descriptions; --apply writes them with a backup")
    p.add_argument("--no-model", action="store_true", help="rules only: quote, reorder, trim, flag")
    p.add_argument("--apply", action="store_true")
    p.add_argument("--yes", action="store_true", help="agree to the stated model cost")
    p.set_defaults(fn=cmd_optimize)
    p = sub.add_parser("route", help="install the local router hook; optionally list some skills by name only")
    p.add_argument("--embeddings", action="store_true", help="add the meaning arm (downloads a 30 MB model once)")
    p.add_argument("--no-expand", action="store_true", help="skip the one-time vocabulary expansion call")
    p.add_argument("--trim", nargs="*", help="skills to list by name only (still invocable)")
    p.add_argument("--trim-all", action="store_true", help="list every routed skill by name only")
    p.add_argument("--yes", action="store_true", help="agree to the stated model cost")
    p.set_defaults(fn=cmd_route)
    p = sub.add_parser("measure", help="measure the current list size (no model call)")
    p.set_defaults(fn=cmd_measure)
    p = sub.add_parser("report", help="write the HTML and markdown report from a measure JSON")
    p.add_argument("--data", required=True)
    p.add_argument("--out", required=True)
    p.set_defaults(fn=cmd_report)
    p = sub.add_parser("undo", help="restore files changed by this tool, byte for byte")
    p.add_argument("--session", help="one session id; default all, newest first")
    p.add_argument("--last", action="store_true", help="only what the last `tune --apply` changed")
    p.add_argument("--keep-changed", action="store_true", help="keep later edits and undo only untouched files (explicit conflict choice)")
    p.add_argument("--json", action="store_true")
    p.set_defaults(fn=cmd_undo)
    p = sub.add_parser("uninstall", help="undo everything and remove the tool's state folder")
    p.add_argument("--json", action="store_true")
    p.set_defaults(fn=cmd_uninstall)
    p = sub.add_parser("status", help="show what is installed and the backup sessions")
    p.add_argument("--json", action="store_true")
    p.set_defaults(fn=cmd_status)
    a = ap.parse_args(argv)
    if a.cmd is None:
        tty = sys.stdin is not None and sys.stdin.isatty()
        if not tty:
            ap.print_help()
            return 0
        for k, v in (("days", 30), ("no_model", False), ("no_open", False), ("policy", None)):
            setattr(a, k, v)
        from .tune import menu
        return menu(a)
    return a.fn(a)


if __name__ == "__main__":
    sys.exit(main())
