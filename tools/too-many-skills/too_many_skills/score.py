"""Scoring over a prebuilt index. Imported by the hook on every prompt, so it keeps to math, array, marshal
and the sibling modules; `json` is imported only on the slow path. Two arms:
- keyword arm (BM25 over name, description, body terms and expansion words): always on;
- meaning arm (static embeddings): used when the index has vectors and the model files are present.
"""
import math
import os
import sys
from array import array

try:
    from . import textproc  # package import
except ImportError:  # copied next to the hook
    import textproc  # type: ignore


CACHE_NAME = "index.cache"


def cache_tag() -> str:
    """marshal's format belongs to one Python version, so the cache says which one wrote it."""
    return "too-many-skills-cache-1/" + str(sys.implementation.cache_tag)


def write_cache(idx: dict, path: str, vocab=None, meta=None) -> None:
    """One file with everything the hook needs: the index, its vectors and (when the meaning arm is on) the
    embedding vocabulary and table header. Read with marshal, which is built in and needs no parsing code."""
    import marshal
    payload = {k: v for k, v in idx.items() if k != "emb"}
    if idx.get("emb"):
        emb = {k: v for k, v in idx["emb"].items() if k != "_flat"}
        if "_flat" in idx["emb"]:
            emb["_flat_bytes"] = idx["emb"]["_flat"].tobytes()
        payload["emb"] = emb
    if vocab is not None and not isinstance(vocab, tuple):
        try:
            from . import embed
        except ImportError:
            import embed  # type: ignore
        vocab = (vocab if isinstance(vocab, embed.PackedVocab) else embed.PackedVocab.pack(vocab)).to_tuple()
    payload["_vocab"] = vocab
    payload["_meta"] = tuple(meta) if meta else None
    tmp = path + ".tmp"
    with open(tmp, "wb") as f:
        marshal.dump(cache_tag(), f)
        marshal.dump(payload, f)
    os.replace(tmp, path)


def read_cache(path: str):
    """The index dict, or None when the file is missing, damaged or written by another Python version."""
    import marshal
    try:
        with open(path, "rb") as f:
            if marshal.load(f) != cache_tag():
                return None
            idx = marshal.load(f)
    except (OSError, EOFError, ValueError, TypeError):
        return None
    if idx.get("_vocab") is not None:
        try:
            from . import embed
        except ImportError:
            import embed  # type: ignore
        idx["_vocab"] = embed.PackedVocab.from_tuple(idx["_vocab"])
    emb = idx.get("emb")
    if emb and "_flat_bytes" in emb:
        a = array("f")
        a.frombytes(emb.pop("_flat_bytes"))
        emb["_flat"] = a
    return idx


def load(path: str) -> dict:
    import json
    with open(path, encoding="utf-8") as f:
        idx = json.load(f)
    vec = idx.get("emb") or {}
    vpath = os.path.join(os.path.dirname(os.path.abspath(path)), vec.get("vectors_file", "")) if vec else ""
    if vec and os.path.isfile(vpath):
        a = array("f")
        with open(vpath, "rb") as f:
            a.frombytes(f.read())
        vec["_flat"] = a
    return idx


def bm25(index: dict, prompt: str, max_chars: int = 3000) -> list:
    """[(skill_name, score, coverage, matched_words)] best first."""
    q = textproc.terms(prompt[:max_chars])
    if not q:
        return []
    post, idf, lens = index["postings"], index["idf"], index["lens"]
    k1, b, avg = index["k1"], index["b"], index["avgdl"]
    qset = {}
    for t in q:
        if t in idf:
            qset[t] = qset.get(t, 0) + 1
    if not qset:
        return []
    q_mass = sum(idf[t] for t in qset)
    acc, matched, nmatch = {}, {}, {}
    for t, qtf in qset.items():
        w = idf[t]
        for doc, tf in post[t]:
            dl = lens[doc]
            s = w * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avg))
            acc[doc] = acc.get(doc, 0.0) + s * (1 + 0.2 * (qtf - 1))
            matched[doc] = matched.get(doc, 0.0) + w
            if "_" not in t:
                nmatch[doc] = nmatch.get(doc, 0) + 1
    names = index["names"]
    out = [(names[d], s, matched[d] / q_mass, nmatch.get(d, 0)) for d, s in acc.items()]
    out.sort(key=lambda x: -x[1])
    return out


# kept for callers of the first version
score = bm25


def _emb_scores(index: dict, model, prompt: str, kw_top=(), shortlist: int = 12) -> list:
    """Per skill: best cosine over the skill's own vector and (for a shortlist) its example-request vectors."""
    emb = index["emb"]
    flat, dim, owners = emb["_flat"], emb["dim"], emb["owners"]
    dot = getattr(math, "sumprod", None)  # Python 3.12+: C speed
    if dot is None:
        import operator
        dot = lambda a, b: sum(map(operator.mul, a, b))  # noqa: E731
    q = model.encode(prompt[:3000])
    n = len(index["names"])
    main = emb.get("main") or []
    if not main:  # older index: score every row
        best = [-1.0] * n
        for row, owner in enumerate(owners):
            c = dot(q, flat[row * dim:(row + 1) * dim])
            if c > best[owner]:
                best[owner] = c
        return best
    best = [dot(q, flat[r * dim:(r + 1) * dim]) for r in main]
    cand = set(sorted(range(n), key=lambda i: -best[i])[:shortlist]) | set(kw_top)
    for i in cand:
        start = main[i] + 1
        end = main[i + 1] if i + 1 < n else emb.get("pos_end", len(owners))
        for r in range(start, end):
            c = dot(q, flat[r * dim:(r + 1) * dim])
            if c > best[i]:
                best[i] = c
    return best


