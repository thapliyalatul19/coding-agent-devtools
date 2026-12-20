"""Install and remove the router hook and the "name-only" list entries in a Claude Code settings file.

Every file this touches is saved first in a backup session, so `undo` restores it byte for byte.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys

from . import backup

HOOK_FILES = ("router_hook.py", "score.py", "textproc.py", "embed.py")
MARK = "too-many-skills-hook"
# Imports the hook file named by argv[1] from its folder and runs it; any failure, a missing file included,
# ends with exit 0. (No runpy: it pulls in the import machinery and costs time on every prompt.)
BOOT = ("import sys\n"
        "try:\n"
        " sys.path.insert(0,sys.argv[1].replace('\\\\','/').rpartition('/')[0])\n"
        " import router_hook\n"
        " router_hook.main()\n"
        "except BaseException:\n"
        " pass\n"
        "sys.exit(0)")
MIN_CLI = (2, 1, 295)  # exec-form hooks ("args") and skillOverrides proven on this version


def state_dir(cfg: str) -> str:
    return os.environ.get("TOO_MANY_SKILLS_HOME") or os.path.join(cfg, "too-many-skills")


def cli_version():
    exe = shutil.which("claude")
    if not exe:
        return None
    try:
        out = subprocess.run([exe, "--version"], capture_output=True, text=True, timeout=60).stdout
    except (OSError, subprocess.SubprocessError):
        return None
    m = re.search(r"(\d+)\.(\d+)\.(\d+)", out or "")
    return tuple(int(x) for x in m.groups()) if m else None


def _read_json(path: str) -> dict:
    if not os.path.isfile(path):
        return {}
    with open(path, encoding="utf-8-sig") as f:
        text = f.read()
    return json.loads(text) if text.strip() else {}


def _write_json(path: str, data: dict) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    tmp = path + ".too-many-skills.tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, path)


def hook_entry(python_exe: str, hook_path: str, timeout_s: int = 5) -> dict:
    return {"type": "command", "command": python_exe, "args": ["-I", "-S", "-c", BOOT, hook_path, MARK],
            "timeout": timeout_s}


def is_our_hook(h: dict) -> bool:
    return isinstance(h, dict) and MARK in (h.get("args") or [])


def copy_hook_files(dest: str, session) -> None:
    src = os.path.dirname(os.path.abspath(__file__))
    os.makedirs(dest, exist_ok=True)
    for name in HOOK_FILES:
        target = os.path.join(dest, name)
        session.save(target)
        shutil.copyfile(os.path.join(src, name), target)


def is_plugin_name(name: str) -> bool:
    """Plugin skills are named "plugin:skill". Claude Code ignores skillOverrides for them."""
    return ":" in name


def install(settings_path: str, sdir: str, name_only: list, python_exe: str | None = None,
            session=None, plugin_names=()) -> dict:
    """Add the hook entry and the name-only entries. Returns what changed. Caller has written index.json."""
    python_exe = python_exe or sys.executable
    own = session is None
    session = session or backup.begin(sdir, "route")
    try:
        rdir = os.path.join(sdir, "router")
        copy_hook_files(rdir, session)
        session.save(settings_path)
        data = _read_json(settings_path)
        hooks = data.setdefault("hooks", {})
        ups = hooks.setdefault("UserPromptSubmit", [])
        already = any(is_our_hook(h) for grp in ups for h in (grp.get("hooks") or []))
        if not already:
            hook = os.path.normpath(os.path.abspath(os.path.join(rdir, "router_hook.py")))
            ups.append({"hooks": [hook_entry(python_exe, hook)]})
        overrides = data.setdefault("skillOverrides", {})
        added = []
        skip = set(plugin_names)
        for name in name_only:
            if name in skip or is_plugin_name(name):  # Claude Code ignores an override on a plugin skill
                continue
            if name not in overrides:  # never change a state the user chose
                overrides[name] = "name-only"
                added.append(name)
        if not overrides:
            data.pop("skillOverrides")
        _write_json(settings_path, data)
        manifest = {"settings": settings_path, "name_only_added": added, "hook_added": not already}
        mpath = os.path.join(sdir, "installed.json")
        session.save(mpath)
        _write_json(mpath, manifest)
    finally:
        if own:
            session.close()
    return manifest


def remove_entries(settings_path: str, sdir: str, session) -> dict:
    """Take out only what we added (used when backups are gone). Prefer backup.undo for an exact restore."""
    mpath = os.path.join(sdir, "installed.json")
    manifest = _read_json(mpath)
    session.save(settings_path)
    data = _read_json(settings_path)
    removed_hooks = 0
    ups = (data.get("hooks") or {}).get("UserPromptSubmit") or []
    for grp in list(ups):
        hs = grp.get("hooks") or []
        keep = [h for h in hs if not is_our_hook(h)]
        removed_hooks += len(hs) - len(keep)
        if not keep:
            ups.remove(grp)
        else:
            grp["hooks"] = keep
    if "hooks" in data and not ups and "UserPromptSubmit" in data["hooks"]:
        del data["hooks"]["UserPromptSubmit"]
        if not data["hooks"]:
            del data["hooks"]
    ov = data.get("skillOverrides") or {}
    removed_names = [n for n in manifest.get("name_only_added", []) if ov.get(n) == "name-only"]
    for n in removed_names:
        del ov[n]
    if "skillOverrides" in data and not ov:
        del data["skillOverrides"]
    _write_json(settings_path, data)
    return {"hooks_removed": removed_hooks, "name_only_removed": removed_names}
