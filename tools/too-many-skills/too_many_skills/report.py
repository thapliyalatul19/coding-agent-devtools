"""One self-contained HTML page and a markdown file from a flow result JSON (see benchmarks/estate_flow.py)."""
from __future__ import annotations

import html
import json
import os


def _partial_note(u):
    from .usage import partial_note
    return partial_note(u)


def _pct(x):
    return "n/a" if x is None else f"{100 * x:.1f}%"


def _fmt(n):
    return "n/a" if n is None else f"{n:,.0f}"


def _rows(data: dict) -> list:
    b, a = data["before"], data["after"]
    rows = [
        ("Skill list in every request (tokens, `/context`)", _fmt(b["list_tokens"]), _fmt(a["list_tokens"]),
         _delta(b["list_tokens"], a["list_tokens"])),
        ("First-request input tokens, mean over probes", _fmt(b["probe"]["mean_first_call_input"]),
         _fmt(a["probe"]["mean_first_call_input"]),
         _delta(b["probe"]["mean_first_call_input"], a["probe"]["mean_first_call_input"])),
        ("Model invoked the right skill (or none when none fits)",
         f"{b['probe']['all']['right']}/{b['probe']['all']['n']} ({_pct(b['probe']['all']['rate'])})",
         f"{a['probe']['all']['right']}/{a['probe']['all']['n']} ({_pct(a['probe']['all']['rate'])})", ""),
    ]
    for s, v in sorted(b["probe"]["slices"].items()):
        av = a["probe"]["slices"].get(s, {"right": 0, "n": 0, "rate": None})
        rows.append((f"  slice: {s}", f"{v['right']}/{v['n']}", f"{av['right']}/{av['n']}",
                     "fell" if (av["rate"] or 0) < (v["rate"] or 0) else ""))
    return rows


def _delta(x, y):
    if not x or y is None:
        return ""
    return f"{100 * (y - x) / x:+.1f}%"


def router_lines(data: dict) -> list:
    """Plain sentences for the router section, worse held slice first."""
    r = data.get("router", {})
    out = []
    sl = [(k, r[k]) for k in ("first_split", "extra_split") if r.get(k) and r[k].get("n_skill")]
    if len(sl) > 1:
        sl.sort(key=lambda kv: kv[1]["top2"] / kv[1]["n_skill"])
        for k, v in sl:
            out.append(f"Held slice '{k.replace('_', ' ')}': right skill in the top 2 on {v['top2']}/{v['n_skill']} "
                       f"({_pct(v['top2'] / v['n_skill'])}).")
    out.append(f"All held skill prompts: {r.get('held_top2')}/{r.get('held_n')} ({_pct(r.get('held_rate'))}).")
    out.append(f"Generic no-skill prompts where it named a skill anyway: {r.get('held_false_push')}/{r.get('held_n_none')}.")
    if r.get("nearmiss_n"):
        out.append(f"Near-miss no-skill requests (they share a skill's topic but need none): router named a skill on "
                   f"{r['nearmiss_router_pushed']}/{r['nearmiss_n']}.")
    nm = data.get("nearmiss_model")
    if nm:
        out.append(f"On those near-miss requests the model called a skill {nm['before_wrong']}/{nm['before_n']} times "
                   f"before and {nm['after_wrong']}/{nm['after_n']} after.")
    t = r.get("timing") or {}
    for x in (t.get("standalone") or []) if isinstance(t, dict) else []:
        w = x["whole_hook_ms"]
        out.append(f"Hook time per prompt ({x['mode']} priority, n={x['n']}, new process each time): "
                   f"p50 {w['p50']} ms, p95 {w['p95']} ms, max {w['max']} ms.")
    if r.get("floor"):
        out.append(f"Confidence floor: the shipped default {r['floor']}, not tuned on these prompts.")
    return out


