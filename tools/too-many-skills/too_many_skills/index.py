"""Build the router index from skills, evaluate it on a prompt set, and tune its confidence floor."""
from __future__ import annotations

import hashlib
import itertools
import json
import math
import os
import re
from array import array
from collections import Counter

from . import textproc
from . import score as S

INDEX_VERSION = 2
W_NAME, W_DESC, W_BODY = 3, 2, 1
BODY_TERMS = 25


def _body_text(body: str) -> str:
    body = re.sub(r"```.*?```", " ", body, flags=re.S)
    body = re.sub(r"https?://\S+", " ", body)
    return body[:20000]


def _dedupe(skills: list) -> list:
    seen, out = set(), []
    for s in skills:
        if s.name in seen or not getattr(s, "model_invocable", True):
            continue
        seen.add(s.name)
        out.append(s)
    return out


def build(skills: list, expansions: dict | None = None, model=None, body_terms: int = BODY_TERMS,
          k1: float = 1.2, b: float = 0.5) -> dict:
    """skills: Skill objects. Only skills the model may invoke are indexed (first of a duplicated name wins).
    expansions: {name: {"words": str, "examples": [str]}} or {name: str}. model: embed.StaticModel or None."""
    expansions = expansions or {}
    docs = _dedupe(skills)
    body_counts = [Counter(textproc.terms(_body_text(s.body or ""), bigrams=False)) for s in docs]
    df_body = Counter()
    for c in body_counts:
        df_body.update(set(c))
    n = max(len(docs), 1)
    doc_terms = []
    for s, bc in zip(docs, body_counts):
        tf = Counter()
        for t in textproc.name_terms(s.name):
            tf[t] += W_NAME
        for t in textproc.terms(s.full_listing_text):
            tf[t] += W_DESC
        ranked = sorted(bc.items(), key=lambda kv: -(min(kv[1], 6) * math.log((n + 1) / (df_body[kv[0]] + 0.5))))
        for t, _ in ranked[:body_terms]:
            tf[t] += W_BODY
        ex = expansions.get(s.name)
        if isinstance(ex, str):
            ex = {"words": ex, "examples": []}
        if ex:
            for t in textproc.terms(ex.get("words", "")):
                tf[t] += W_BODY
            for t in textproc.terms(" ".join(ex.get("examples", [])), bigrams=False):
                tf[t] += W_BODY
        doc_terms.append(tf)
    df = Counter()
    for tf in doc_terms:
        df.update(set(tf))
    idf = {t: math.log(1 + (n - d + 0.5) / (d + 0.5)) for t, d in df.items()}
    postings: dict = {}
    for i, tf in enumerate(doc_terms):
        for t, c in tf.items():
            postings.setdefault(t, []).append([i, c])
    lens = [sum(tf.values()) for tf in doc_terms]
    idx = {
        "version": INDEX_VERSION,
        "names": [s.name for s in docs],
        "lens": lens,
        "avgdl": (sum(lens) / len(lens)) if lens else 1.0,
        "k1": k1, "b": b,
        "idf": idf,
        "postings": postings,
        "floor": {"score": 0.0, "second_ratio": 0.85, "min_words": 1, "high": 1e9},
        "floor_fused": {"fused": 0.0, "fused_second": 0.0},
    }
    if model is not None:
        owners, flat, main = [], array("f"), []
        for i, s in enumerate(docs):
            main.append(len(owners))
            ex = expansions.get(s.name) or {}
            if isinstance(ex, str):
                ex = {"words": ex, "examples": []}
            main_text = s.name.split(":")[-1].replace("-", " ") + ". " + s.full_listing_text + " " + ex.get("words", "")
            texts = [main_text] + list(ex.get("examples", []))
            for t in texts:
                owners.append(i)
                flat.extend(model.encode(t))
        # should-not-match examples go after every normal row, so a reader that does not know them never
        # mistakes them for a skill's own examples: neg[i] = [start, end) rows of skill i
        pos_end = len(owners)
        neg = []
        for i, s in enumerate(docs):
            ex = expansions.get(s.name) or {}
            start = len(owners)
            for t in (ex.get("not_examples") or []) if isinstance(ex, dict) else []:
                owners.append(i)
                flat.extend(model.encode(t))
            neg.append([start, len(owners)])
        idx["emb"] = {"dim": model.dim, "owners": owners, "main": main, "beta": 0.2, "bm25_cap": 15.0,
                      "vectors_file": "", "_flat": flat, "pos_end": pos_end, "neg": neg}
    return idx


def save(idx: dict, path: str) -> None:
    """Write the index JSON and, when present, the vectors as a binary float32 file next to it."""
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    out = dict(idx)
    if "emb" in idx:
        emb = dict(idx["emb"])
        flat = emb.pop("_flat")
        vname = os.path.splitext(os.path.basename(path))[0] + ".vectors.f32"
        with open(os.path.join(os.path.dirname(os.path.abspath(path)), vname), "wb") as f:
            flat.tofile(f)
        emb["vectors_file"] = vname
        out["emb"] = emb
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)
    os.replace(tmp, path)


def _expected(p):
    e = p.get("expected")
    if not e:
        return []
    return e if isinstance(e, list) else [e]


