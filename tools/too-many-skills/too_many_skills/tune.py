"""`tune`: analyze every skill in bulk, gather one report, then (only when asked) make the changes.

Default is a DRY RUN: nothing is changed. `--apply safe` repairs broken skills only. `--apply all` also lists
long, rarely used skills by name only and installs the router. Every file change is backed up first, so
`undo` puts everything back. Also holds the numbered menu that `python too-many-skills.py` shows in a terminal.
"""
from __future__ import annotations

import json
import os
import sys
import time

from . import backup, install, scan as scan_mod, optimize as opt_mod, usage as usage_mod

DEFAULT_TRIM_POLICY = "unused"
POLICIES = ("unused", "all", "none")
LONG_DESC_CHARS = 200
UNDO_CMD = "python too-many-skills.py undo"
WHY_BROKEN = "Claude Code cannot read this skill's description, so the model cannot see what it is for."
WHY_PLUGIN = "Claude Code ignores name-only for plugin skills."
WHY_UNUSED = "never used in {days} days: consider removing it (this tool never deletes anything)."


# ---------------------------------------------------------------- analysis (read-only)

def _problem_count(rep: dict) -> int:
    n = 0
    for r in rep["skills"]:
        if (r["yaml_problems"] or r["no_frontmatter"] or r["cut_chars"] or r["dead_references"]
                or (not r["trigger_visible"] and not r["yaml_problems"])):
            n += 1
    return n


def _candidates(skills: list) -> list:
    seen, out = set(), []
    for s in skills:
        if (s.source in ("user", "project") and s.model_invocable and not install.is_plugin_name(s.name)
                and s.name not in seen):
            seen.add(s.name)
            out.append(s)
    return out


def choose_trim(skills: list, usage: dict, policy: str, days: int):
    """(names to list by name only, plain reason). Only user and project skills the model may invoke.
    `unused`: long (200+ characters) and not used in `days` days; with no history, long only."""
    cand = _candidates(skills)
    if policy == "none":
        return [], "policy none: nothing listed by name only, router only"
    if policy == "all":
        return sorted(s.name for s in cand), "policy all: every user and project skill"
    long_ = [s for s in cand if len(s.description) >= LONG_DESC_CHARS]
    if not usage.get("sessions"):
        return sorted(s.name for s in long_), (
            f"no usage history found; description of {LONG_DESC_CHARS} characters or more")
    counts = usage.get("counts", {})
    return (sorted(s.name for s in long_ if counts.get(s.name, 0) == 0),
            f"description of {LONG_DESC_CHARS} characters or more and not used in {days} days")


def build_plan(a) -> dict:
    """Scan, count usage, propose every change with a reason and a class. Changes nothing."""
    from . import cli
    cfg = cli._cfg(a)
    days = a.days
    sk = cli._skills(a)
    rep = scan_mod.scan(sk)
    usage = usage_mod.collect(cfg, days)
    est = {r["name"]: r["est_tokens"] for r in rep["skills"]}
    changes = []
    for p in opt_mod.propose(sk, mode="rules"):
        if any(r.startswith("quote the description") for r in p.reasons):
            changes.append({"name": p.name, "cls": "safe", "change": "quote the description", "reason": WHY_BROKEN})
    policy = getattr(a, "policy", None) or DEFAULT_TRIM_POLICY
    trim, why = choose_trim(sk, usage, policy, days)
    by = {s.name: s for s in sk}
    saved = 0
    for n in trim:
        cost_after = round(len(n) / 4 + 4)
        saved += max(0, est.get(n, 0) - cost_after)
        changes.append({"name": n, "cls": "medium", "change": "list by name only",
                        "reason": f"{len(by[n].description)} characters long; {why}. Claude can still use it, "
                                  "and the router points to it when a prompt fits."})
    left = [{"name": s.name, "reason": WHY_PLUGIN} for s in sk if s.source == "plugin"]
    has_hist = usage["sessions"] > 0
    never = [s.name for s in _candidates(sk) if has_hist and usage["counts"].get(s.name, 0) == 0]
    suggestions = []
    for p in opt_mod.propose(sk, mode="rules"):
        if not any(r.startswith("quote the description") for r in p.reasons):
            suggestions.append(f"{p.name}: {'; '.join(p.reasons)}")
    return {"cfg": cfg, "sdir": install.state_dir(cfg), "skills": sk, "rep": rep, "usage": usage, "days": days,
            "changes": changes, "left_alone": left, "never_used": never, "has_history": has_hist,
            "suggestions": suggestions, "trim": trim, "trim_reason": why, "policy": policy,
            "tokens_saved": saved,
            "broken": sum(1 for r in rep["skills"] if r["yaml_problems"])}


