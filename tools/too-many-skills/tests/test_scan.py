import json
import os
import unittest

from too_many_skills import scan, skills

HERE = os.path.dirname(os.path.abspath(__file__))
ESTATE = os.path.join(HERE, "fixtures", "estate40")


def load_estate():
    return (skills.load_dir(os.path.join(ESTATE, "user"), "user")
            + skills.load_dir(os.path.join(ESTATE, "project"), "project"))


class ScanTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.skills = load_estate()
        cls.report = scan.scan(cls.skills, budget_chars=8000)
        cls.rows = {(r["name"], r["source"]): r for r in cls.report["skills"]}

    def names(self, pred):
        return sorted(r["name"] for r in self.report["skills"] if pred(r))

    def test_counts(self):
        self.assertEqual(len(self.skills), 40)
        self.assertEqual(self.report["totals"]["skills"], 40)
        self.assertEqual(len([s for s in self.skills if s.source == "user"]), 34)
        self.assertEqual(len([s for s in self.skills if s.source == "project"]), 6)

    def test_yaml_broken(self):
        self.assertEqual(self.names(lambda r: r["yaml_problems"]), ["beehive-inspection-log", "kiln-firing-scheduler"])
        row = self.rows[("beehive-inspection-log", "user")]
        self.assertTrue(row["yaml_fallback_description"])
        self.assertIn("first body line", row["note"])

    def test_over_cap(self):
        self.assertEqual(self.names(lambda r: r["cut_chars"] > 0),
                         ["glacier-photo-captioner", "quilt-pattern-calculator", "seed-catalog-indexer"])
        for r in self.report["skills"]:
            self.assertLessEqual(r["chars"], skills.LISTING_CAP_CHARS)

    def test_trigger_late(self):
        late = self.names(lambda r: not r["trigger_visible"] and not r["yaml_problems"] and not r["no_frontmatter"])
        self.assertEqual(late, ["canal-lock-scheduler", "sourdough-hydration-calc",
                                "telescope-session-planner", "vineyard-frost-alert"])

    def test_no_frontmatter(self):
        self.assertEqual(self.names(lambda r: r["no_frontmatter"]), ["bell-tower-tuner-notes"])

    def test_duplicates(self):
        d = self.report["duplicates"]
        self.assertEqual(len(d), 1)
        self.assertEqual(d[0]["name"], "orchard-irrigation-planner")
        self.assertEqual(d[0]["winner"]["source"], "user")
        self.assertEqual([x["source"] for x in d[0]["shadowed"]], ["project"])

    def test_near_duplicates(self):
        pairs = sorted(tuple(sorted((n["a"], n["b"]))) for n in self.report["near_duplicates"])
        self.assertEqual(pairs, [("csv-column-mapper", "supplier-price-mapper"),
                                 ("river-water-lookup", "tide-table-lookup")])

    def test_shared_trigger(self):
        sh = self.report["shared_triggers"]
        self.assertEqual(len(sh), 1)
        self.assertEqual(sh[0]["phrase"], "ship the crate")
        self.assertEqual(sh[0]["skills"], ["crate-release-notes", "crate-version-bumper"])

    def test_dead_references(self):
        dead = {r["name"]: r["dead_references"] for r in self.report["skills"] if r["dead_references"]}
        self.assertEqual(dead, {"moth-trap-counter": ["scripts/count_moths.py"],
                                "tapestry-thread-matcher": ["references/palette.md"]})
        self.assertEqual(self.rows[("ferry-timetable-reader", "user")]["dead_references"], [])

    def test_tokens_and_totals(self):
        s = next(x for x in self.skills if x.name == "moth-trap-counter")
        self.assertEqual(self.rows[("moth-trap-counter", "user")]["est_tokens"],
                         round(len(s.listed_text) / 4 + len(s.name) / 4 + 4))
        t = self.report["totals"]
        self.assertEqual(t["chars"], sum(r["chars"] for r in self.report["skills"]))
        self.assertEqual(t["est_tokens"], sum(r["est_tokens"] for r in self.report["skills"]))
        self.assertTrue(t["over_budget"])
        self.assertEqual(t["over_budget_by_chars"], t["chars"] - 8000)
        self.assertNotIn("over_budget", scan.scan(self.skills)["totals"])

    def test_json_and_text(self):
        json.dumps(self.report)
        txt = scan.format_text(self.report)
        self.assertIn("beehive-inspection-log", txt)
        self.assertIn("ship the crate", txt)
        self.assertIn("OVER", txt)

    def test_clean_report_has_no_problem(self):
        clean = [s for s in self.skills if s.name == "invoice-tax-tagger"]
        rep = scan.scan(clean)
        self.assertIn("No problems found", scan.format_text(rep))


if __name__ == "__main__":
    unittest.main()
