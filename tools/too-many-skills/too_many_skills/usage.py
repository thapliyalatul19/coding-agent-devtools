"""How often each skill was used, counted locally from Claude Code session history.

Reads <config dir>/projects/*/*.jsonl (the top level of each project folder only). For each assistant
line it counts `Skill` tool calls by skill name. It never stores or prints any prompt or message text:
only names and counts leave this module. Standard library only.
"""
from __future__ import annotations

import json
import os
import sys
import time

MAX_FILES = 2000
MAX_SECONDS = 20.0
MAX_LINE = 8 * 1024 * 1024  # characters; a longer single line is skipped
_clock = time.monotonic  # replaced in tests
_MARKS = ('"name":"Skill"', '"name": "Skill"')


class _Progress:
    """Prints one line to stderr at most every `every` seconds (never on a quiet, fast run)."""

    def __init__(self, every: float = 2.0, out=None):
        self.every = every
        self.out = out if out is not None else sys.stderr
        self.last = _clock()

    def tick(self, text: str) -> None:
        now = _clock()
        if now - self.last >= self.every:
            self.last = now
            try:
                print(text, file=self.out, flush=True)
            except (OSError, ValueError):
                pass


def _count_file(path: str, counts: dict, deadline: float | None = None) -> bool | None:
    """Add the Skill tool calls of one session file to `counts`. False if the file could not be read,
    None if the time limit hit part way (that file is then not counted as read).
    A single line longer than MAX_LINE characters is skipped, never held in memory."""
    try:
        f = open(path, encoding="utf-8", errors="replace")
    except OSError:
        return False
    with f:
        try:
            while True:
                if deadline is not None and _clock() > deadline:
                    return None
                line = f.readline(MAX_LINE)
                if not line:
                    break
                if len(line) >= MAX_LINE and not line.endswith("\n"):
                    while True:  # skip the rest of an oversized line in bounded steps
                        if deadline is not None and _clock() > deadline:
                            return None
                        rest = f.readline(MAX_LINE)
                        if not rest or rest.endswith("\n"):
                            break
                    continue
                if _MARKS[0] not in line and _MARKS[1] not in line:  # cheap pre-filter: skip json.loads
                    continue
                try:
                    obj = json.loads(line)
                except ValueError:
                    continue
                if not isinstance(obj, dict) or obj.get("type") != "assistant":
                    continue
                msg = obj.get("message")
                content = msg.get("content") if isinstance(msg, dict) else None
                if not isinstance(content, list):
                    continue
                for blk in content:
                    if not isinstance(blk, dict) or blk.get("type") != "tool_use" or blk.get("name") != "Skill":
                        continue
                    inp = blk.get("input")
                    name = inp.get("skill") if isinstance(inp, dict) else None
                    if isinstance(name, str) and name.strip():
                        name = name.strip().lstrip("/")
                        if name:
                            counts[name] = counts.get(name, 0) + 1
        except OSError:
            return False
    return True


def collect(cfg: str, days: int = 30, max_files: int = MAX_FILES, now: float | None = None,
            max_seconds: float = MAX_SECONDS, progress: bool = True) -> dict:
    """{"days": N, "files": n, "sessions": n, "counts": {skill: uses}} for session files changed in the last `days` days.
    `files`/`files_read` is how many files were read (at most `max_files`, newest first); `sessions` counts files read OK.
    The WHOLE call (folder listing included) stops after `max_seconds` of wall time: "partial" is True and
    `files_total` says how many recent files were found. Progress lines go to stderr, at most one every 2 s."""
    now = time.time() if now is None else now
    cutoff = now - days * 86400
    deadline = _clock() + max_seconds
    prog = _Progress() if progress else None
    root = os.path.join(cfg, "projects")
    found = []
    partial = False
    try:
        projects = os.listdir(root)
    except OSError:
        projects = []
    for d in projects:
        if _clock() > deadline:
            partial = True
            break
        pd = os.path.join(root, d)
        try:
            names = os.listdir(pd) if os.path.isdir(pd) else []
        except OSError:
            continue
        for n in names:
            if not n.endswith(".jsonl"):
                continue
            p = os.path.join(pd, n)
            try:
                st = os.stat(p)
            except OSError:
                continue
            if os.path.isfile(p) and st.st_mtime >= cutoff:
                found.append((st.st_mtime, p))
            if _clock() > deadline:
                partial = True
                break
        if prog:
            prog.tick(f"too-many-skills: listing session history, {len(found)} recent files found so far")
        if partial:
            break
    found.sort(reverse=True)
    counts: dict = {}
    files = sessions = 0
    total = len(found)
    todo = found[:max_files]
    for _, p in todo:
        if _clock() > deadline:
            partial = True
            break
        r = _count_file(p, counts, deadline)
        if r is None:
            partial = True
            break
        files += 1
        if r:
            sessions += 1
        if prog:
            prog.tick(f"too-many-skills: reading usage history, {files} of {len(todo)} files")
    return {"days": days, "files": files, "sessions": sessions, "counts": counts,
            "files_read": files, "files_total": total, "partial": partial,
            "capped": total > len(todo)}


def partial_note(u: dict) -> str:
    """One plain line when the count is incomplete (time limit or file cap), else an empty string."""
    if u.get("partial"):
        return (f"PARTIAL usage history: counted from {u['files_read']} of {u['files_total']} recent session files "
                "(time limit reached); the use counts and the never-used list below may be too low")
    if u.get("capped"):
        return (f"PARTIAL usage history: counted from the newest {u['files_read']} of {u['files_total']} recent "
                "session files (file cap); the use counts and the never-used list below may be too low")
    return ""


def uses_of(usage: dict, name: str) -> int:
    """Uses of a skill; a plugin skill may be logged as "plugin:skill" or just "skill"."""
    c = usage.get("counts", {})
    return c.get(name, 0)