def ranked(index: dict, prompt: str, model=None) -> list:
    """[(skill_name, fused, bm25, cosine, matched_words)] best first."""
    kw = bm25(index, prompt)
    if model is None or not index.get("emb") or "_flat" not in index["emb"]:
        return [(n, s, s, 0.0, m) for n, s, _, m in kw]
    beta = index["emb"].get("beta", 0.2)
    cap = index["emb"].get("bm25_cap", 15.0)
    pos = {n: i for i, n in enumerate(index["names"])}
    cos = _emb_scores(index, model, prompt, kw_top=[pos[x[0]] for x in kw[:5]])
    kwd = {n: (s, m) for n, s, _, m in kw}
    out = []
    for i, n in enumerate(index["names"]):
        s, m = kwd.get(n, (0.0, 0))
        out.append((n, cos[i] + beta * min(s, cap) / cap, s, cos[i], m))
    out.sort(key=lambda x: -x[1])
    return out


_Q_START = ("what is", "what's", "whats", "what are", "what was", "what were", "what does", "what do",
            "who ", "when did", "when was", "is it true", "is there a", "in general", "explain what", "explain how",
            "explain why", "explain the difference", "what is the difference", "what's the difference",
            "how does", "how do ", "how is", "why do ", "why does", "why is ", "define ", "tell me about",
            "is ", "are ", "was ", "does ", "do ")
_TASK_CUES = (" my ", " our ", " this ", " these ", " here ", "i need", "i want", "can you", "could you", "please",
              "help me", " me ", "let's", "lets ", "for me", " we ", " i'm ", " im ", " i've ", " i have",
              "attached", "below", "above", "```", " fix ", " make ", " create ", " set up ", " write ", " draft ")


def is_general_question(prompt: str) -> bool:
    """A short knowledge question with no sign of a task on the user's own material.
    Skills are procedures for doing work; a general question rarely needs one."""
    p = " " + " ".join(prompt.lower().split()) + " "
    if len(p.split()) > 30:
        return False
    if not p.strip().startswith(_Q_START):
        return False
    return not any(c in p for c in _TASK_CUES)


def passes(top, fl: dict, fused: bool, question: bool = False) -> bool:
    if question and top[1] < fl.get("question", 9.0 if fused else 1e9):
        return False
    if fused:
        return top[1] >= fl.get("fused", 0.0)
    _, s, _, _, nm = top
    if s >= fl.get("high", 1e9):
        return True
    return s >= fl.get("score", 0.0) and nm >= fl.get("min_words", 1)


def choose(rk: list, fl: dict, fused: bool, question: bool = False) -> list:
    if not rk or not passes(rk[0], fl, fused, question):
        return []
    picks = [rk[0][0]]
    if len(rk) > 1:
        if fused:
            # the runner-up is named when it clears its own floor, or when it is all but tied with the first
            # (a close second is as likely to be right as the first; dropping it lost right answers on dev)
            tie = fl.get("tie")
            if rk[1][1] >= fl.get("fused_second", fl.get("fused", 0.0)) or (tie and rk[0][1] - rk[1][1] <= tie):
                picks.append(rk[1][0])
        elif rk[1][1] >= fl.get("second_ratio", 0.85) * rk[0][1]:
            picks.append(rk[1][0])
    return picks


# EXPERIMENTAL, OFF. A pick is dropped when the prompt is at least this close (cosine) to one of the skill's
# should-not-match examples as to the skill's best own text. None = off. Measured 12-18 on the tuning halves only:
# margin 0.1 cut look-alike hints 15 -> 14 of 44 with no lost right picks; 0.05 cut them to 13 of 44 but lost 2 of
# 257 right picks. Too small for the extra vocabulary call it needs, so it ships off (expand(negatives=False)).
DEFAULT_NEG_MARGIN = None


def neg_cos(index: dict, model, prompt: str, name: str, q=None) -> float:
    """Best cosine between the prompt and the skill's should-not-match examples (-1.0 when it has none)."""
    emb = index.get("emb") or {}
    neg = emb.get("neg")
    if not neg or "_flat" not in emb:
        return -1.0
    i = index["names"].index(name)
    start, end = neg[i]
    if end <= start:
        return -1.0
    flat, dim = emb["_flat"], emb["dim"]
    if q is None:
        q = model.encode(prompt[:3000])
    best = -1.0
    for r in range(start, end):
        c = sum(a * b for a, b in zip(q, flat[r * dim:(r + 1) * dim]))
        if c > best:
            best = c
    return best


def quiet(index: dict, model, prompt: str, rk: list, picks: list, margin) -> list:
    """Drop picks whose prompt looks more like one of the skill's should-not-match examples than like the skill."""
    if margin is None or not picks or model is None:
        return picks
    cos = {r[0]: r[3] for r in rk}
    q = model.encode(prompt[:3000])
    return [p for p in picks if neg_cos(index, model, prompt, p, q) - cos.get(p, 0.0) < margin]


def pick(index: dict, prompt: str, model=None) -> list:
    """0, 1 or 2 skill names for this prompt, after the confidence floor."""
    fused = model is not None and bool(index.get("emb")) and "_flat" in index["emb"]
    fl = (index.get("floor_fused") if fused else index.get("floor")) or {}
    rk = ranked(index, prompt, model)
    picks = choose(rk, fl, fused, is_general_question(prompt))
    if fused:
        picks = quiet(index, model, prompt, rk, picks, fl.get("neg_margin", DEFAULT_NEG_MARGIN))
    return picks