def _with_gap(index: dict, model, prompt: str, rk: list) -> list:
    """Each of the top 2 gets a 6th field: should-not-match cosine minus own cosine (see score.quiet)."""
    if model is None or not (index.get("emb") or {}).get("neg"):
        return rk
    q = model.encode(prompt[:3000])
    return [r + (S.neg_cos(index, model, prompt, r[0], q) - r[3],) for r in rk]


def precompute(index: dict, prompts: list, model=None) -> list:
    out = []
    for p in prompts:
        rk = S.ranked(index, p["prompt"], model)[:2]
        out.append((_with_gap(index, model, p["prompt"], rk), _expected(p), p, S.is_general_question(p["prompt"])))
    return out


def _quiet(rk: list, got: list, fl: dict) -> list:
    m = fl.get("neg_margin", S.DEFAULT_NEG_MARGIN)
    if m is None or not got:
        return got
    gap = {r[0]: r[5] for r in rk if len(r) > 5}
    return [g for g in got if gap.get(g, -9.0) < m]


def evaluate(index: dict, prompts: list, model=None, pre: list | None = None) -> dict:
    """Top-1 / top-2 on skill prompts (floor applied) and false pushes on no-skill prompts."""
    fused = model is not None and "emb" in index and "_flat" in index["emb"]
    fl = index["floor_fused"] if fused else index["floor"]
    pre = pre if pre is not None else precompute(index, prompts, model)
    top1 = top2 = pushed = n_pos = n_neg = 0
    misses, false_pushes = [], []
    for rk, exp, p, qn in pre:
        got = S.choose(rk, fl, fused, qn)
        if fused:
            got = _quiet(rk, got, fl)
        if exp:
            n_pos += 1
            if got and got[0] in exp:
                top1 += 1
            if any(g in exp for g in got):
                top2 += 1
            else:
                misses.append({"id": p.get("id"), "expected": exp, "got": got,
                               "best": [r[0] for r in rk]})
        else:
            n_neg += 1
            if got:
                pushed += 1
                false_pushes.append({"id": p.get("id"), "got": got})
    return {"n_skill": n_pos, "n_none": n_neg, "top1": top1, "top2": top2,
            "top2_rate": (top2 / n_pos) if n_pos else None,
            "false_push": pushed, "false_push_rate": (pushed / n_neg) if n_neg else None,
            "misses": misses, "false_pushes": false_pushes}


def tune_floor(index: dict, tune_prompts: list, model=None, max_false_push: float = 0.08) -> dict:
    """Grid-search the floor on the TUNE half only: most top-2 hits with false pushes at or under the cap."""
    fused = model is not None and "emb" in index and "_flat" in index["emb"]
    pre = precompute(index, tune_prompts, model)
    pos = [(rk, exp, qn) for rk, exp, _, qn in pre if exp]
    neg = [(rk, qn) for rk, exp, _, qn in pre if not exp]
    if fused:
        grid = [{"fused": f / 100, "fused_second": s / 100, "question": q / 100}
                for f in range(30, 90, 2) for s in range(30, 100, 5) for q in (80, 85, 90, 95, 900) if s >= f and q >= f]
    else:
        grid = [{"score": float(sf), "second_ratio": sr, "min_words": mw, "high": float(hi), "question": 1e9}
                for sf, sr, mw, hi in itertools.product([0, 2, 4, 6, 8, 10, 12, 14, 16, 20], (0.7, 0.8, 0.9),
                                                        (1, 2, 3), [12, 16, 20, 25, 30, 1e9])]
    best = None
    for fl in grid:
        rec = sum(1 for rk, exp, qn in pos if any(g in exp for g in S.choose(rk, fl, fused, qn)))
        fp = sum(1 for rk, qn in neg if S.choose(rk, fl, fused, qn))
        if neg and fp / len(neg) > max_false_push:
            continue
        two = sum(len(S.choose(rk, fl, fused, qn)) == 2 for rk, _, qn in pos)
        key = (rec, -fp, -two, fl.get("fused", fl.get("score", 0.0)))
        if best is None or key > best[0]:
            best = (key, fl, rec, fp)
    if best is None:
        fl = {"fused": 9.0, "fused_second": 9.0} if fused else {"score": 999.0, "min_words": 99, "high": 1e9}
        return {"floor": fl, "fused": fused, "tune_top2": 0, "tune_false_push": 0, "n_skill": len(pos), "n_none": len(neg)}
    return {"floor": best[1], "fused": fused, "tune_top2": best[2], "tune_false_push": best[3],
            "n_skill": len(pos), "n_none": len(neg)}


def set_floor(index: dict, tuned: dict) -> None:
    if tuned["fused"]:
        index["floor_fused"] = tuned["floor"]
    else:
        index["floor"] = tuned["floor"]


def split_tune_held(prompts: list, seed: str = "too-many-skills") -> tuple:
    """Deterministic half split by a hash of each prompt, stratified by expected skill."""
    groups: dict = {}
    for p in prompts:
        exp = _expected(p)
        groups.setdefault(exp[0] if exp else "__none__", []).append(p)
    tune, held = [], []
    for key in sorted(groups):
        g = sorted(groups[key], key=lambda p: hashlib.sha256((seed + str(p.get("id")) + p["prompt"]).encode("utf-8")).hexdigest())
        for i, p in enumerate(g):
            (held if i % 2 else tune).append(p)
    return tune, held
