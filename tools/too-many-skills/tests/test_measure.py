"""The two token numbers `tune` prints measure different things; pin which is which (no `claude` needed)."""
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from too_many_skills import measure, tune  # noqa: E402

BEFORE = """## Context Usage
| Category | Tokens | Percentage |
|----------|--------|------------|
| Skills | 3.1k | 0.3% |

### Skills
| Skill | Source | Tokens |
|-------|--------|--------|
""" + "".join(f"| demo-skill-{i} | User | ~110 |\n" for i in range(10)) + """| dataviz | Built-in | ~480 |
| update-config | Built-in | ~240 |
"""
AFTER = BEFORE.replace("3.1k", "2k").replace("~110", "< 20")


def fake(out):
    return mock.patch("subprocess.run", return_value=mock.Mock(stdout=out))


class MeasureTwoNumbers(unittest.TestCase):
    def measure(self, out):
        with fake(out), mock.patch.object(measure, "claude_binary", return_value="claude"):
            return measure.measure_list(".", "m")

    def test_skills_row_includes_builtin_and_own_rows_do_not(self):
        b = self.measure(BEFORE)
        self.assertEqual(b["tokens"], 3100)        # whole Skills row, rounded by Claude Code
        self.assertEqual(b["own_tokens"], 1100)    # only the 10 user skills
        self.assertFalse(b["own_upper"])

    def test_name_only_rows_are_upper_bounds_not_dropped(self):
        a = self.measure(AFTER)
        self.assertEqual(a["tokens"], 2000)
        self.assertEqual(a["own_tokens"], 200)
        self.assertTrue(a["own_upper"])

    def test_row_without_k_is_not_multiplied(self):
        self.assertEqual(self.measure(BEFORE.replace("3.1k", "950"))["tokens"], 950)

    def test_after_lines_say_what_was_measured(self):
        res = {"before": self.measure(BEFORE), "after": self.measure(AFTER), "est_before": 880, "est_after": 100,
               "trimmed": [], "fixed": [], "router": True}
        first = tune.after_lines(res, "r")[0]
        self.assertIn("built-in skills not counted", first)
        self.assertIn("1100 -> at most 200", first)
        self.assertNotIn("3100", first)
        res["before"] = res["after"] = None
        self.assertIn("estimate", tune.after_lines(res, "r")[0])
        self.assertIn("not measured", tune.after_lines(res, "r")[0])

    def test_summary_line_is_labelled_an_estimate(self):
        plan = {"rep": {"totals": {"skills": 10, "est_tokens": 880}}, "broken": 0, "has_history": False,
                "days": 30, "never_used": [], "tokens_saved": 810, "usage": {}}
        text = "\n".join(tune.summary_lines(plan))
        self.assertIn("estimate from text length", text)


if __name__ == "__main__":
    unittest.main()