def money_note(data: dict) -> str:
    b, a = data["before"]["probe"], data["after"]["probe"]
    return ("The skill list sits at the start of the prompt, in the part Claude Code caches. A cached token is billed "
            "at about a tenth of a fresh input token, so the bill falls much less than the token count. "
            f"Measured on these probes: total input tokens {_fmt(b['sum_total_input'])} -> {_fmt(a['sum_total_input'])}; "
            f"of which cache reads {_fmt(b['sum_cache_read'])} -> {_fmt(a['sum_cache_read'])}; "
            f"reported cost USD {b['sum_cost_usd']} -> {a['sum_cost_usd']}. "
            "The saving that matters most on a subscription is context room: the list is paid on every turn of every session.")


def write_report(data: dict, out_dir: str):
    os.makedirs(out_dir, exist_ok=True)
    rows = _rows(data)
    r = data.get("router", {})
    misses_model = [m for m in data["after"]["probe_rows"] if not m["right"]]
    misses_router = r.get("held_misses", [])
    changes = data.get("changes", {})
    title = data.get("title", "too-many-skills report")
    md = [f"# {title}", "", data.get("summary", ""), "", "| measure | before | after | change |", "|---|---|---|---|"]
    md += [f"| {a} | {b} | {c} | {d} |" for a, b, c, d in rows]
    md += ["", "## Router (no model call)", ""] + [f"- {x}" for x in router_lines(data)] + ["",
           "## Money", "", money_note(data), "",
           "## What was changed", "",
           f"- Descriptions rewritten: {changes.get('descriptions', 0)} (bodies never edited).",
           f"- Skills listed by name only (still invocable): {changes.get('name_only', 0)}.",
           f"- Router hook added: {changes.get('hook', False)}.", "",
           "## Every miss after the change (model probes)", ""]
    md += [f"- {m['id']} [{m['slice']}]: expected {m['expected'] or 'none'}, model called {m['skills_called'] or 'nothing'}"
           for m in misses_model] or ["- none"]
    md += ["", "## Every router miss on the held prompts", ""]
    md += [f"- {m.get('id')}: expected {m.get('expected')}, router said {m.get('got') or 'nothing'}" for m in misses_router] or ["- none"]
    md += ["", "## How to undo", "", "`python too-many-skills.py undo` restores every changed file byte for byte; "
           "`python too-many-skills.py uninstall` also removes the tool's state folder.", "",
           "## Limits", ""] + [f"- {x}" for x in data.get("limits", [])]
    md_text = "\n".join(md) + "\n"
    e = html.escape
    trs = "\n".join(f"<tr><td>{e(a)}</td><td>{e(b)}</td><td>{e(c)}</td><td>{e(d)}</td></tr>" for a, b, c, d in rows)
    lis_m = "\n".join(f"<li>{e(str(m['id']))} [{e(m['slice'])}]: expected {e(str(m['expected'] or 'none'))}, model called {e(str(m['skills_called'] or 'nothing'))}</li>" for m in misses_model) or "<li>none</li>"
    lis_r = "\n".join(f"<li>{e(str(m.get('id')))}: expected {e(str(m.get('expected')))}, router said {e(str(m.get('got') or 'nothing'))}</li>" for m in misses_router) or "<li>none</li>"
    lim = "\n".join(f"<li>{e(x)}</li>" for x in data.get("limits", []))
    router_html = "\n".join(f"<li>{e(x)}</li>" for x in router_lines(data))
    page = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title><style>