def _partial(plan: dict) -> str:
    return usage_mod.partial_note(plan["usage"])


def summary_lines(plan: dict) -> list:
    t = plan["rep"]["totals"]
    never = (str(len(plan["never_used"])) if plan["has_history"]
             else "unknown (no usage history found)")
    if plan["has_history"] and _partial(plan):
        never += " (partial history, may be too high)"
    return [f"Skills found: {t['skills']}",
            f"Tokens your skills' list costs per request (estimate from text length): about {t['est_tokens']}",
            f"Broken skills (Claude Code cannot read their description): {plan['broken']}",
            f"Never used in the last {plan['days']} days: {never}",
            f"Tokens a safe + medium apply would save per request (estimate): about {plan['tokens_saved']}"]


def summary_json(plan: dict) -> dict:
    return {"skills": plan["rep"]["totals"]["skills"], "list_tokens": plan["rep"]["totals"]["est_tokens"],
            "broken": plan["broken"],
            "never_used": len(plan["never_used"]) if plan["has_history"] else None,
            "days": plan["days"], "tokens_saved": plan["tokens_saved"],
            "usage_partial": bool(_partial(plan))}


# ---------------------------------------------------------------- changes

def _fix_broken_yaml(skills: list, sdir: str):
    """Quote the description of skills whose unquoted YAML broke them. Returns (fixed names, session id or None)."""
    props = opt_mod.propose(skills, mode="rules")
    fix = [opt_mod.Proposal(p.name, p.path, p.old, p.old, ["quote the description"])
           for p in props if any(r.startswith("quote the description") for r in p.reasons)]
    if not fix:
        return [], None
    sess = backup.begin(sdir, "tune-fix")
    try:
        opt_mod.apply(fix, sess)
    finally:
        sess.close()
    return [p.name for p in fix], sess.id


def _rewrite_descriptions(a, skills: list, sdir: str):
    """Risky: one headless model call rewrites descriptions. Returns (count, session id or None)."""
    from .probe import run_text
    editable = [s for s in skills if s.source in ("user", "project") and s.has_frontmatter and s.model_invocable
                and not s.yaml_problems]
    if not editable:
        return 0, None
    text, _usage = run_text(opt_mod.model_prompt(editable), a.model, timeout_s=600)
    props = opt_mod.parse_model_reply(text, editable)
    if not props:
        return 0, None
    sess = backup.begin(sdir, "tune-rewrite")
    try:
        n = opt_mod.apply(props, sess)
    finally:
        sess.close()
    return n, sess.id


