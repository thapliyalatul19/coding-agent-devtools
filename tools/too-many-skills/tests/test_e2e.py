"""End to end on the synthetic 40-skill estate, offline: scan -> optimize --apply -> route -> uninstall,
and the whole config folder must come back byte for byte."""
import hashlib
import json
import os
import shutil
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from too_many_skills import cli, skills as sk_mod, scan as scan_mod  # noqa: E402

FIX = os.path.join(ROOT, "tests", "fixtures")


def tree(root):
    out = {}
    for dp, _, fn in os.walk(root):
        for f in fn:
            p = os.path.join(dp, f)
            out[os.path.relpath(p, root)] = hashlib.sha256(open(p, "rb").read()).hexdigest()
    return out


class TestEndToEnd(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.cfg = os.path.join(self.tmp, "cfg")
        self.proj = os.path.join(self.tmp, "proj")
        shutil.copytree(os.path.join(FIX, "estate40", "user"), os.path.join(self.cfg, "skills"))
        shutil.copytree(os.path.join(FIX, "estate40", "project"), os.path.join(self.proj, ".claude", "skills"))
        with open(os.path.join(self.cfg, "settings.json"), "w", encoding="utf-8") as f:
            json.dump({"theme": "dark", "skillOverrides": {"tide-table-lookup": "off"},
                       "hooks": {"UserPromptSubmit": [{"hooks": [{"type": "command", "command": "echo keep-me"}]}]}}, f)
        self.h0 = tree(self.tmp)
        os.environ.pop("TOO_MANY_SKILLS_HOME", None)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_full_flow_restores_byte_for_byte(self):
        base = ["--config-dir", self.cfg, "--project", self.proj]
        self.assertEqual(cli.main(base + ["scan", "--json"]), 0)
        self.assertEqual(cli.main(base + ["optimize", "--no-model", "--apply"]), 0)
        changed = [k for k in self.h0 if tree(self.tmp).get(k) != self.h0[k]]
        self.assertTrue(any(k.endswith("SKILL.md") for k in changed), "optimize changed no skill file")
        # route without model calls: keyword arm, fixture expansions placed in the cache location
        sk = sk_mod.discover(cfg=self.cfg, project_dir=self.proj, include_plugins=False)
        docs = [s for s in sk if s.model_invocable]
        ex = json.load(open(os.path.join(FIX, "expansions40.json"), encoding="utf-8"))
        idx, res, sid = cli.do_route(self.cfg, docs, ex, None, ["canal-lock-scheduler", "tide-table-lookup"])
        self.assertEqual(res["name_only_added"], ["canal-lock-scheduler"])  # a user's own "off" is never changed
        st = json.load(open(os.path.join(self.cfg, "settings.json"), encoding="utf-8"))
        self.assertEqual(st["skillOverrides"]["tide-table-lookup"], "off")
        self.assertEqual(st["skillOverrides"]["canal-lock-scheduler"], "name-only")
        ups = st["hooks"]["UserPromptSubmit"]
        self.assertEqual(len(ups), 2)
        self.assertEqual(ups[0]["hooks"][0]["command"], "echo keep-me")
        # body of every skill untouched by optimize
        for s in sk_mod.discover(cfg=self.cfg, project_dir=self.proj, include_plugins=False):
            orig = os.path.join(FIX, "estate40", "user" if s.source == "user" else "project", os.path.basename(s.skill_dir), "SKILL.md")
            if os.path.isfile(orig):
                self.assertEqual(sk_mod.load_skill(orig, s.source).body, s.body, s.name)
        self.assertEqual(cli.main(base + ["uninstall"]), 0)
        self.assertEqual(tree(self.tmp), self.h0)

    def test_undo_one_session_then_all(self):
        base = ["--config-dir", self.cfg, "--project", self.proj]
        cli.main(base + ["optimize", "--no-model", "--apply"])
        self.assertEqual(cli.main(base + ["undo"]), 0)
        h = tree(self.tmp)
        h = {k: v for k, v in h.items() if "too-many-skills" not in k}
        self.assertEqual(h, self.h0)


    def test_options_after_the_command(self):
        # a newcomer types `scan --config-dir X`; the same options work before or after the command
        self.assertEqual(cli.main(["optimize", "--no-model", "--apply", "--config-dir", self.cfg, "--project", self.proj]), 0)
        self.assertEqual(cli.main(["status", "--config-dir", self.cfg]), 0)
        self.assertEqual(cli.main(["uninstall", "--config-dir", self.cfg]), 0)
        self.assertEqual(tree(self.tmp), self.h0)


if __name__ == "__main__":
    unittest.main()
