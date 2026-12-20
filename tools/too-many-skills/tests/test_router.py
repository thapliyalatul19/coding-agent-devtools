import json
import os
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from too_many_skills import index as ix, score as S, textproc, install  # noqa: E402
from too_many_skills.skills import load_dir  # noqa: E402

FIX = os.path.join(ROOT, "tests", "fixtures")


def fixture_skills():
    return load_dir(os.path.join(FIX, "estate40", "user")) + load_dir(os.path.join(FIX, "estate40", "project"), "project")


def prompts():
    return [json.loads(l) for l in open(os.path.join(FIX, "prompts40.jsonl"), encoding="utf-8")]


class TestText(unittest.TestCase):
    def test_terms_have_bigrams_and_stems(self):
        t = textproc.terms("Deploying the invoices quickly")
        self.assertIn("deploy", t)
        self.assertIn("invoic", t)
        self.assertTrue(any("_" in x for x in t))

    def test_name_terms(self):
        self.assertEqual(textproc.name_terms("plug:orchard-irrigation-planner")[:3], ["orchard", "irrig", "plann"])


class TestScoring(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        ex = json.load(open(os.path.join(FIX, "expansions40.json"), encoding="utf-8"))
        cls.idx = ix.build(fixture_skills(), expansions=ex)

    def test_disabled_skill_not_indexed(self):
        self.assertNotIn("weekend-backup-ritual", self.idx["names"])

    def test_duplicate_name_indexed_once(self):
        self.assertEqual(self.idx["names"].count("orchard-irrigation-planner"), 1)

    def test_bm25_ranks_an_obvious_prompt(self):
        r = S.bm25(self.idx, "tag each line of this supplier invoice with a tax category")
        self.assertEqual(r[0][0], "invoice-tax-tagger")

    def test_floor_blocks_empty_and_unknown(self):
        self.assertEqual(S.pick(self.idx, ""), [])
        self.assertEqual(S.pick(self.idx, "zzqx wvvk"), [])

    def test_question_gate(self):
        self.assertTrue(S.is_general_question("What is a tide table?"))
        self.assertFalse(S.is_general_question("What is wrong with my tide table export?"))
        self.assertFalse(S.is_general_question("Rename this variable"))

    def test_keyword_router_beats_chance_on_fixtures(self):
        # keyword arm only, offline: these prompts were written to avoid the descriptions' words,
        # so this is a floor for regressions, not the headline number.
        tune, held = ix.split_tune_held(prompts())
        ix.set_floor(self.idx, ix.tune_floor(self.idx, tune))
        e = ix.evaluate(self.idx, held)
        self.assertGreaterEqual(e["top2"], 15)
        self.assertLessEqual(e["false_push_rate"], 0.25)

    def test_split_is_deterministic_and_disjoint(self):
        t1, h1 = ix.split_tune_held(prompts())
        t2, h2 = ix.split_tune_held(prompts())
        self.assertEqual([p["id"] for p in t1], [p["id"] for p in t2])
        self.assertFalse({p["id"] for p in t1} & {p["id"] for p in h1})


class TestHookProcess(unittest.TestCase):
    """The hook as Claude Code starts it: exec form, bootstrap, stdin JSON."""

    def run_hook(self, hook_path, payload):
        e = install.hook_entry(sys.executable, hook_path)
        return subprocess.run([e["command"]] + e["args"], input=payload, capture_output=True, text=True, timeout=60)

    def test_missing_script_exits_zero(self):
        p = self.run_hook(os.path.join(tempfile.gettempdir(), "no-such-dir", "router_hook.py"), '{"prompt":"hi"}')
        self.assertEqual(p.returncode, 0)
        self.assertEqual(p.stdout, "")

    def test_bad_input_exits_zero(self):
        d = tempfile.mkdtemp()
        sess = type("S", (), {"save": lambda self, p: None})()
        install.copy_hook_files(d, sess)
        p = self.run_hook(os.path.join(d, "router_hook.py"), "not json")
        self.assertEqual(p.returncode, 0)
        self.assertEqual(p.stdout, "")  # no index either: still silent

    def test_hint_for_a_matching_prompt(self):
        d = tempfile.mkdtemp()
        sess = type("S", (), {"save": lambda self, p: None})()
        install.copy_hook_files(d, sess)
        idx = ix.build(fixture_skills(), expansions=json.load(open(os.path.join(FIX, "expansions40.json"), encoding="utf-8")))
        idx["floor"] = {"score": 1.0, "second_ratio": 0.9, "min_words": 1, "high": 1e9}
        ix.save(idx, os.path.join(d, "index.json"))
        p = self.run_hook(os.path.join(d, "router_hook.py"),
                          json.dumps({"prompt": "tag each line of this supplier invoice with a tax category"}))
        self.assertEqual(p.returncode, 0)
        out = json.loads(p.stdout)
        self.assertIn("invoice-tax-tagger", out["hookSpecificOutput"]["additionalContext"])
        p2 = self.run_hook(os.path.join(d, "router_hook.py"), json.dumps({"prompt": "/invoice-tax-tagger now"}))
        self.assertEqual(p2.stdout, "")  # a slash command is the user's own choice


if __name__ == "__main__":
    unittest.main()
