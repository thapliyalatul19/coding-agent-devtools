import os
import re
import shutil
import tempfile
import unittest

from too_many_skills import backup, optimize, skills

HERE = os.path.dirname(os.path.abspath(__file__))
ESTATE = os.path.join(HERE, "fixtures", "estate40")

BROKEN = {"beehive-inspection-log", "kiln-firing-scheduler"}
LONG = {"seed-catalog-indexer", "glacier-photo-captioner", "quilt-pattern-calculator"}
LATE = {"sourdough-hydration-calc", "telescope-session-planner", "canal-lock-scheduler", "vineyard-frost-alert"}


def load_estate(root):
    return (skills.load_dir(os.path.join(root, "user"), "user")
            + skills.load_dir(os.path.join(root, "project"), "project"))


def read(p):
    with open(p, "rb") as f:
        return f.read()


def strip_description(raw: bytes) -> list:
    """Lines of the file with the description key and its continuation lines removed."""
    lines = re.findall(rb"[^\n]*\n|[^\n]+", raw)
    out, skipping = [], False
    for ln in lines:
        if ln.lstrip(b"\xef\xbb\xbf").startswith(b"description:"):
            skipping = True
            continue
        if skipping and ln.startswith((b" ", b"\t")):
            continue
        skipping = False
        out.append(ln)
    return out


