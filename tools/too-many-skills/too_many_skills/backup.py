"""Byte-exact backup and undo for every file the tool changes.

Standard library only. A session records the original bytes of each file BEFORE it is
touched (or the fact that it did not exist) and `undo` puts everything back.
"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import time


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _current_hash(path):
    if os.path.islink(path) or (os.path.exists(path) and not os.path.isfile(path)):
        return "unreadable-or-special"
    try:
        with open(path, "rb") as f:
            return _sha256_bytes(f.read())
    except FileNotFoundError:
        return None
    except OSError:
        return "unreadable-or-special"


def _write_json_atomic(path: str, obj) -> None:
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(obj, f, indent=2, ensure_ascii=False)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def _backups_root(state_dir: str) -> str:
    return os.path.join(state_dir, "backups")


class BackupSession:
    def __init__(self, root: str, session_id: str, label: str):
        self.id = session_id
        self.label = label
        self.root = root
        self.created_ns = time.time_ns()
        self._entries: list = []
        self._seen: set = set()
        self._closed = False

    def _manifest(self) -> dict:
        return {"id": self.id, "label": self.label, "created_ns": self.created_ns,
                "created": time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(self.created_ns / 1e9)),
                "entries": self._entries}

    def _flush(self) -> None:
        _write_json_atomic(os.path.join(self.root, "manifest.json"), self._manifest())

    def save(self, path: str) -> None:
        """Record the current state of `path`. Call BEFORE modifying or creating it."""
        path = os.path.abspath(path)
        key = os.path.normcase(path)
        if key in self._seen:
            return
        self._seen.add(key)
        entry = {"path": path, "existed": False, "sha256_before": None, "size": None,
                 "copy": None, "new_dirs": []}
        if os.path.isfile(path):
            with open(path, "rb") as f:
                data = f.read()
            copy_name = "f%04d.bin" % len(self._entries)
            with open(os.path.join(self.root, copy_name), "wb") as f:
                f.write(data)
            entry.update(existed=True, sha256_before=_sha256_bytes(data), size=len(data), copy=copy_name)
        else:
            # remember which parent dirs do not exist yet, shallowest first
            missing = []
            d = os.path.dirname(path)
            while d and not os.path.exists(d):
                missing.append(d)
                parent = os.path.dirname(d)
                if parent == d:
                    break
                d = parent
            entry["new_dirs"] = list(reversed(missing))
        self._entries.append(entry)
        self._flush()  # manifest is always current, even if the process dies mid-run

    def close(self) -> None:
        for entry in self._entries:
            entry["sha256_after"] = _current_hash(entry["path"])
        self._closed = True
        self._flush()


def _new_id(broot: str, label: str) -> str:
    safe = "".join(c if c.isalnum() or c in "-_" else "-" for c in label) or "session"
    base = time.strftime("%Y%m%dT%H%M%S") + "-" + safe
    sid, n = base, 1
    while os.path.exists(os.path.join(broot, sid)) or os.path.exists(os.path.join(broot, "_undone", sid)):
        n += 1
        sid = "%s-%d" % (base, n)
    return sid


def begin(state_dir: str, label: str) -> BackupSession:
    broot = _backups_root(state_dir)
    os.makedirs(broot, exist_ok=True)
    sid = _new_id(broot, label)
    root = os.path.join(broot, sid)
    os.makedirs(root)
    s = BackupSession(root, sid, label)
    s._flush()
    return s


def _read_manifest(folder: str):
    try:
        with open(os.path.join(folder, "manifest.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def list_sessions(state_dir: str) -> list:
    broot = _backups_root(state_dir)
    out = []
    if not os.path.isdir(broot):
        return out
    for d in os.listdir(broot):
        if d.startswith("_"):
            continue
        m = _read_manifest(os.path.join(broot, d))
        if m:
            out.append({"id": m["id"], "label": m.get("label", ""), "created": m.get("created", ""),
                        "created_ns": m.get("created_ns", 0), "files": len(m.get("entries", []))})
    out.sort(key=lambda x: (x["created_ns"], x["id"]), reverse=True)
    return out


def _undo_one(broot: str, sid: str, result: dict, keep: set) -> None:
    folder = os.path.join(broot, sid)
    m = _read_manifest(folder)
    if not m:
        return
    for e in reversed(m.get("entries", [])):
        p = e["path"]
        if p in keep:
            continue
        if e["existed"]:
            with open(os.path.join(folder, e["copy"]), "rb") as f:
                data = f.read()
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "wb") as f:
                f.write(data)
            result["restored"] += 1
            try:
                with open(p, "rb") as f:
                    ok = _sha256_bytes(f.read()) == e["sha256_before"]
            except OSError:
                ok = False
            if not ok:
                result["mismatches"].append(p)
        else:
            if os.path.isfile(p):
                os.remove(p)
                result["deleted"] += 1
            if os.path.exists(p):
                result["mismatches"].append(p)
            for d in reversed(e.get("new_dirs", [])):  # deepest first
                try:
                    os.rmdir(d)
                except OSError:
                    pass  # not empty or already gone: leave it
    undone = os.path.join(broot, "_undone")
    os.makedirs(undone, exist_ok=True)
    dest, n = os.path.join(undone, sid), 1
    while os.path.exists(dest):
        n += 1
        dest = os.path.join(undone, "%s-%d" % (sid, n))
    shutil.move(folder, dest)


def undo(state_dir: str, session_id: str | list | None = None, on_conflict=None) -> dict:
    broot = _backups_root(state_dir)
    result = {"restored": 0, "deleted": 0, "verified": True, "mismatches": []}
    sessions = list_sessions(state_dir)
    if session_id is not None:
        ids = session_id if isinstance(session_id, list) else [session_id]
        sessions = [s for s in sessions if s["id"] in ids]
    # Preflight the whole undo chain before touching any file. Older repair outputs
    # are compared with the virtual state restored by newer sessions.
    virtual, conflicts = {}, set()
    for s in sessions:
        m = _read_manifest(os.path.join(broot, s["id"]))
        for e in reversed(m.get("entries", [])):
            p = e["path"]
            current = virtual.get(p, _current_hash(p))
            if "sha256_after" not in e or current != e["sha256_after"]:
                conflicts.add(p)
            virtual[p] = e["sha256_before"]
    if conflicts and (on_conflict is None or on_conflict(sorted(conflicts)) != "keep"):
        result["verified"] = False
        result["mismatches"] = sorted(conflicts)
        return result
    for s in sessions:
        _undo_one(broot, s["id"], result, conflicts)
    result["verified"] = not result["mismatches"]
    return result
