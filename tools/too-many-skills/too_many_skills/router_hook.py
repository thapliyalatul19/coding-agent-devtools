"""UserPromptSubmit hook: name the one or two skills that match the prompt, or say nothing.

Copied by `too-many-skills route` into <state>/router/ next to textproc.py, score.py, embed.py, index.json and
index.cache. Local only: no network, no model call. Started through a bootstrap that turns every failure into
exit 0, so an error here never blocks a prompt; the session then behaves as if the tool were not installed.

Speed: this runs before every prompt, so the hot path imports no `json`, `re` or `runpy` and reads one
marshal file (index.cache). If that file is missing or was written by another Python version, the hook reads
index.json instead and rewrites the cache for the next prompt.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

LEAD = "Too Many Skills (a local keyword match on your skill list, not a model): "
HINT_ONE = (LEAD + 'this request may match the "{a}" skill{da}. If that fits the request, call the Skill tool with '
            'skill="{a}" before answering. If it does not fit, ignore this note and answer normally.')
HINT_TWO = (LEAD + 'this request may match the "{a}" skill{da}, or else the "{b}" skill{db}. If one of them fits the '
            'request, call the Skill tool with it before answering. If neither fits, ignore this note and answer '
            'normally.')


def hinted(picks: list, idx: dict) -> list:
    """When some skills are listed by name only, name only those: a fully listed skill's description is already in
    front of the model, so a hint adds a push and no information (on dev it caused the one wrong call)."""
    only = idx.get("hint_only")
    if only is None:
        return picks
    only = set(only)
    if not picks or picks[0] not in only:
        return []  # the best match is fully listed: say nothing (naming the runner-up instead was wrong 3 of 3 on dev)
    return [p for p in picks if p in only]


def _about(desc: dict, name: str) -> str:
    d = (desc or {}).get(name)
    return ' (its description: "' + d.replace('"', "'") + '")' if d else ""


def hint_text(picks, desc=None) -> str:
    """desc: {skill name: short description} for skills listed by name only, so the model can judge the fit
    the way it could when the full description was listed."""
    if not picks:
        return ""
    if len(picks) == 1:
        return HINT_ONE.format(a=picks[0], da=_about(desc, picks[0]))
    return HINT_TWO.format(a=picks[0], b=picks[1], da=_about(desc, picks[0]), db=_about(desc, picks[1]))


def load_index(rdir: str):
    """(index, embedding model or None). Cache first; index.json as the fallback."""
    import score
    cpath = os.path.join(rdir, score.CACHE_NAME)
    idx = score.read_cache(cpath)
    from_cache = idx is not None
    if idx is None:
        idx = score.load(os.path.join(rdir, "index.json"))
    model = None
    emb = idx.get("emb") or {}
    if "_flat" in emb and emb.get("model_dir"):
        try:
            import embed
            if embed.available(emb["model_dir"]):
                model = embed.StaticModel(emb["model_dir"], vocab=idx.get("_vocab"), meta=idx.get("_meta"))
        except Exception:
            model = None
    if not from_cache:
        try:
            score.write_cache(idx, cpath, vocab=model.vocab if model else None, meta=model.meta if model else None)
        except Exception:
            pass
    return idx, model


def decide(prompt: str, index_path: str = "") -> list:
    import score
    idx, model = load_index(os.path.dirname(os.path.abspath(index_path)) if index_path else HERE)
    return score.pick(idx, prompt, model)


def _read_input(raw: str) -> dict:
    """Parse the hook's JSON input with the C scanner in `_json` (no `re` import); `json` as the fallback."""
    try:
        import _json

        class _Ctx:
            strict = True
            object_hook = None
            object_pairs_hook = None
            parse_float = float
            parse_int = int
            parse_constant = float
            memo = {}
        obj, _ = _json.make_scanner(_Ctx())(raw, len(raw) - len(raw.lstrip()))
        return obj if isinstance(obj, dict) else {}
    except Exception:
        import json
        return json.loads(raw)


def _quote(text: str) -> str:
    try:
        import _json
        return _json.encode_basestring_ascii(text)
    except Exception:
        import json
        return json.dumps(text)


def main() -> None:
    import time
    t0 = time.perf_counter()
    raw = sys.stdin.read()
    data = _read_input(raw) if raw.strip() else {}
    prompt = str(data.get("prompt") or "")
    if not prompt.strip() or prompt.lstrip().startswith("/"):
        return  # empty, or the user already named a command or skill
    import score
    idx, model = load_index(HERE)
    picks = hinted(score.pick(idx, prompt, model), idx)
    text = hint_text(picks, idx.get("hint_desc"))
    if text:
        sys.stdout.write('{"hookSpecificOutput": {"hookEventName": "UserPromptSubmit", "additionalContext": '
                         + _quote(text) + '}}')
    if os.environ.get("TOO_MANY_SKILLS_TIMING") or os.path.isfile(os.path.join(HERE, "timing.on")):
        with open(os.path.join(HERE, "timing.jsonl"), "a", encoding="utf-8") as f:
            f.write('{"ms": %.2f, "picks": %s}\n' % ((time.perf_counter() - t0) * 1000,
                                                      "[" + ", ".join(_quote(p) for p in picks) + "]"))


if __name__ == "__main__":
    main()
