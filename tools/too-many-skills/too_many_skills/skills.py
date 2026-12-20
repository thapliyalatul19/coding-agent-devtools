"""Find skills and read their frontmatter the way Claude Code lists them.

Standard library only. The frontmatter reader handles the YAML subset that skill files
use (plain, quoted and block scalars, simple lists and nested maps). It also reports
the YAML mistakes that make Claude Code drop every field of a skill, such as an
unquoted value that contains ": ".
"""
from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass, field

LISTING_CAP_CHARS = 1536  # combined description + when_to_use cap in the skill listing (docs, skills page)

_FM_RE = re.compile(r"\A---[ \t]*\r?\n(.*?)\r?\n---[ \t]*(?:\r?\n|\Z)", re.S)
_KEY_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_-]*)[ \t]*:(?:[ \t]+(.*))?$")


@dataclass
class Skill:
    name: str
    source: str            # user | project | plugin
    path: str              # absolute path of SKILL.md
    description: str = ""
    when_to_use: str = ""
    fields: dict = field(default_factory=dict)
    body: str = ""
    has_frontmatter: bool = False
    yaml_problems: list = field(default_factory=list)
    plugin: str = ""

    @property
    def listed_text(self) -> str:
        """What the listing shows for this skill, before any budget cut."""
        t = self.description
        if self.when_to_use:
            t = (t + " " + self.when_to_use).strip()
        return t[:LISTING_CAP_CHARS]

    @property
    def full_listing_text(self) -> str:
        t = self.description
        if self.when_to_use:
            t = (t + " " + self.when_to_use).strip()
        return t

    @property
    def model_invocable(self) -> bool:
        return not _truthy(self.fields.get("disable-model-invocation", False))

    @property
    def skill_dir(self) -> str:
        return os.path.dirname(self.path)


def _truthy(v) -> bool:
    return str(v).strip().lower() in ("true", "yes", "on", "1")


def _unquote(v: str, problems: list, key: str) -> str:
    v = v.strip()
    if not v:
        return ""
    if v[0] == '"':
        if len(v) < 2 or not v.endswith('"'):
            problems.append(f"{key}: double-quoted value is not closed on its line")
            return v.strip('"')
        try:
            return json.loads(v)
        except ValueError:
            return v[1:-1]
    if v[0] == "'":
        if len(v) < 2 or not v.endswith("'"):
            problems.append(f"{key}: single-quoted value is not closed on its line")
            return v.strip("'")
        return v[1:-1].replace("''", "'")
    return v


def plain_scalar_problems(v: str, key: str) -> list:
    """YAML rules that break an unquoted (plain) value."""
    out = []
    s = v.strip()
    if not s:
        return out
    if s[0] in "&*!%@`[{,?" or (s[0] in "-" and s[1:2] == " "):
        out.append(f"{key}: unquoted value starts with '{s[0]}', which YAML reads as syntax")
    if ": " in s or s.endswith(":"):
        out.append(f"{key}: unquoted value contains ': ', which YAML reads as a new key")
    if " #" in s:
        out.append(f"{key}: unquoted value contains ' #', which YAML reads as a comment (text after it is lost)")
    return out


def parse_frontmatter(text: str):
    """Return (fields, body, has_frontmatter, problems)."""
    m = _FM_RE.match(text)
    if not m:
        return {}, text, False, []
    raw = m.group(1).replace("\r\n", "\n")
    body = text[m.end():]
    fields: dict = {}
    problems: list = []
    lines = raw.split("\n")
    i = 0
    while i < len(lines):
        line = lines[i]
        if not line.strip() or line.lstrip().startswith("#"):
            i += 1
            continue
        if line[0] in " \t":
            problems.append(f"line {i + 1}: indented line outside a value")
            i += 1
            continue
        km = _KEY_RE.match(line)
        if not km:
            problems.append(f"line {i + 1}: not a 'key: value' line")
            i += 1
            continue
        key, val = km.group(1), (km.group(2) or "")
        i += 1
        # gather continuation lines (indented or blank)
        cont = []
        while i < len(lines) and (lines[i].startswith((" ", "\t")) or (not lines[i].strip() and i + 1 < len(lines) and lines[i + 1].startswith((" ", "\t")))):
            cont.append(lines[i])
            i += 1
        vs = val.strip()
        if vs in ("|", "|-", "|+", ">", ">-", ">+"):
            parts = [c.strip() for c in cont]
            if vs.startswith("|"):
                fields[key] = "\n".join(parts).strip()
            else:
                fields[key] = re.sub(r"\s+", " ", " ".join(parts)).strip()
        elif not vs and cont:
            if all(c.strip().startswith("- ") or not c.strip() for c in cont):
                fields[key] = [_unquote(c.strip()[2:], problems, key) for c in cont if c.strip()]
            else:
                fields[key] = {"_raw": "\n".join(cont)}
        else:
            if vs[:1] in ("'", '"'):
                joined = " ".join([vs] + [c.strip() for c in cont]) if cont else vs
                fields[key] = _unquote(joined, problems, key)
            else:
                problems.extend(plain_scalar_problems(vs, key))
                if " #" in vs:
                    vs = vs.split(" #", 1)[0]
                joined = " ".join([vs] + [c.strip() for c in cont]).strip()
                fields[key] = joined
    return fields, body, True, problems


