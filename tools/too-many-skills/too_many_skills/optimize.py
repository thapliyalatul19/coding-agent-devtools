"""Propose tighter skill descriptions and apply them with a byte-exact backup.

Rules mode only reorders, trims and quotes; it never invents words. Model mode builds a
prompt and parses a reply, but this module never calls a model itself.
"""
from __future__ import annotations

import difflib
import json
import re
import textwrap
from dataclasses import dataclass, field

from . import skills as _skills
from .backup import BackupSession
from .scan import CUE_RE, TRIGGER_WINDOW

MAX_DESC_CHARS = 1024
EDITABLE_SOURCES = ("user", "project")


@dataclass
class Proposal:
    name: str
    path: str
    old: str
    new: str
    reasons: list = field(default_factory=list)


def collapse_ws(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


def split_sentences(text: str) -> list:
    """Split at . ! ? followed by space, never inside a quoted phrase."""
    out, start, in_q = [], 0, False
    i, n = 0, len(text)
    while i < n:
        c = text[i]
        if c == '"':
            in_q = not in_q
        elif c == "\u201c":
            in_q = True
        elif c == "\u201d":
            in_q = False
        elif c in ".!?" and not in_q:
            j = i + 1
            while j < n and text[j] in "\"'\u201d\u2019)":
                j += 1
            if j >= n or text[j] == " ":
                out.append(text[start:j].strip())
                start = j
                i = j
                continue
        i += 1
    tail = text[start:].strip()
    if tail:
        out.append(tail)
    return [s for s in out if s]


def _inside_quote(text: str, idx: int) -> bool:
    q = False
    for c in text[:idx]:
        if c == '"':
            q = not q
        elif c == "\u201c":
            q = True
        elif c == "\u201d":
            q = False
    return q


def _trim(text: str, limit: int = MAX_DESC_CHARS) -> str:
    if len(text) <= limit:
        return text
    kept, total = [], 0
    for s in split_sentences(text):
        add = len(s) + (1 if kept else 0)
        if total + add > limit:
            break
        kept.append(s)
        total += add
    if kept:
        return " ".join(kept)
    idx = text.rfind(" ", 0, limit)
    while idx > 0 and _inside_quote(text, idx):
        idx = text.rfind(" ", 0, idx)
    cut = text[:idx if idx > 0 else limit].rstrip(" ,;:")
    return cut if cut[-1:] in ".!?" else cut + "."


def _editable_view(s):
    """(old_description, when_to_use, ok, broken) for a skill we may edit."""
    if s.source not in EDITABLE_SOURCES or not s.has_frontmatter:
        return None
    if s.yaml_problems:
        if not all(p.startswith("description:") for p in s.yaml_problems):
            return None  # another key is broken; rewriting description cannot fix it
        f = getattr(s, "fields_if_fixed", {})
        broken = True
    else:
        f, broken = s.fields, False
    desc = f.get("description")
    if not isinstance(desc, str) or not desc.strip():
        return None
    wtu = f.get("when_to_use", "")
    return desc, (wtu if isinstance(wtu, str) else ""), broken


def propose(skills: list, mode: str = "rules") -> list:
    if mode != "rules":
        raise ValueError("propose() only supports mode='rules'; use model_prompt/parse_model_reply for a model")
    out = []
    for s in skills:
        view = _editable_view(s)
        if view is None:
            continue
        old, wtu, broken = view
        reasons = []
        text = collapse_ws(old)
        if broken:
            reasons.append("quote the description: unquoted YAML broke the whole skill, quoting restores it")
        if text != old:
            reasons.append("collapse whitespace")
        wtu_len = len(collapse_ws(wtu)) + 1 if wtu.strip() else 0
        m = CUE_RE.search(text)
        if m:
            sents = split_sentences(text)
            pos, idx, end = 0, 0, len(text)
            for k, snt in enumerate(sents):
                if m.start() < pos + len(snt) + 1:
                    idx, end = k, pos + len(snt)
                    break
                pos += len(snt) + 1
            over_cap = len(text) + wtu_len > _skills.LISTING_CAP_CHARS
            # Move the cue sentence to the front when the cue is late, or when the text is over the cap
            # and that sentence would be lost by the trim. A cue already inside the window stays put.
            if idx > 0 and (m.start() > TRIGGER_WINDOW or (over_cap and end > MAX_DESC_CHARS)):
                sents.insert(0, sents.pop(idx))
                text = " ".join(sents)
                reasons.append("move the sentence with the first trigger cue to the front")
        if len(text) > MAX_DESC_CHARS:
            before = len(text)
            quoted_before = len(re.findall(r"\"[^\"]{2,}\"", text))
            text = _trim(text)
            r = "trim from %d to %d chars at a sentence boundary" % (before, len(text))
            if len(re.findall(r"\"[^\"]{2,}\"", text)) < quoted_before:
                r += " (a later sentence with a quoted phrase was dropped; check it)"
            reasons.append(r)
        if broken or text != old:
            out.append(Proposal(s.name, s.path, old, text, reasons))
    return out


def model_prompt(skills: list) -> str:
    editable = [s for s in skills if _editable_view(s) is not None]
    context = [s for s in skills if _editable_view(s) is None]
    lines = [
        "Rewrite the description of each Claude Code skill below so the model picks the right skill.",
        "Rules:",
        "- Put the trigger first: the situation or phrases that should make Claude choose this skill.",
        "- Keep it under 300 characters unless more is truly needed; never exceed 1024.",
        "- Keep every distinct quoted trigger phrase of the original.",
        "- No two skills may claim the same trigger phrase; make each trigger specific to its skill.",
        "- Do not add facts the original does not state.",
        "- Return ONLY a JSON object mapping skill name to the new description, for the skills under EDIT:",
        '  {"skill-name": "new description", ...}',
        "",
        "EDIT:",
    ]
    for s in editable:
        desc, wtu, _ = _editable_view(s)
        lines.append("- name: %s" % s.name)
        lines.append("  description: %s" % json.dumps(collapse_ws(desc), ensure_ascii=False))
        if wtu.strip():
            lines.append("  when_to_use (stays as is): %s" % json.dumps(collapse_ws(wtu), ensure_ascii=False))
    if context:
        lines += ["", "CONTEXT ONLY (read-only, do not rewrite, but do not collide with their triggers):"]
        for s in context:
            lines.append("- %s: %s" % (s.name, json.dumps(collapse_ws(s.listed_text)[:300], ensure_ascii=False)))
    return "\n".join(lines) + "\n"


def parse_model_reply(text: str, skills: list) -> list:
    body = text.strip()
    m = re.search(r"```(?:json)?\s*(.*?)```", body, re.S | re.I)
    if m:
        body = m.group(1).strip()
    if not body.startswith("{"):
        a, b = body.find("{"), body.rfind("}")
        if a >= 0 and b > a:
            body = body[a:b + 1]
    try:
        data = json.loads(body)
    except ValueError:
        return []
    if not isinstance(data, dict):
        return []
    by_name = {s.name: s for s in skills}
    out = []
    for name, new in data.items():
        s = by_name.get(name)
        if s is None or not isinstance(new, str):
            continue
        view = _editable_view(s)
        if view is None:
            continue
        new = collapse_ws(new)
        if not new or len(new) > MAX_DESC_CHARS:
            continue
        old = view[0]
        if new == old:
            continue
        out.append(Proposal(s.name, s.path, old, new, ["model rewrite"]))
    return out


def unified_diff(p: Proposal) -> str:
    def wrap(t):
        return textwrap.wrap(t, 100, break_long_words=False, break_on_hyphens=False) or [""]
    return "\n".join(difflib.unified_diff(wrap(p.old), wrap(p.new), "a/%s" % p.name, "b/%s" % p.name,
                                          lineterm="", n=3))


_LINE_RE = re.compile(r"[^\n]*\n|[^\n]+")
_KEY_LINE = re.compile(r"^description[ \t]*:(?:[ \t]|$)")


def _yaml_dq(s: str) -> str:
    j = json.dumps(s, ensure_ascii=False)
    return j.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029").replace("\u0085", "\\u0085")


def _rewrite(raw: bytes, new: str) -> bytes:
    bom = b"\xef\xbb\xbf" if raw.startswith(b"\xef\xbb\xbf") else b""
    text = raw[len(bom):].decode("utf-8")
    lines = _LINE_RE.findall(text)
    if not lines or not re.match(r"---[ \t]*\r?\n$", lines[0]):
        raise ValueError("no frontmatter")
    end = None
    for k in range(1, len(lines)):
        if re.match(r"---[ \t]*(\r?\n)?$", lines[k]):
            end = k
            break
    if end is None:
        raise ValueError("frontmatter is not closed")
    fm = lines[1:end]
    start = None
    for k, ln in enumerate(fm):
        if _KEY_LINE.match(ln):
            start = k
            break
    if start is None:
        raise ValueError("no description key in frontmatter")
    stop = start + 1
    while stop < len(fm) and (fm[stop].startswith((" ", "\t")) or (
            not fm[stop].strip() and stop + 1 < len(fm) and fm[stop + 1].startswith((" ", "\t")))):
        stop += 1
    first = fm[start]
    eol = "\r\n" if first.endswith("\r\n") else "\n"
    # keep the original line ending of the LAST replaced line too, so the next line is untouched
    last = fm[stop - 1]
    eol_last = "\r\n" if last.endswith("\r\n") else ("\n" if last.endswith("\n") else eol)
    new_line = "description: " + _yaml_dq(new) + eol_last
    lines[1 + start:1 + stop] = [new_line]
    return bom + "".join(lines).encode("utf-8")


def apply(proposals: list, session: BackupSession) -> int:
    n = 0
    for p in proposals:
        session.save(p.path)
        with open(p.path, "rb") as f:
            raw = f.read()
        new_raw = _rewrite(raw, p.new)
        with open(p.path, "wb") as f:
            f.write(new_raw)
        chk = _skills.load_skill(p.path, "user")
        if chk.yaml_problems:
            raise RuntimeError("%s: YAML problems after rewrite: %s" % (p.path, chk.yaml_problems))
        if chk.description != p.new:
            raise RuntimeError("%s: description after rewrite does not match the proposal" % p.path)
        n += 1
    return n
