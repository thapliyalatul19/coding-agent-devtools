"""B: the hint reaches the model, but only in the cases the design allows; everything else is silence.
Runs the exact command the installer wrote into settings.json, with synthetic skills."""
import json
import os
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from too_many_skills import cli, skills as sk_mod  # noqa: E402

SKILLS = [
    ("invoice-reconciler", "match supplier invoices against purchase orders and flag mismatched totals and duplicate invoice numbers"),
    ("sourdough-baking-coach", "guide a home baker through sourdough starter feeding, hydration ratios and proofing times"),
    ("telescope-alignment", "walk through polar alignment and collimation of an equatorial telescope mount"),
    ("podcast-show-notes", "turn a podcast transcript into show notes with timestamps, guest bio and key quotes"),
]


def desc(n, d):
    return f"Use when you need to {d}. Also use when the user mentions related topics in passing for {n}."


class TestHint(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.cfg = os.path.join(self.tmp.name, "cfg")
        for n, d in SKILLS:
            os.makedirs(os.path.join(self.cfg, "skills", n))
            with open(os.path.join(self.cfg, "skills", n, "SKILL.md"), "w", encoding="utf-8") as f:
                f.write(f"---\nname: {n}\ndescription: {desc(n, d)}\n---\n\nBody\n")
        os.environ.pop("TOO_MANY_SKILLS_HOME", None)
        docs = [s for s in sk_mod.discover(cfg=self.cfg, project_dir=None) if s.source == "user"]
        trim = ["invoice-reconciler", "sourdough-baking-coach"]  # the other two stay fully listed
        cli.do_route(self.cfg, docs, {}, None, trim)
        h = json.load(open(os.path.join(self.cfg, "settings.json")))["hooks"]["UserPromptSubmit"][0]["hooks"][0]
        self.cmd = [h["command"]] + h["args"]

    def run_hook(self, stdin):
        p = subprocess.run(self.cmd, input=stdin, capture_output=True, text=True, timeout=60)
        self.assertEqual(p.returncode, 0)
        return p.stdout

    def prompt(self, text):
        return self.run_hook(json.dumps({"prompt": text}))

    def test_prompt_made_from_a_trimmed_skills_description_gets_the_hint(self):
        out = json.loads(self.prompt(desc(*SKILLS[0])))
        ctx = out["hookSpecificOutput"]["additionalContext"]
        self.assertIn('the "invoice-reconciler" skill', ctx)
        self.assertIn("its description:", ctx)

    def test_silent_when_best_match_is_a_fully_listed_skill(self):
        self.assertEqual(self.prompt(desc(*SKILLS[2])), "")

    def test_silent_for_slash_command_unrelated_prompt_and_non_json_input(self):
        self.assertEqual(self.prompt("/invoice-reconciler now"), "")
        self.assertEqual(self.prompt("what is the capital of France"), "")
        # the hook reads Claude Code's JSON from stdin; plain text is swallowed by the wrapper (exit 0, no output)
        self.assertEqual(self.run_hook(desc(*SKILLS[0])), "")


if __name__ == "__main__":
    unittest.main()
