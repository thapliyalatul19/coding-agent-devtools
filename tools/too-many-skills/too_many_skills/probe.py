"""Headless probe calls through the user's own Claude Code CLI.

One probe = one `claude -p` call in a chosen project folder, with stream-json output.
We read three things back: the skills listed in the init event, every Skill tool call
the model made, and the token usage of the call.

Isolation: the call loads only the PROJECT settings source of the given folder
(`--setting-sources project`), no MCP servers (`--strict-mcp-config`), and only the
Skill tool (`--tools Skill`), so a probed skill can never run a command. Session
variables of a parent Claude Code session are removed from the child environment.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
from dataclasses import dataclass, field, asdict

# Variables that tie a child to a parent session or load extra plugin folders.
_DROP_ENV_PREFIXES = ("CLAUDE_CODE_PLUGIN_DIRS", "CLAUDE_CODE_MESSAGING_", "CLAUDE_CODE_SESSION_ID",
                      "CLAUDECODE", "CLAUDE_CODE_CHILD_", "CLAUDE_CODE_ENTRYPOINT")


@dataclass
class ProbeResult:
    prompt: str
    ok: bool
    listed_skills: list = field(default_factory=list)
    skill_calls: list = field(default_factory=list)
    input_tokens: int = 0
    cache_creation_tokens: int = 0
    cache_read_tokens: int = 0
    output_tokens: int = 0
    first_call_input_total: int = 0
    cost_usd: float = 0.0
    wall_s: float = 0.0
    error: str = ""
    hook_events: list = field(default_factory=list)
    tool_results: list = field(default_factory=list)
    result_subtype: str = ""

    @property
    def total_input(self) -> int:
        return self.input_tokens + self.cache_creation_tokens + self.cache_read_tokens

    def to_dict(self) -> dict:
        d = asdict(self)
        d["total_input"] = self.total_input
        return d


def claude_binary() -> str:
    exe = shutil.which("claude")
    if not exe:
        raise FileNotFoundError("claude CLI not found on PATH")
    return exe


def child_env() -> dict:
    env = {k: v for k, v in os.environ.items() if not k.startswith(_DROP_ENV_PREFIXES)}
    return env


def run_text(prompt: str, model: str, timeout_s: int = 300) -> tuple:
    """One plain headless call with no tools, no skills and no hooks (run from an empty temp folder).
    Returns (text, usage_dict)."""
    import tempfile
    empty = tempfile.mkdtemp(prefix="too-many-skills-call-")
    args = [claude_binary(), "-p", "--model", model, "--output-format", "json", "--no-session-persistence",
            "--setting-sources", "project", "--strict-mcp-config", "--tools", "", "--max-turns", "1"]
    try:
        p = subprocess.run(args, input=prompt, capture_output=True, text=True, encoding="utf-8", errors="replace",
                           cwd=empty, env=child_env(), timeout=timeout_s)
    finally:
        shutil.rmtree(empty, ignore_errors=True)
    try:
        j = json.loads(p.stdout)
    except ValueError:
        raise RuntimeError("headless call returned no JSON: " + (p.stderr or p.stdout)[:300])
    if j.get("is_error"):
        raise RuntimeError("headless call failed: " + str(j.get("result"))[:300])
    return str(j.get("result") or ""), {"usage": j.get("usage") or {}, "cost_usd": j.get("total_cost_usd")}


def run_probe(prompt: str, project_dir: str, model: str, max_turns: int = 2,
              timeout_s: int = 240, extra_args: list | None = None,
              include_hook_events: bool = False) -> ProbeResult:
    args = [claude_binary(), "-p", "--model", model, "--output-format", "stream-json", "--verbose",
            "--no-session-persistence", "--setting-sources", "project", "--strict-mcp-config",
            "--tools", "Skill", "--max-turns", str(max_turns)]
    if include_hook_events:
        args.append("--include-hook-events")
    if extra_args:
        args += extra_args
    res = ProbeResult(prompt=prompt, ok=False)
    t0 = time.monotonic()
    try:
        p = subprocess.run(args, input=prompt, capture_output=True, text=True, encoding="utf-8",
                           errors="replace", cwd=project_dir, env=child_env(), timeout=timeout_s)
        out = p.stdout
    except subprocess.TimeoutExpired as e:
        res.error = f"timeout after {timeout_s}s"
        res.wall_s = time.monotonic() - t0
        return res
    res.wall_s = time.monotonic() - t0
    first_usage_seen = False
    for line in out.splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            ev = json.loads(line)
        except ValueError:
            continue
        t = ev.get("type")
        if t == "system" and ev.get("subtype") == "init":
            res.listed_skills = list(ev.get("skills") or [])
        elif t == "system" and str(ev.get("subtype", "")).startswith("hook"):
            res.hook_events.append({k: ev.get(k) for k in ("subtype", "hook_name", "hook_event", "exit_code", "outcome")})
        elif t == "assistant":
            msg = ev.get("message") or {}
            if not first_usage_seen and msg.get("usage"):
                u = msg["usage"]
                res.first_call_input_total = int(u.get("input_tokens", 0)) + int(u.get("cache_creation_input_tokens", 0)) + int(u.get("cache_read_input_tokens", 0))
                first_usage_seen = True
            for c in msg.get("content") or []:
                if c.get("type") == "tool_use" and c.get("name") == "Skill":
                    inp = c.get("input") or {}
                    res.skill_calls.append(str(inp.get("skill") or inp.get("command") or inp.get("name") or ""))
        elif t == "user":
            msg = ev.get("message") or {}
            for c in msg.get("content") or [] if isinstance(msg.get("content"), list) else []:
                if c.get("type") == "tool_result":
                    body = c.get("content")
                    if isinstance(body, list):
                        body = " ".join(str(x.get("text", "")) for x in body if isinstance(x, dict))
                    res.tool_results.append({"is_error": bool(c.get("is_error")), "text": str(body)[:240]})
        elif t == "result":
            res.result_subtype = str(ev.get("subtype", ""))
            u = ev.get("usage") or {}
            res.input_tokens = int(u.get("input_tokens", 0))
            res.cache_creation_tokens = int(u.get("cache_creation_input_tokens", 0))
            res.cache_read_tokens = int(u.get("cache_read_input_tokens", 0))
            res.output_tokens = int(u.get("output_tokens", 0))
            res.cost_usd = float(ev.get("total_cost_usd") or 0.0)
            res.ok = not ev.get("is_error", False)
            if ev.get("is_error"):
                res.error = (str(ev.get("result", "")) or res.result_subtype)[:300]
    if not res.ok and not res.error:
        res.error = (p.stderr or "no result event")[:300]
    return res
