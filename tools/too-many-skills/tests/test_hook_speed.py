"""The hook's fast path: no `re`/`json` on the hot path, the one-file cache, its version fallback, the packed
vocabulary and the description carried in the hint. Offline, synthetic fixtures only."""
import json
import marshal
import os
import random
import re
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from too_many_skills import index as ix, score as S, textproc, install, embed, router_hook  # noqa: E402
from too_many_skills.cli import short_desc  # noqa: E402
from tests.test_router import fixture_skills, FIX  # noqa: E402

PATTERN = re.compile(r"[a-z0-9][a-z0-9+#.]*[a-z0-9+#]|[a-z0-9]")


def router_dir(name_only=()):
    d = tempfile.mkdtemp()
    install.copy_hook_files(d, type("S", (), {"save": lambda self, p: None})())
    skills = fixture_skills()
    idx = ix.build(skills, expansions=json.load(open(os.path.join(FIX, "expansions40.json"), encoding="utf-8")))
    idx["floor"] = {"score": 1.0, "second_ratio": 0.9, "min_words": 1, "high": 1e9}
    idx["hint_desc"] = {s.name: short_desc(s.full_listing_text) for s in skills if s.name in name_only}
    ix.save(idx, os.path.join(d, "index.json"))
    S.write_cache(idx, os.path.join(d, S.CACHE_NAME))
    return d


def run_hook(d, prompt):
    e = install.hook_entry(sys.executable, os.path.join(d, "router_hook.py"))
    return subprocess.run([e["command"]] + e["args"], input=json.dumps({"prompt": prompt}), capture_output=True,
                          text=True, timeout=60)


class TestTokenizer(unittest.TestCase):
    def test_scanner_equals_the_pattern(self):
        rnd = random.Random(7)
        alpha = "ab9.+#-_ \u00e9.\u00dc\n"
        for _ in range(20000):
            s = "".join(rnd.choice(alpha) for _ in range(rnd.randint(0, 14)))
            self.assertEqual(textproc.tokens(s), PATTERN.findall(s.lower()), repr(s))

    def test_scanner_on_real_text(self):
        s = "Fix C++ build for node.js v2.1.3 in C# ... e.g. foo.bar. end."
        self.assertEqual(textproc.tokens(s), PATTERN.findall(s.lower()))


class TestCache(unittest.TestCase):
    def test_round_trip_gives_same_picks(self):
        d = router_dir()
        a = S.load(os.path.join(d, "index.json"))
        b = S.read_cache(os.path.join(d, S.CACHE_NAME))
        for p in [json.loads(l)["prompt"] for l in open(os.path.join(FIX, "prompts40.jsonl"), encoding="utf-8")]:
            self.assertEqual(S.pick(a, p), S.pick(b, p))

    def test_other_python_version_falls_back_and_rewrites(self):
        d = router_dir()
        c = os.path.join(d, S.CACHE_NAME)
        with open(c, "wb") as f:
            marshal.dump("too-many-skills-cache-1/some-other-python", f)
            marshal.dump({"bad": 1}, f)
        self.assertIsNone(S.read_cache(c))
        p = run_hook(d, "tag each line of this supplier invoice with a tax category")
        self.assertIn("invoice-tax-tagger", p.stdout)  # answered from index.json
        self.assertIsNotNone(S.read_cache(c))  # and the cache was rebuilt for the next prompt

    def test_damaged_cache_is_ignored(self):
        d = router_dir()
        open(os.path.join(d, S.CACHE_NAME), "wb").write(b"\x00garbage")
        self.assertIn("invoice-tax-tagger", run_hook(d, "tag each line of this supplier invoice with a tax category").stdout)


class TestPackedVocab(unittest.TestCase):
    def test_lookup_equals_dict(self):
        v = {"[UNK]": 0, "the": 5, "##ing": 9, "z": 3, "\u00e9t\u00e9": 7, "a b": 11}
        pv = embed.PackedVocab.from_tuple(embed.PackedVocab.pack(v).to_tuple())
        for k, i in v.items():
            self.assertIn(k, pv)
            self.assertEqual(pv[k], i)
        self.assertNotIn("missing", pv)
        self.assertEqual(pv.get("missing", -1), -1)


class TestHint(unittest.TestCase):
    def test_description_only_for_name_only_skills(self):
        self.assertNotIn("description", router_hook.hint_text(["a"], {}))
        t = router_hook.hint_text(["a", "b"], {"b": 'Plans "trips" and builds itineraries'})
        self.assertIn("its description: \"Plans 'trips' and builds itineraries\"", t)
        self.assertIn("If neither fits, ignore this note", t)

    def test_hook_hint_carries_description(self):
        d = router_dir(name_only=("invoice-tax-tagger",))
        out = json.loads(run_hook(d, "tag each line of this supplier invoice with a tax category").stdout)
        self.assertIn("its description:", out["hookSpecificOutput"]["additionalContext"])

    def test_only_trimmed_skills_are_named_when_some_are_trimmed(self):
        self.assertEqual(router_hook.hinted(["kept", "trim"], {"hint_only": ["trim"]}), [])  # never promote the runner-up
        self.assertEqual(router_hook.hinted(["trim", "kept"], {"hint_only": ["trim"]}), ["trim"])
        self.assertEqual(router_hook.hinted(["kept"], {"hint_only": ["trim"]}), [])
        self.assertEqual(router_hook.hinted(["kept", "x"], {"hint_only": None}), ["kept", "x"])
        self.assertEqual(router_hook.hinted(["kept"], {}), ["kept"])

    def test_short_desc_cap(self):
        s = short_desc("word " * 200)
        self.assertLessEqual(len(s), 304)
        self.assertTrue(s.endswith(" ..."))


class TestHotPathImports(unittest.TestCase):
    def test_no_re_or_json_on_the_cached_path(self):
        d = router_dir()
        code = ("import sys,io\nsys.path.insert(0,sys.argv[1])\nsys.stdin=io.StringIO(sys.argv[2])\nimport router_hook\n"
                "router_hook.main()\nsys.stderr.write(' '.join(m for m in ('re','json','runpy','urllib') if m in sys.modules))")
        p = subprocess.run([sys.executable, "-I", "-S", "-c", code, d,
                            json.dumps({"prompt": "tag each line of this supplier invoice with a tax category"})],
                           capture_output=True, text=True, timeout=60)
        self.assertIn("invoice-tax-tagger", p.stdout)
        self.assertEqual(p.stderr.strip(), "")


if __name__ == "__main__":
    unittest.main()