def apply_plan(a, plan: dict, level: str, yes: bool, rewrite: bool = False, log=print) -> dict:
    """level: "safe" or "all". Returns what happened, for the five-line summary and the report."""
    from . import cli, index as ix, expand, embed
    from .measure import measure_list
    cfg, sdir = plan["cfg"], plan["sdir"]
    project = a.project or os.getcwd()
    est_before = plan["rep"]["totals"]["est_tokens"]
    before = measure_list(project, a.model, config_dir=cfg)
    sessions, rewritten, arms, router = [], 0, "off", None
    fixed, sid = _fix_broken_yaml(plan["skills"], sdir)
    if sid:
        sessions.append(sid)
    log(f"Broken skills fixed (description quoted, backed up): {len(fixed)}.")
    sk = cli._skills(a) if fixed else plan["skills"]
    trimmed = []
    if level == "all":
        if rewrite and yes and not a.no_model:
            log('Next: model calls to rewrite descriptions, as requested with --rewrite --yes.')
            rewritten, sid = _rewrite_descriptions(a, sk, sdir)
            log(f"Descriptions rewritten by the model: {rewritten}.")
            if sid:
                sessions.append(sid)
            if rewritten:
                sk = cli._skills(a)
        docs = ix._dedupe(sk)
        trim, reason = choose_trim(sk, plan["usage"], plan["policy"], plan["days"])
        expansions, mdir = {}, None
        use_model = yes and not a.no_model
        if use_model:
            log('Next: model calls to expand routing vocabulary, using your --yes consent.')
            expansions, calls = expand.expand(docs, os.path.join(sdir, "expansions.json"), a.model)
            log(f"Vocabulary expansion: {calls} headless call(s) made.")
            mdir = os.path.join(sdir, "models", "potion-base-8M")
            if not embed.available(mdir):
                log(f"Downloading the embedding model {embed.MODEL_REPO} at {embed.MODEL_SHA[:10]} (about 30 MB, MIT licence)...")
                embed.download(mdir)
        else:
            log("No model consent (add --yes): keyword-only router, no model calls, no download.")
        idx, res, sid = cli.do_route(cfg, docs, expansions, mdir, trim)
        sessions.append(sid)
        trimmed = list(res["name_only_added"])
        arms = "keywords + meaning" if mdir else "keywords"
        router = True
        log(f"Router installed: {len(idx['names'])} skills indexed, arms: {arms}.")
    after = measure_list(project, a.model, config_dir=cfg)
    rep2 = scan_mod.scan(sk)
    only = set(trimmed)
    est_after = sum(round(len(r["name"]) / 4 + 4) if r["name"] in only else r["est_tokens"] for r in rep2["skills"])
    os.makedirs(sdir, exist_ok=True)
    install._write_json(os.path.join(sdir, "last-run.json"), {"sessions": sessions})
    if router is None:
        router = os.path.isfile(os.path.join(sdir, "installed.json"))
    return {"before": before, "after": after, "est_before": est_before, "est_after": est_after,
            "trimmed": trimmed, "fixed": fixed, "rewritten": rewritten, "router": bool(router), "arms": arms,
            "sessions": sessions, "level": level}


def undo_last(sdir: str, on_conflict=None) -> dict:
    """Undo the sessions the last `tune --apply` made (newest first); else the newest backup session."""
    ids = []
    try:
        ids = list(install._read_json(os.path.join(sdir, "last-run.json")).get("sessions", []))
    except (OSError, ValueError):
        ids = []
    existing = [s["id"] for s in backup.list_sessions(sdir)]
    ids = [i for i in existing if i in ids] or existing[:1]
    cancelled = False
    def choose(paths):
        nonlocal cancelled
        answer = on_conflict(paths)
        cancelled = answer != 'keep'
        return answer
    result = backup.undo(sdir, ids, on_conflict=choose if on_conflict else None)
    if cancelled:
        result['cancelled'] = True
    result["sessions"] = ids
    return result


def choose_undo_conflicts(paths):
    print('Files edited since repair (or without a verified repair output):')
    for path in paths:
        print('  ' + path)
    print('Cancel keeps everything. Keep preserves these edits and undoes only untouched files.')
    if not sys.stdin.isatty():
        print('Cancelled; no files changed. Use an interactive terminal to choose Keep.')
        return 'cancel'
    return 'keep' if (_read('Cancel [default] / Keep: ') or '').lower() == 'keep' else 'cancel'


# ---------------------------------------------------------------- report and printing

