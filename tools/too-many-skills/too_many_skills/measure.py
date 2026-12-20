"""Before/after measurement on the user's own machine.

- list size: `claude -p /context` prints a per-skill token table; no model call.
- router accuracy: top-2 on a labelled prompt set (no model call).
- model right-skill rate and real token usage: headless probe calls in a MIRROR project folder that holds
  copies of the skills (bodies replaced by a stub, so a probe never runs a skill's commands) and the settings
  under test. The user's real configuration is never loaded or changed by a probe.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess

from .probe import run_probe, child_env, claude_binary

STUB = "\n\nThis is a measurement copy of the skill. Reply only: SKILL LOADED.\n"
_FM = re.compile(r"\A(﻿?---[ \t]*\r?\n.*?\r?\n---[ \t]*\r?\n?)", re.S)


def build_mirror(dst: str, skills: list, settings: dict) -> str:
    """Project folder with <dst>/.claude/skills/<name>/SKILL.md (frontmatter kept, body stubbed) + settings."""
    if os.path.exists(dst):
        shutil.rmtree(dst)
    root = os.path.join(dst, ".claude", "skills")
    os.makedirs(root)
    seen = set()
    for s in skills:
        folder = os.path.basename(os.path.dirname(s.path))
        if folder in seen:
            continue
        seen.add(folder)
        text = open(s.path, encoding="utf-8", errors="replace").read()
        m = _FM.match(text)
        head = m.group(1) if m else ""
        os.makedirs(os.path.join(root, folder))
        with open(os.path.join(root, folder, "SKILL.md"), "w", encoding="utf-8", newline="") as f:
            f.write(head + STUB)
    with open(os.path.join(dst, ".claude", "settings.json"), "w", encoding="utf-8") as f:
        json.dump(settings, f, indent=2)
    return dst


def context_tokens(project_dir: str, model: str, project_only: bool = True, config_dir: str | None = None) -> dict:
    """Parse `/context` output: total, the Skills row, and per-skill rows. No model call."""
    args = [claude_binary(), "-p", "/context", "--model", model, "--no-session-persistence", "--strict-mcp-config"]
    if project_only:
        args += ["--setting-sources", "project", "--tools", "Skill"]
    env = child_env()
    if config_dir:
        env["CLAUDE_CONFIG_DIR"] = config_dir
    p = subprocess.run(args, input="", capture_output=True, text=True, encoding="utf-8", errors="replace",
                       cwd=project_dir, env=env, timeout=300)
    out = p.stdout
    res = {"skills_row_k": None, "per_skill": {}, "raw_ok": "Context Usage" in out}
    # The category row is rounded by Claude Code ("3.1k", "2k"); a value below 1000 has no "k".
    m = re.search(r"\|\s*Skills\s*\|\s*([\d.]+)(k?)\s*\|", out)
    if m:
        res["skills_row_k"] = float(m.group(1)) / (1.0 if m.group(2) else 1000.0)
    # Per-skill rows read "~110" or, for a skill listed by name only, "< 20" (an upper bound).
    for name, src, lt, tok in re.findall(
            r"^\|\s*([^|]+?)\s*\|\s*(Project|User|Built-in|Plugin|[A-Za-z-]+)\s*\|\s*(<?)\s*~?(\d+)\s*\|", out, re.M):
        if name not in ("Skill", "Category"):
            res["per_skill"][name] = {"source": src, "tokens": int(tok), "upper_bound": bool(lt)}
    own = [v for v in res["per_skill"].values() if v["source"] in ("Project", "User")]
    res["listed_tokens_project"] = sum(v["tokens"] for v in own)
    res["listed_tokens_project_upper"] = any(v["upper_bound"] for v in own)
    res["listed_tokens_all"] = sum(v["tokens"] for v in res["per_skill"].values())
    return res


def measure_list(project_dir: str, model: str, config_dir: str | None = None):
    """The skill-list size from `claude -p /context` (no model call, the user's normal settings), or None when
    `claude` is missing or the read fails. Two numbers, and they differ:
      "tokens"      the whole Skills row of /context. It includes the built-in skills Claude Code always lists
                    (about 2,000 tokens, measured) and is rounded by Claude Code to 0.1k.
      "own_tokens"  the sum of the per-skill rows for YOUR user and project skills only (what this tool can change);
                    "own_upper" is true when a row read "< 20" (listed by name only), so the sum is an upper bound.
    {"tokens", "skills_row_k", "own_tokens", "own_upper", "listed"}"""
    try:
        ct = context_tokens(project_dir, model, project_only=False, config_dir=config_dir)
    except (OSError, subprocess.SubprocessError, ValueError):
        return None
    if not ct.get("raw_ok"):
        return None
    k = ct.get("skills_row_k")
    tokens = int(round(k * 1000)) if k is not None else ct.get("listed_tokens_all")
    if tokens is None:
        return None
    return {"tokens": tokens, "skills_row_k": k, "listed": len(ct.get("per_skill", {})),
            "own_tokens": ct.get("listed_tokens_project") if ct.get("per_skill") else None,
            "own_upper": bool(ct.get("listed_tokens_project_upper"))}


def probe_set(prompts: list, project_dir: str, model: str, log_path: str | None = None, tag: str = "") -> list:
    """Run every prompt once; record which skill the model invoked and token usage."""
    out = []
    for p in prompts:
        r = run_probe(p["prompt"], project_dir, model, max_turns=2)
        exp = p.get("expected")
        exp = exp if isinstance(exp, list) else ([exp] if exp else [])
        first = r.skill_calls[0] if r.skill_calls else None
        row = {"id": p.get("id"), "slice": p.get("slice", ""), "expected": exp, "first_skill": first,
               "skills_called": r.skill_calls,
               "right": (first in exp) if exp else (first is None),
               "first_call_input": r.first_call_input_total, "total_input": r.total_input,
               "cache_read": r.cache_read_tokens, "cache_write": r.cache_creation_tokens,
               "output": r.output_tokens, "cost_usd": r.cost_usd, "ok": r.ok or r.result_subtype == "error_max_turns",
               "error": r.error if not r.ok else ""}
        out.append(row)
        if log_path:
            with open(log_path, "a", encoding="utf-8") as f:
                f.write(json.dumps({"tag": tag, **row}) + "\n")
    return out


def summarize(rows: list) -> dict:
    def rate(rs):
        rs = [r for r in rs if r["ok"]]
        return {"n": len(rs), "right": sum(r["right"] for r in rs),
                "rate": (sum(r["right"] for r in rs) / len(rs)) if rs else None}
    slices = sorted({r["slice"] for r in rows})
    ok = [r for r in rows if r["ok"]]
    return {"all": rate(rows), "slices": {s: rate([r for r in rows if r["slice"] == s]) for s in slices},
            "mean_first_call_input": (sum(r["first_call_input"] for r in ok) / len(ok)) if ok else None,
            "sum_total_input": sum(r["total_input"] for r in ok),
            "sum_cache_read": sum(r["cache_read"] for r in ok),
            "sum_cache_write": sum(r["cache_write"] for r in ok),
            "sum_cost_usd": round(sum(r["cost_usd"] or 0 for r in ok), 4),
            "errors": [r["id"] for r in rows if not r["ok"]]}
