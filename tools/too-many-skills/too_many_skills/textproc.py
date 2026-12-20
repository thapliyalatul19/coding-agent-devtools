"""Tokenizer shared by the index builder and the hook. Standard library only, no state.

The hook imports this module on every prompt, so it does not import `re` (on a slow machine `re` and the
`enum` module it pulls in cost more than the whole scoring step). `words` is a hand-written scanner that
gives exactly the tokens of the pattern [a-z0-9][a-z0-9+#.]*[a-z0-9+#]|[a-z0-9]; a test checks this.
"""

_START = frozenset("abcdefghijklmnopqrstuvwxyz0123456789")
_INNER = _START | frozenset("+#.")

STOP = frozenset("""
a an and are as at be been but by can could did do does doing for from had has have how i if in into is it its
it's just me my of on or our please so some that the their them then there these this those to too up us use
used uses using via was we were what when where which while who why will with would you your yours also any all
not no yes ok okay thing things get got make made need needs want wants let lets like one two new now see run
skill skills user users claude owner when-to-use asks ask say says said use_when should must may might each
""".split())

_SUFFIXES = ("ization", "ations", "ation", "ments", "ment", "ingly", "ings", "ing", "ies", "ied", "edly", "ed",
             "ers", "er", "es", "ly", "s")


def stem(w: str) -> str:
    if len(w) <= 4 or not w.isalpha():
        return w
    for suf in _SUFFIXES:
        if w.endswith(suf) and len(w) - len(suf) >= 3:
            base = w[: -len(suf)]
            if suf in ("ies", "ied"):
                base += "y"
            return base
    return w


def tokens(text: str) -> list:
    """All tokens of the pattern above, in order, from lower-cased text."""
    t = text.lower()
    out, i, n = [], 0, len(t)
    while i < n:
        if t[i] not in _START:
            i += 1
            continue
        j = i + 1
        while j < n and t[j] in _INNER:
            j += 1
        k = j
        while k > i + 1 and t[k - 1] == ".":
            k -= 1
        out.append(t[i:k])
        i = k
    return out


def words(text: str) -> list:
    return [w for w in tokens(text) if w not in STOP and len(w) > 1]


def terms(text: str, bigrams: bool = True) -> list:
    """Unigram stems plus adjacent-pair bigrams (joined with '_')."""
    ws = [stem(w) for w in words(text)]
    out = list(ws)
    if bigrams:
        out += [a + "_" + b for a, b in zip(ws, ws[1:])]
    return out


def name_terms(name: str) -> list:
    import re  # build time only
    base = name.split(":")[-1]
    parts = [p for p in re.split(r"[-_:.\s]+", base.lower()) if p]
    ws = [stem(p) for p in parts if p not in STOP]
    return ws + [a + "_" + b for a, b in zip(ws, ws[1:])]