def write_report(a, plan: dict, res: dict | None) -> str:
    from .report import write_tune_report
    applied = res is not None
    trimmed = set(res["trimmed"]) if applied else set()
    fixed = set(res["fixed"]) if applied else set()
    changes = [dict(c, applied=(c["name"] in fixed if c["cls"] == "safe" else c["name"] in trimmed))
               for c in plan["changes"]]
    data = {"mode": ("applied: " + res["level"]) if applied else "dry run (nothing was changed)",
            "skills": plan["rep"]["totals"]["skills"],
            "before": res["before"] if applied else None, "after": res["after"] if applied else None,
            "est_before": plan["rep"]["totals"]["est_tokens"], "est_after": res["est_after"] if applied else None,
            "changes": changes, "left_alone": plan["left_alone"],
            "flagged": [{"name": n, "reason": WHY_UNUSED.format(days=plan["days"])} for n in plan["never_used"]],
            "suggestions": plan["suggestions"], "usage": plan["usage"], "undo": UNDO_CMD,
            "arms": res["arms"] if applied else "off (dry run)", "tokens_saved": plan["tokens_saved"],
            "rewritten": res["rewritten"] if applied else 0}
    stamp = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime())
    out = os.path.join(plan["sdir"], "reports", "tune-" + stamp)
    n = 1
    while os.path.exists(out):
        n += 1
        out = os.path.join(plan["sdir"], "reports", f"tune-{stamp}-{n}")
    hp, _ = write_tune_report(data, out)
    if not getattr(a, "no_open", False):
        try:
            import webbrowser
            from pathlib import Path
            webbrowser.open(Path(hp).as_uri())
        except Exception:  # noqa: BLE001 - opening a browser must never fail the run
            pass
    return hp


def _own(m) -> str | None:
    """Your own skills' tokens from the per-skill rows of /context; "<= N" when a row was an upper bound."""
    if not m or m.get("own_tokens") is None:
        return None
    return ("at most " if m.get("own_upper") else "") + str(m["own_tokens"])


def list_line(res: dict) -> str:
    """What /context measured. Preferred: your own skills only (the part this tool changes). The whole Skills
    row also counts Claude Code's built-in skills and is rounded to 0.1k, so it is only the fallback."""
    b, a_ = res["before"], res["after"]
    ob, oa = _own(b), _own(a_)
    if ob is not None and oa is not None:
        return f"Your skills' list tokens per request (measured by /context, built-in skills not counted): {ob} -> {oa}"
    if b and a_:
        return (f"Whole Skills row of /context, built-in skills included, rounded to 100 (measured): "
                f"{b['tokens']} -> {a_['tokens']}")
    return f"Your skills' list tokens per request (estimate from text length, not measured): about {res['est_before']} -> about {res['est_after']}"


def after_lines(res: dict, report_path: str) -> list:
    return [list_line(res),
            f"Skills listed by name only: {len(res['trimmed'])}",
            f"Broken skills fixed: {len(res['fixed'])}",
            f"Router: {'on' if res['router'] else 'off'}",
            f"Report: {report_path}"]


def _restore_line(r: dict) -> str:
    if r.get('cancelled'):
        return 'Cancelled; no files changed.'
    if not r.get("verified", True):
        return "Restore did NOT verify: " + ", ".join(str(m) for m in r["mismatches"])
    return (f"Undone: restored {r['restored']} file(s), removed {r['deleted']} file(s) the tool created. "
            "Every restored file matches its saved hash.")


def _too_old():
    ver = install.cli_version()
    if ver is not None and ver < install.MIN_CLI:
        print(f"Claude Code {'.'.join(map(str, ver))} is older than {'.'.join(map(str, install.MIN_CLI))}; "
              "the hook form this tool uses is not proven there. Not run.")
        return True
    return False


# ---------------------------------------------------------------- commands