def first_body_line(body: str) -> str:
    for ln in body.splitlines():
        if ln.strip():
            return ln.strip()
    return ""


def load_skill(path: str, source: str, plugin: str = "") -> Skill:
    with open(path, "rb") as f:
        raw = f.read()
    text = raw.decode("utf-8", errors="replace")
    if text.startswith("﻿"):
        text = text[1:]
    fields, body, has_fm, problems = parse_frontmatter(text)
    dirname = os.path.basename(os.path.dirname(path))
    s = Skill(name=dirname, source=source, path=os.path.abspath(path), body=body,
              has_frontmatter=has_fm, yaml_problems=problems, plugin=plugin)
    if problems:
        # Claude Code loads a skill whose YAML does not parse "with no fields set":
        # the description falls back to the first non-empty body line.
        s.fields = {}
        s.description = first_body_line(body)
        s.fields_if_fixed = fields  # type: ignore[attr-defined]
    else:
        s.fields = fields
        s.description = str(fields.get("description") or "") or first_body_line(body)
        s.when_to_use = str(fields.get("when_to_use") or "")
    if plugin:
        s.name = f"{plugin}:{s.fields.get('name') or dirname}" if s.fields.get("name") else f"{plugin}:{dirname}"
    return s


def config_dir() -> str:
    return os.environ.get("CLAUDE_CONFIG_DIR") or os.path.join(os.path.expanduser("~"), ".claude")


def _skill_dirs(root: str):
    if not os.path.isdir(root):
        return
    for d in sorted(os.listdir(root)):
        p = os.path.join(root, d, "SKILL.md")
        if os.path.isfile(p):
            yield p


def enabled_plugins(cfg: str) -> list:
    """(plugin_name, install_path) for plugins installed AND enabled in user settings."""
    out = []
    try:
        inst = json.load(open(os.path.join(cfg, "plugins", "installed_plugins.json"), encoding="utf-8"))
    except (OSError, ValueError):
        return out
    try:
        enabled = json.load(open(os.path.join(cfg, "settings.json"), encoding="utf-8")).get("enabledPlugins") or {}
    except (OSError, ValueError):
        enabled = {}
    for key, entries in (inst.get("plugins") or {}).items():
        if not enabled.get(key):
            continue
        if isinstance(entries, dict):
            entries = [entries]
        for e in entries or []:
            ip = e.get("installPath")
            if ip and os.path.isdir(ip):
                out.append((key.split("@", 1)[0], ip))
                break
    return out


def discover(cfg: str | None = None, project_dir: str | None = None, include_plugins: bool = True,
             include_user: bool = True) -> list:
    """All skills Claude Code would list, user first, then project, then plugins."""
    cfg = cfg or config_dir()
    skills = []
    if include_user:
        for p in _skill_dirs(os.path.join(cfg, "skills")):
            skills.append(load_skill(p, "user"))
    if project_dir:
        for p in _skill_dirs(os.path.join(project_dir, ".claude", "skills")):
            skills.append(load_skill(p, "project"))
    if include_plugins:
        for pname, ip in enabled_plugins(cfg):
            for p in _skill_dirs(os.path.join(ip, "skills")):
                skills.append(load_skill(p, "plugin", plugin=pname))
    return skills


def load_dir(root: str, source: str = "user") -> list:
    """Every <root>/<name>/SKILL.md, used for benchmarks and fixtures."""
    return [load_skill(p, source) for p in _skill_dirs(root)]