class OptimizeRules(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.skills = load_estate(ESTATE)
        cls.props = optimize.propose(cls.skills)
        cls.by = {p.name: p for p in cls.props}

    def test_exact_set(self):
        self.assertEqual(len(self.props), 9)
        self.assertEqual(set(self.by), BROKEN | LONG | LATE)

    def test_broken_quoted(self):
        for n in BROKEN:
            p = self.by[n]
            self.assertTrue(p.new.startswith(("Records hive", "Builds kiln")))
            self.assertEqual(p.new, p.old)
            self.assertIn("quote", p.reasons[0])

    def test_late_trigger_moves_first(self):
        for n in LATE:
            p = self.by[n]
            self.assertTrue(p.new.startswith("Use when"), p.new[:60])
            self.assertEqual(sorted(p.new.split()), sorted(p.old.split()))  # only reordered

    def test_long_trimmed(self):
        for n in LONG:
            p = self.by[n]
            self.assertLessEqual(len(p.new), 1024)
            self.assertTrue(p.new.endswith("."))
            self.assertTrue(p.old.startswith(p.new[:100]))
            self.assertTrue(any("trim" in r for r in p.reasons))

    def test_no_proposal_for_clean_or_special(self):
        for n in ("invoice-tax-tagger", "bell-tower-tuner-notes", "weekend-backup-ritual",
                  "orchard-irrigation-planner", "ferry-timetable-reader", "crate-release-notes"):
            self.assertNotIn(n, self.by)

    def test_plugin_skills_never_proposed(self):
        plug = []
        for s in self.skills:
            if s.name in BROKEN | LONG | LATE:
                plug.append(skills.Skill(name="p:" + s.name, source="plugin", path=s.path,
                                         description=s.description, when_to_use=s.when_to_use,
                                         fields=dict(s.fields), body=s.body, has_frontmatter=True,
                                         yaml_problems=list(s.yaml_problems)))
        self.assertEqual(optimize.propose(plug), [])

    def test_quoted_phrase_never_cut(self):
        text = ("Does a thing. " + "Filler words here. " * 20 + 'Use when the user says "do not cut this phrase now" please. '
                + "More filler. " * 90)
        s = skills.Skill(name="t", source="user", path="x", description=text, fields={"description": text}, has_frontmatter=True)
        p = optimize.propose([s])[0]
        self.assertLessEqual(len(p.new), 1024)
        self.assertEqual(p.new.count('"') % 2, 0)

    def test_sentence_split_respects_quotes(self):
        self.assertEqual(len(optimize.split_sentences('Say "stop. now" and go. Next one.')), 2)

    def test_diff(self):
        d = optimize.unified_diff(self.by["canal-lock-scheduler"])
        self.assertIn("-Builds", d)
        self.assertIn("+Use when", d)


class ModelMode(unittest.TestCase):
    def setUp(self):
        self.skills = load_estate(ESTATE)

    def test_prompt(self):
        pr = optimize.model_prompt(self.skills)
        self.assertIn("invoice-tax-tagger", pr)
        self.assertIn("JSON", pr)
        self.assertIn("1024", pr)

    def test_parse_reply(self):
        reply = '```json\n{"invoice-tax-tagger": "Use when the user shares an invoice. Tags tax lines.", "lighthouse-log-parser": "", "nope": "x", "kiln-firing-scheduler": "%s"}\n```' % ("y" * 1025)
        props = optimize.parse_model_reply(reply, self.skills)
        self.assertEqual([p.name for p in props], ["invoice-tax-tagger"])
        self.assertEqual(optimize.parse_model_reply("not json", self.skills), [])


class ApplyTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.tree = os.path.join(self.tmp, "estate")
        shutil.copytree(ESTATE, self.tree)
        self.state = os.path.join(self.tmp, "state")

    def read_all(self):
        out = {}
        for d, _, fs in os.walk(self.tree):
            for f in fs:
                p = os.path.join(d, f)
                out[p] = read(p)
        return out

    def test_apply_preserves_everything_else(self):
        before = self.read_all()
        sk = load_estate(self.tree)
        props = optimize.propose(sk)
        s = backup.begin(self.state, "optimize")
        n = optimize.apply(props, s)
        s.close()
        self.assertEqual(n, 9)
        after = self.read_all()
        changed = {p.path for p in props}
        for path, raw in before.items():
            if path not in changed:
                self.assertEqual(after[path], raw, path)
                continue
            self.assertNotEqual(after[path], raw)
            self.assertEqual(strip_description(after[path]), strip_description(raw), path)
            self.assertEqual(after[path].count(b"\ndescription:") + after[path].startswith(b"description:"), 1)
            self.assertEqual(after[path].startswith(b"\xef\xbb\xbf"), raw.startswith(b"\xef\xbb\xbf"))
            if b"\r\n" in raw:
                self.assertNotIn(b"\n", after[path].replace(b"\r\n", b""))
            else:
                self.assertNotIn(b"\r", after[path])
        for p in props:
            chk = skills.load_skill(p.path, "user")
            self.assertEqual(chk.description, p.new)
            self.assertEqual(chk.yaml_problems, [])
        # a second pass finds nothing left to change
        self.assertEqual(optimize.propose(load_estate(self.tree)), [])

    def test_specific_forms(self):
        sk = {s.name: s for s in load_estate(self.tree)}
        props = [p for p in optimize.propose(list(sk.values()))]
        s = backup.begin(self.state, "optimize")
        optimize.apply(props, s)
        s.close()
        crlf = read(sk["telescope-session-planner"].path)
        self.assertTrue(crlf.startswith(b"---\r\n"))
        bom = read(sk["canal-lock-scheduler"].path)
        self.assertTrue(bom.startswith(b"\xef\xbb\xbf---"))
        wtu = read(sk["vineyard-frost-alert"].path)
        self.assertIn(b"when_to_use: Spring nights when the forecast low is near freezing.\n", wtu)
        blk = read(sk["sourdough-hydration-calc"].path)
        self.assertNotIn(b">-", blk)
        self.assertIn(b"name: sourdough-hydration-calc\n", blk)

    def test_apply_raises_on_unfixable(self):
        p = os.path.join(self.tree, "user", "bell-tower-tuner-notes", "SKILL.md")
        s = backup.begin(self.state, "x")
        with self.assertRaises(ValueError):
            optimize.apply([optimize.Proposal("bell", p, "a", "b", [])], s)


if __name__ == "__main__":
    unittest.main()