def cmd_tune(a) -> int:
    if getattr(a, "preview", False) and not getattr(a, "json", False):
        print_preview(build_plan(a))
        return 0
    if getattr(a, "summary", False) or getattr(a, "json", False):
        plan = build_plan(a)
        if a.json:
            print(json.dumps(summary_json(plan)))
        else:
            print("\n".join(summary_lines(plan)))
            if _partial(plan):
                print(_partial(plan))
        return 0
    if _too_old():
        return 2
    print("too-many-skills: reading your skills and session history...", file=sys.stderr, flush=True)
    plan = build_plan(a)
    print("\n".join(summary_lines(plan)))
    if _partial(plan):
        print(_partial(plan))
    level = a.apply
    if level is None:
        hp = write_report(a, plan, None)
        by_cls = {c: [x for x in plan["changes"] if x["cls"] == c] for c in ("safe", "medium")}
        print(f"Proposed: {len(by_cls['safe'])} safe (repair broken skills), {len(by_cls['medium'])} medium "
              f"(list by name only). Left alone: {len(plan['left_alone'])} plugin skill(s).")
        for x in plan["changes"][:10]:
            print(f"  [{x['cls']}] {x['name']}: {x['change']}")
        if len(plan["changes"]) > 10:
            print(f"  ... and {len(plan['changes']) - 10} more in the report")
        print(f"Dry run: nothing was changed. Report: {hp}")
        print("To apply: python too-many-skills.py tune --apply safe   (or --apply all)")
        return 0
    res = apply_plan(a, plan, level, a.yes, getattr(a, "rewrite", False))
    hp = write_report(a, plan, res)
    print("\n".join(after_lines(res, hp)))
    print("Done. Start a new Claude Code session to use it.")
    print("To put everything back: " + UNDO_CMD)
    return 0


def print_preview(plan):
    print("\n".join(summary_lines(plan)))
    print('Report preview — nothing applied; no model calls:')
    for change in plan['changes']:
        print(f"  [{change['cls']}] {change['name']}: {change['change']} — {change['reason']}")
    if not plan['changes']:
        print('  No proposed repairs.')
    for item in plan['left_alone']:
        print(f"  Left alone: {item['name']} — {item['reason']}")


MENU_TEXT = """1  Repair unreadable skill descriptions — no model calls
2  Repair descriptions, shorten rarely used entries and install routing (about {n} Claude model calls on your login; 30 MB download)

U  Undo the last repair
D  Done — leave everything unchanged
S  Save the report — no repairs or model calls"""


def _read(prompt: str):
    try:
        return input(prompt).strip()
    except EOFError:
        return None


def _pick(valid: str, prompt: str):
    for _ in range(3):
        ans = _read(prompt)
        if ans is None:
            return None
        if len(ans) == 1 and ans.lower() in valid:
            return ans.lower()
        print(f"Choose: {', '.join(valid)}.")
    return None


def menu(a) -> int:
    """The no-argument screen in a terminal: five lines, four choices, one digit."""
    from . import expand, index as ix
    if _too_old():
        return 2
    print("too-many-skills: reading your skills and session history...", file=sys.stderr, flush=True)
    plan = build_plan(a)
    print_preview(plan)
    if _partial(plan):
        print(_partial(plan))
    print()
    n_calls = expand.estimate(ix._dedupe(plan["skills"]))["calls"]
    print(MENU_TEXT.format(n=n_calls))
    choice = _pick("12uds", "Choose repair 1-2, Undo U, Done D or Save S: ")
    if choice is None or choice == 'd':
        return 0
    sdir = plan["sdir"]
    if choice == "u":
        r = undo_last(sdir, on_conflict=choose_undo_conflicts)
        print(_restore_line(r) if r["sessions"] else "Nothing to undo.")
        return 0 if r["verified"] else 1
    if choice == "s":
        hp = write_report(a, plan, None)
        print(f"Nothing was changed. Report: {hp}")
        return 0
    res = apply_plan(a, plan, "safe" if choice == "1" else "all", yes=True)
    hp = write_report(a, plan, res)
    print()
    print("\n".join(after_lines(res, hp)))
    print()
    print("U  Undo the repair\nD  Done — keep the result")
    if _pick("ud", "Undo U / Done D: ") == "u":
        r = undo_last(sdir, on_conflict=choose_undo_conflicts)
        print(_restore_line(r))
        return 0 if r["verified"] else 1
    print("Done. Start a new Claude Code session to use it.")
    return 0
