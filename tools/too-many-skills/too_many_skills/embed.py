"""Optional semantic arm: a static embedding model (model2vec format) read in pure Python.

No numpy, no compiled code. The model is a table of one vector per word piece; a text's vector is the mean of
its pieces' vectors, normalised. The vector table is memory-mapped, so a lookup reads only the rows it needs.
Default model: minishlab/potion-base-8M (MIT licence), pinned by commit, downloaded once on opt-in.
"""
from __future__ import annotations

import math
import mmap
import os
import struct
import unicodedata

MODEL_REPO = "minishlab/potion-base-8M"
MODEL_SHA = "bf8b056651a2c21b8d2565580b8569da283cab23"
MODEL_FILES = {
    "model.safetensors": "f65d0f325faadc1e",   # first 16 hex of sha256, checked after download
    "tokenizer.json": "e67e803f624fb4d6",
}


def download(dest: str) -> None:
    import json
    import urllib.request
    os.makedirs(dest, exist_ok=True)
    for name, want in MODEL_FILES.items():
        path = os.path.join(dest, name)
        if os.path.isfile(path) and _sha16(path) == want:
            continue
        url = f"https://huggingface.co/{MODEL_REPO}/resolve/{MODEL_SHA}/{name}"
        tmp = path + ".part"
        with urllib.request.urlopen(url, timeout=120) as r, open(tmp, "wb") as f:
            while True:
                chunk = r.read(1 << 20)
                if not chunk:
                    break
                f.write(chunk)
        got = _sha16(tmp)
        if got != want:
            os.remove(tmp)
            raise RuntimeError(f"{name}: sha256 {got} does not match the pinned {want}")
        os.replace(tmp, path)
    # compact vocab for fast loading by the hook
    tok = json.load(open(os.path.join(dest, "tokenizer.json"), encoding="utf-8"))
    with open(os.path.join(dest, "vocab.json"), "w", encoding="utf-8") as f:
        json.dump(tok["model"]["vocab"], f, ensure_ascii=False)


def _sha16(path: str) -> str:
    import hashlib
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()[:16]


def available(model_dir: str) -> bool:
    return all(os.path.isfile(os.path.join(model_dir, n)) for n in ("model.safetensors", "vocab.json"))


def _is_punct(ch: str) -> bool:
    cp = ord(ch)
    if 33 <= cp <= 47 or 58 <= cp <= 64 or 91 <= cp <= 96 or 123 <= cp <= 126:
        return True
    return unicodedata.category(ch).startswith("P")


def basic_tokens(text: str) -> list:
    """BERT basic tokenizer: clean, lowercase, strip accents, split on spaces and punctuation."""
    out = []
    text = unicodedata.normalize("NFD", text.lower())
    buf = []
    for ch in text:
        cat = unicodedata.category(ch)
        if cat == "Mn":
            continue
        if ch.isspace() or cat in ("Cc", "Cf"):
            if buf:
                out.append("".join(buf)); buf = []
        elif _is_punct(ch):
            if buf:
                out.append("".join(buf)); buf = []
            out.append(ch)
        else:
            buf.append(ch)
    if buf:
        out.append("".join(buf))
    return out


def load_vocab(model_dir: str) -> dict:
    import json
    with open(os.path.join(model_dir, "vocab.json"), encoding="utf-8") as f:
        return json.load(f)


class PackedVocab:
    """The word-piece vocabulary as one string plus two number arrays, searched by bisection.
    Loading a 30,000-entry dict costs about 30 ms on every prompt; this loads in well under 1 ms and a
    prompt needs only a few hundred lookups."""

    def __init__(self, text: str, offsets, ids):
        self.text, self.off, self.ids = text, offsets, ids

    @classmethod
    def pack(cls, vocab: dict) -> "PackedVocab":
        from array import array
        keys = sorted(vocab)
        off, pos = array("I", [0]), 0
        for k in keys:
            pos += len(k)
            off.append(pos)
        return cls("".join(keys), off, array("I", [vocab[k] for k in keys]))

    def to_tuple(self) -> tuple:
        return (self.text, self.off.tobytes(), self.ids.tobytes())

    @classmethod
    def from_tuple(cls, t) -> "PackedVocab":
        from array import array
        off, ids = array("I"), array("I")
        off.frombytes(t[1])
        ids.frombytes(t[2])
        return cls(t[0], off, ids)

    def _find(self, key: str) -> int:
        lo, hi = 0, len(self.ids)
        text, off = self.text, self.off
        while lo < hi:
            mid = (lo + hi) // 2
            k = text[off[mid]:off[mid + 1]]
            if k < key:
                lo = mid + 1
            elif k > key:
                hi = mid
            else:
                return mid
        return -1

    def get(self, key: str, default=None):
        i = self._find(key)
        return self.ids[i] if i >= 0 else default

    def __contains__(self, key: str) -> bool:
        return self._find(key) >= 0

    def __getitem__(self, key: str) -> int:
        i = self._find(key)
        if i < 0:
            raise KeyError(key)
        return self.ids[i]


def read_meta(buf) -> tuple:
    """(base offset, rows, dim) of the F32 embedding table in a safetensors file."""
    import json
    n = struct.unpack_from("<Q", buf, 0)[0]
    header = json.loads(bytes(buf[8:8 + n]).decode("utf-8"))
    meta = header["embeddings"]
    if meta["dtype"] != "F32":
        raise ValueError("only F32 tables are supported")
    rows, dim = meta["shape"]
    return (8 + n + meta["data_offsets"][0], rows, dim)


class StaticModel:
    def __init__(self, model_dir: str, vocab: dict | None = None, meta: tuple | None = None):
        """meta = (base offset, rows, dim) from a cached header, so the hook skips the JSON header parse."""
        self.vocab = vocab if vocab is not None else load_vocab(model_dir)
        self.unk = self.vocab.get("[UNK]", -1)
        self._f = open(os.path.join(model_dir, "model.safetensors"), "rb")
        self._mm = mmap.mmap(self._f.fileno(), 0, access=mmap.ACCESS_READ)
        if meta is None:
            meta = read_meta(self._mm)
        self._base, self.rows, self.dim = meta
        self._fmt = "<%df" % self.dim
        self._rowbytes = 4 * self.dim

    @property
    def meta(self) -> tuple:
        return (self._base, self.rows, self.dim)

    def wordpiece(self, word: str) -> list:
        if len(word) > 100:
            return [self.unk]
        ids, start = [], 0
        while start < len(word):
            end, cur = len(word), None
            while start < end:
                piece = word[start:end] if start == 0 else "##" + word[start:end]
                if piece in self.vocab:
                    cur = self.vocab[piece]
                    break
                end -= 1
            if cur is None:
                return [self.unk]
            ids.append(cur)
            start = end
        return ids

    def ids(self, text: str, max_tokens: int = 512) -> list:
        out = []
        for w in basic_tokens(text):
            for i in self.wordpiece(w):
                if i != self.unk:
                    out.append(i)
            if len(out) >= max_tokens:
                break
        return out[:max_tokens]

    def encode(self, text: str, max_tokens: int = 512) -> list:
        ids = self.ids(text, max_tokens)
        if not ids:
            return [0.0] * self.dim
        acc = [0.0] * self.dim
        for i in ids:
            row = struct.unpack_from(self._fmt, self._mm, self._base + i * self._rowbytes)
            acc = [a + r for a, r in zip(acc, row)]
        norm = math.sqrt(sum(a * a for a in acc)) or 1.0
        return [a / norm for a in acc]


def cosine(a: list, b: list) -> float:
    return sum(x * y for x, y in zip(a, b))