body{{font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem;color:#1b1b1b;background:#fff}}
@media (prefers-color-scheme:dark){{body{{color:#e8e8e8;background:#141414}}td,th{{border-color:#444}}}}
table{{border-collapse:collapse;width:100%;margin:1rem 0}}td,th{{border:1px solid #ccc;padding:.4rem .6rem;text-align:left}}
td:nth-child(n+2){{font-variant-numeric:tabular-nums}}h1{{font-size:1.6rem}}.note{{padding:.8rem;border-left:4px solid #2a6;background:rgba(40,160,90,.08)}}
</style></head><body>
<h1>{e(title)}</h1><p>{e(data.get('summary', ''))}</p>
<table><thead><tr><th>measure</th><th>before</th><th>after</th><th>change</th></tr></thead><tbody>{trs}</tbody></table>
<h2>Router (no model call)</h2><ul>{router_html}</ul>
<h2>Money</h2><p class="note">{e(money_note(data))}</p>
<h2>What was changed</h2><ul><li>Descriptions rewritten: {changes.get('descriptions', 0)} (bodies never edited).</li>
<li>Skills listed by name only (still invocable): {changes.get('name_only', 0)}.</li><li>Router hook added: {changes.get('hook', False)}.</li></ul>
<h2>Every miss after the change (model probes)</h2><ul>{lis_m}</ul>
<h2>Every router miss on the held prompts</h2><ul>{lis_r}</ul>
<h2>How to undo</h2><p><code>python too-many-skills.py undo</code> restores every changed file byte for byte; <code>python too-many-skills.py uninstall</code> also removes the tool's state folder.</p>
<h2>Limits</h2><ul>{lim}</ul>
</body></html>
"""
    hp = os.path.join(out_dir, "report.html")
    mp = os.path.join(out_dir, "report.md")
    open(hp, "w", encoding="utf-8").write(page)
    open(mp, "w", encoding="utf-8").write(md_text)
    with open(os.path.join(out_dir, "numbers.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    return hp, mp


STILL_LISTED = "Claude Code still lists every skill by name; trimmed skills can still be used."
CLASS_WORDS = {"safe": "safe", "medium": "medium", "risky": "risky"}


def _tok(m, est=None):
    if m:
        return _fmt(m["tokens"])
    return "not measured" if est is None else f"about {_fmt(est)} (estimate)"


def _own(m):
    if not m or m.get("own_tokens") is None:
        return "not measured"
    return ("at most " if m.get("own_upper") else "") + _fmt(m["own_tokens"])


def write_tune_report(data: dict, out_dir: str):
    """Report for `tune`: dry run or applied. `data` keys: mode, skills, before/after (measure dicts or None),
    est_before/est_after, changes [{name, cls, change, reason, applied}], left_alone [{name, reason}],
    flagged [{name, reason}], suggestions, usage, undo, arms, tokens_saved, rewritten."""
    os.makedirs(out_dir, exist_ok=True)
    e = html.escape
    b, a = data.get("before"), data.get("after")
    done = data.get("est_after") is not None
    delta = _delta(b["tokens"], a["tokens"]) if b and a else ""
    rows = [("Skills found", str(data["skills"]), str(data["skills"]), ""),
            ("Your skills in the list (tokens, measured per skill by `/context`; built-in skills not counted)",
             _own(b), _own(a) if done else "not applied", ""),
            ("Whole Skills row of `/context` (tokens; includes built-in skills, rounded to 100)",
             _tok(b), _tok(a) if done else "not applied", delta),
            ("Your skills in the list, estimate from text length (tokens)", _fmt(data.get("est_before")),
             _fmt(data.get("est_after")) if done else "not applied", "")]
    changes = list(data.get("changes", []))
    left = list(data.get("left_alone", []))
    flagged = list(data.get("flagged", []))
    usage = data.get("usage") or {}
    counts = sorted((usage.get("counts") or {}).items(), key=lambda kv: (-kv[1], kv[0]))
    undo = data.get("undo", "python too-many-skills.py undo")
    title = "too-many-skills tune report: " + data.get("mode", "")
    if usage.get("sessions"):
        use_line = (f"Skill uses counted in the last {usage['days']} days: {sum(v for _, v in counts)} "
                    f"across {usage['sessions']} session file(s) (names and counts only).")
        pn = _partial_note(usage)
        if pn:
            use_line += " " + pn
    else:
        use_line = "No usage history found, so no usage counts."
    ch_rows = [(c["cls"], c["name"], c["change"], c["reason"], "yes" if c.get("applied") else "no") for c in changes]
    md = [f"# {title}", "", STILL_LISTED, "", "| measure | before | after | change |", "|---|---|---|---|"]
    md += [f"| {x} | {y} | {z} | {w} |" for x, y, z, w in rows]
    md += ["", f"A safe + medium apply would save about {data.get('tokens_saved', 0)} tokens per request.",
           "", f"## Proposed changes ({len(changes)})", "",
           "| class | skill | change | why | applied |", "|---|---|---|---|---|"]
    md += [f"| {c} | {n} | {ch} | {w} | {ap} |" for c, n, ch, w, ap in ch_rows] or ["| none | | | | |"]
    md += ["", "Risky (model rewrite of descriptions): only after model consent and `--rewrite`; "
           f"rewritten this run: {data.get('rewritten', 0)}.",
           "", f"## Left alone ({len(left)})", ""] + ([f"- {x['name']}: {x['reason']}" for x in left] or ["- none"])
    md += ["", f"## Consider removing ({len(flagged)})", ""] + (
        [f"- {x['name']}: {x['reason']}" for x in flagged] or ["- none"])
    if data.get("suggestions"):
        md += ["", "## Other suggestions (not applied)", ""] + [f"- {x}" for x in data["suggestions"]]
    md += ["", "## Usage", "", use_line, ""] + [f"- {n}: {c}" for n, c in counts]
    md += ["", "## Router", "", f"Arms: {data.get('arms', 'off')}.", "",
           "## How to undo", "", f"`{undo}` restores every changed file byte for byte.", ""]
    trs = "\n".join(f"<tr><td>{e(x)}</td><td>{e(y)}</td><td>{e(z)}</td><td>{e(w)}</td></tr>" for x, y, z, w in rows)
    crs = "\n".join("<tr>" + "".join(f"<td>{e(str(v))}</td>" for v in r) + "</tr>" for r in ch_rows) or \
        "<tr><td colspan=5>none</td></tr>"
    li = lambda xs: "\n".join(f"<li>{e(str(x))}</li>" for x in xs) or "<li>none</li>"  # noqa: E731
    sugg = (f"<h2>Other suggestions (not applied)</h2><ul>{li(data['suggestions'])}</ul>") if data.get("suggestions") else ""
    use_items = li(f"{n}: {c}" for n, c in counts) if counts else ""
    page = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title><style>
body{{font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;max-width:960px;margin:2rem auto;padding:0 1rem;color:#1b1b1b;background:#fff}}
@media (prefers-color-scheme:dark){{body{{color:#e8e8e8;background:#141414}}td,th{{border-color:#444}}}}
table{{border-collapse:collapse;width:100%;margin:1rem 0}}td,th{{border:1px solid #ccc;padding:.4rem .6rem;text-align:left;vertical-align:top}}
h1{{font-size:1.5rem}}.note{{padding:.8rem;border-left:4px solid #2a6;background:rgba(40,160,90,.08)}}
</style></head><body>
<h1>{e(title)}</h1><p class="note">{e(STILL_LISTED)}</p>
<table><thead><tr><th>measure</th><th>before</th><th>after</th><th>change</th></tr></thead><tbody>{trs}</tbody></table>
<p>A safe + medium apply would save about {data.get('tokens_saved', 0)} tokens per request.</p>
<h2>Proposed changes ({len(changes)})</h2>
<table><thead><tr><th>class</th><th>skill</th><th>change</th><th>why</th><th>applied</th></tr></thead><tbody>{crs}</tbody></table>
<p>Risky (model rewrite of descriptions): only after model consent and <code>--rewrite</code>; rewritten this run: {data.get('rewritten', 0)}.</p>
<h2>Left alone ({len(left)})</h2><ul>{li(f"{x['name']}: {x['reason']}" for x in left)}</ul>
<h2>Consider removing ({len(flagged)})</h2><ul>{li(f"{x['name']}: {x['reason']}" for x in flagged)}</ul>
{sugg}<h2>Usage</h2><p>{e(use_line)}</p><ul>{use_items}</ul>
<h2>Router</h2><p>Arms: {e(str(data.get('arms', 'off')))}.</p>
<h2>How to undo</h2><p><code>{e(undo)}</code> restores every changed file byte for byte.</p>
</body></html>
"""
    hp = os.path.join(out_dir, "report.html")
    mp = os.path.join(out_dir, "report.md")
    with open(hp, "w", encoding="utf-8") as f:
        f.write(page)
    with open(mp, "w", encoding="utf-8") as f:
        f.write("\n".join(md) + "\n")
    with open(os.path.join(out_dir, "numbers.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    return hp, mp
