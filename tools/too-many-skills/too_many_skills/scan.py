"""Read-only report on a set of skills: size, trigger visibility, YAML and reference problems."""
from __future__ import annotations

import os
import re

from .skills import LISTING_CAP_CHARS

TRIGGER_WINDOW = 250
NEAR_DUP_JACCARD = 0.6
SOURCE_RANK = {"user": 0, "project": 1, "plugin": 2}

CUE_RE = re.compile(r"use when|use for|use this|when the user|trigger|\"[^\"]{2,}\"|\u201c[^\u201d]{2,}\u201d", re.I)
QUOTE_RE = re.compile(r"\"([^\"]{2,})\"|\u201c([^\u201d]{2,})\u201d")
_WORD_RE = re.compile(r"[a-z0-9']+")
_REF_RE = re.compile(r"(?<![\w/.:\\-])((?:scripts|references|assets|templates)/[\w./-]+)")
_LINK_RE = re.compile(r"\]\(([^)\s]+)\)")


def quoted_phrases(text: str) -> list:
    return [(a or b).strip().lower() for a, b in QUOTE_RE.findall(text)]


def first_cue_pos(text: str) -> int:
    m = CUE_RE.search(text)
    return m.start() if m else -1


def word_set(text: str) -> set:
    return {w for w in _WORD_RE.findall(text.lower()) if len(w) >= 3}


def jaccard(a: set, b: set) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def _is_external(ref: str) -> bool:
    r = ref.strip()
    return (not r or "://" in r or r.startswith(("#", "/", "\\", "mailto:", "http"))
            or re.match(r"^[A-Za-z]:[\\/]", r) is not None)


def dead_references(skill) -> list:
    cands = []
    for m in _REF_RE.finditer(skill.body):
        cands.append(m.group(1))
    for m in _LINK_RE.finditer(skill.body):
        cands.append(m.group(1))
    out, seen = [], set()
    for c in cands:
        c = c.split("#", 1)[0].rstrip(".,;:)'\"")
        if _is_external(c) or not c:
            continue
        norm = os.path.normpath(c)
        if norm in seen:
            continue
        seen.add(norm)
        if not os.path.exists(os.path.join(skill.skill_dir, norm)):
            out.append(c[2:] if c.startswith("./") else c)
    return out


def est_tokens(listed: str, name: str) -> int:
    return round(len(listed) / 4 + len(name) / 4 + 4)


def scan(skills: list, budget_chars: int | None = None) -> dict:
    rows = []
    for s in skills:
        listed = s.listed_text
        full = s.full_listing_text
        row = {
            "name": s.name,
            "source": s.source,
            "path": s.path,
            "chars": len(listed),
            "cut_chars": max(0, len(full) - LISTING_CAP_CHARS),
            "trigger_visible": 0 <= first_cue_pos(listed) < TRIGGER_WINDOW,
            "yaml_problems": list(s.yaml_problems),
            "yaml_fallback_description": bool(s.yaml_problems),
            "no_frontmatter": not s.has_frontmatter,
            "model_invocable": s.model_invocable,
            "dead_references": dead_references(s),
            "est_tokens": est_tokens(listed, s.name),
        }
        if s.yaml_problems:
            row["note"] = ("Claude Code loads this skill with NO fields set; its description falls back "
                           "to the first body line: " + repr(s.description[:80]))
        rows.append(row)

    by_name: dict = {}
    for s in skills:
        by_name.setdefault(s.name, []).append(s)
    duplicates = []
    for name, group in by_name.items():
        if len(group) > 1:
            ordered = sorted(group, key=lambda x: SOURCE_RANK.get(x.source, 9))
            duplicates.append({"name": name,
                               "winner": {"source": ordered[0].source, "path": ordered[0].path},
                               "shadowed": [{"source": g.source, "path": g.path} for g in ordered[1:]]})

    sets = [(s, word_set(s.listed_text)) for s in skills]
    near = []
    for i in range(len(sets)):
        for j in range(i + 1, len(sets)):
            if sets[i][0].name == sets[j][0].name:
                continue
            sim = jaccard(sets[i][1], sets[j][1])
            if sim >= NEAR_DUP_JACCARD:
                near.append({"a": sets[i][0].name, "b": sets[j][0].name, "jaccard": round(sim, 3)})

    phrases: dict = {}
    for s in skills:
        for ph in set(quoted_phrases(s.listed_text)):
            phrases.setdefault(ph, set()).add(s.name)
    shared = [{"phrase": ph, "skills": sorted(names)} for ph, names in sorted(phrases.items()) if len(names) > 1]

    total_chars = sum(r["chars"] for r in rows)
    total_tokens = sum(r["est_tokens"] for r in rows)
    totals = {"skills": len(rows), "chars": total_chars, "est_tokens": total_tokens,
              "budget_chars": budget_chars}
    if budget_chars is not None:
        totals["over_budget"] = total_chars > budget_chars
        totals["over_budget_by_chars"] = max(0, total_chars - budget_chars)
    return {"skills": rows, "duplicates": duplicates, "near_duplicates": near,
            "shared_triggers": shared, "totals": totals}


def format_text(report: dict) -> str:
    t = report["totals"]
    lines = ["%d skills, %d chars listed, about %d tokens" % (t["skills"], t["chars"], t["est_tokens"])]
    if t.get("budget_chars") is not None:
        lines.append("budget %d chars: %s" % (t["budget_chars"],
                     ("OVER by %d chars" % t["over_budget_by_chars"]) if t["over_budget"] else "within budget"))
    problems = 0
    for r in report["skills"]:
        msgs = []
        if r["yaml_problems"]:
            msgs.append("YAML broken, ALL fields ignored (description falls back to first body line): "
                        + "; ".join(r["yaml_problems"]))
        if r["no_frontmatter"]:
            msgs.append("no frontmatter")
        if r["cut_chars"]:
            msgs.append("%d chars cut beyond the %d cap" % (r["cut_chars"], LISTING_CAP_CHARS))
        if not r["trigger_visible"] and not r["yaml_problems"]:
            msgs.append("no trigger cue in the first %d chars" % TRIGGER_WINDOW)
        for d in r["dead_references"]:
            msgs.append("dead reference: " + d)
        if msgs:
            problems += 1
            lines.append("- %s [%s]" % (r["name"], r["source"]))
            lines.extend("    " + m for m in msgs)
    for d in report["duplicates"]:
        lines.append("- duplicate name %s: %s wins, shadowed: %s" % (
            d["name"], d["winner"]["source"], ", ".join(x["source"] for x in d["shadowed"])))
    for n in report["near_duplicates"]:
        lines.append("- near-duplicate descriptions: %s / %s (%.2f)" % (n["a"], n["b"], n["jaccard"]))
    for sh in report["shared_triggers"]:
        lines.append('- trigger phrase "%s" claimed by: %s' % (sh["phrase"], ", ".join(sh["skills"])))
    if not problems and not (report["duplicates"] or report["near_duplicates"] or report["shared_triggers"]):
        lines.append("No problems found.")
    return "\n".join(lines)
