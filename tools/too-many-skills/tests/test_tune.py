"""Plugin skills are never trimmed; local usage counts; the one-command `tune`, offline."""
import contextlib
import hashlib
import io
import json
import os
import shutil
import sys
import tempfile
import time
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from too_many_skills import cli, install, skills as sk_mod, tune, usage  # noqa: E402

FIX = os.path.join(ROOT, "tests", "fixtures")


def tree(root, skip=()):
    out = {}
    for dp, dn, fn in os.walk(root):
        dn[:] = [d for d in dn if d not in skip]
        for f in fn:
            p = os.path.join(dp, f)
            out[os.path.relpath(p, root)] = hashlib.sha256(open(p, "rb").read()).hexdigest()
    return out


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)


def run(argv):
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        code = cli.main(argv)
    return code, buf.getvalue()


def make_cfg(tmp, with_plugin=True):
    cfg = os.path.join(tmp, "cfg")
    shutil.copytree(os.path.join(FIX, "estate40", "user"), os.path.join(cfg, "skills"))
    settings = {"theme": "dark"}
    if with_plugin:
        ip = os.path.join(tmp, "plugins-store", "demo")
        write(os.path.join(ip, "skills", "harbor-pilot", "SKILL.md"),
              '---\nname: harbor-pilot\ndescription: "Use when the user asks about harbor pilots and tug scheduling."\n---\nBody.\n')
        write(os.path.join(cfg, "plugins", "installed_plugins.json"),
              json.dumps({"plugins": {"demo@market": [{"installPath": ip}]}}))
        settings["enabledPlugins"] = {"demo@market": True}
    write(os.path.join(cfg, "settings.json"), json.dumps(settings))
    return cfg


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        os.environ.pop("TOO_MANY_SKILLS_HOME", None)
        # no `claude` on PATH: nothing can be measured and no model can be called
        empty = os.path.join(self.tmp, "empty-path")
        os.makedirs(empty)
        p = mock.patch.dict(os.environ, {"PATH": empty})
        p.start()
        self.addCleanup(p.stop)


class PluginSkills(Base):
    def test_trim_all_leaves_plugin_skill_alone(self):
        cfg = make_cfg(self.tmp)
        sk = sk_mod.discover(cfg=cfg)
        self.assertIn("demo:harbor-pilot", [s.name for s in sk])
        code, out = run(["--config-dir", cfg, "route", "--no-expand", "--trim-all"])
        self.assertEqual(code, 0)
        st = json.load(open(os.path.join(cfg, "settings.json"), encoding="utf-8"))
        self.assertNotIn("demo:harbor-pilot", st["skillOverrides"])
        self.assertGreater(len(st["skillOverrides"]), 10)
        idx = json.load(open(os.path.join(install.state_dir(cfg), "router", "index.json"), encoding="utf-8"))
        self.assertIn("demo:harbor-pilot", idx["names"])
        self.assertNotIn("demo:harbor-pilot", idx["hint_only"])
        self.assertNotIn("demo:harbor-pilot", idx["hint_desc"])
        m = json.load(open(os.path.join(install.state_dir(cfg), "installed.json"), encoding="utf-8"))
        self.assertNotIn("demo:harbor-pilot", m["name_only_added"])
        self.assertIn(f"Listed by name only: {len(m['name_only_added'])}.", out)

    def test_named_plugin_skill_is_skipped_with_one_line(self):
        cfg = make_cfg(self.tmp)
        code, out = run(["--config-dir", cfg, "route", "--no-expand", "--trim", "demo:harbor-pilot", "canal-lock-scheduler"])
        self.assertEqual(code, 0)
        self.assertIn("Not trimmed (plugin skill; Claude Code ignores name-only for plugin skills): demo:harbor-pilot", out)
        st = json.load(open(os.path.join(cfg, "settings.json"), encoding="utf-8"))
        self.assertEqual(st["skillOverrides"], {"canal-lock-scheduler": "name-only"})

    def test_users_own_entry_for_plugin_skill_is_not_counted(self):
        cfg = make_cfg(self.tmp)
        st = json.load(open(os.path.join(cfg, "settings.json"), encoding="utf-8"))
        st["skillOverrides"] = {"demo:harbor-pilot": "name-only"}
        write(os.path.join(cfg, "settings.json"), json.dumps(st))
        docs = [s for s in sk_mod.discover(cfg=cfg) if s.model_invocable]
        idx, res, _ = cli.do_route(cfg, docs, {}, None, ["canal-lock-scheduler"])
        self.assertEqual(idx["hint_only"], ["canal-lock-scheduler"])
        self.assertNotIn("demo:harbor-pilot", idx["hint_desc"])

    def test_install_guard(self):
        sdir = os.path.join(self.tmp, "state")
        sp = os.path.join(self.tmp, "settings.json")
        write(sp, "{}")
        os.makedirs(os.path.join(sdir, "router"))
        for n in install.HOOK_FILES:
            write(os.path.join(sdir, "router", n), "")
        r = install.install(sp, sdir, ["demo:harbor-pilot", "mine"], plugin_names=["other"])
        self.assertEqual(r["name_only_added"], ["mine"])
        r2 = install.install(sp, sdir, ["other"], plugin_names=["other"])
        self.assertEqual(r2["name_only_added"], [])


class Usage(Base):
    def _session(self, cfg, proj, name, lines, age_days=0):
        p = os.path.join(cfg, "projects", proj, name)
        write(p, "\n".join(lines) + "\n")
        t = time.time() - age_days * 86400
        os.utime(p, (t, t))

    @staticmethod
    def skill_line(skill):
        return json.dumps({"type": "assistant", "message": {"content": [
            {"type": "text", "text": "secret words that must never appear"},
            {"type": "tool_use", "name": "Skill", "input": {"skill": skill}}]}})

    def test_counts(self):
        cfg = os.path.join(self.tmp, "cfg")
        self._session(cfg, "p1", "a.jsonl", [self.skill_line("alpha"), self.skill_line("/alpha"), "not json {",
                                              json.dumps({"type": "user", "message": {"content": "hi"}}),
                                              json.dumps({"type": "assistant", "message": {"content": "str"}})])
        self._session(cfg, "p2", "b.jsonl", [self.skill_line("beta"), self.skill_line("alpha")])
        self._session(cfg, "p2", "old.jsonl", [self.skill_line("ancient")], age_days=90)
        write(os.path.join(cfg, "projects", "p2", "sub", "c.jsonl"), self.skill_line("nested"))  # not top level
        u = usage.collect(cfg, 30)
        self.assertEqual(u["counts"], {"alpha": 3, "beta": 1})
        self.assertEqual((u["days"], u["files"], u["sessions"]), (30, 2, 2))
        self.assertNotIn("secret", json.dumps(u))

    def test_no_history_and_file_cap(self):
        cfg = os.path.join(self.tmp, "cfg")
        self.assertEqual(usage.collect(cfg, 30), {"days": 30, "files": 0, "sessions": 0, "counts": {},
                                                  "files_read": 0, "files_total": 0, "partial": False,
                                                  "capped": False})
        for i in range(5):
            self._session(cfg, "p", f"s{i}.jsonl", [self.skill_line("x")], age_days=i)
        u = usage.collect(cfg, 30, max_files=3)
        self.assertEqual((u["files"], u["counts"]), (3, {"x": 3}))
        self.assertTrue(u["capped"])
        self.assertIn("PARTIAL usage history", usage.partial_note(u))
        self.assertIn("file cap", usage.partial_note(u))

    def test_oversized_line_is_skipped_not_loaded(self):
        cfg = os.path.join(self.tmp, "cfg")
        big = '{"type":"assistant","pad":"' + "z" * 1000 + '"}'
        with mock.patch.object(usage, "MAX_LINE", 400):
            self._session(cfg, "p", "a.jsonl", [big, self.skill_line("kept")])
            u = usage.collect(cfg, 30, progress=False)
        self.assertEqual(u["counts"], {"kept": 1})

    def test_progress_line_goes_to_stderr_at_most_every_two_seconds(self):
        import io
        cfg = os.path.join(self.tmp, "cfg")
        for i in range(5):
            self._session(cfg, "p", f"s{i}.jsonl", [self.skill_line("x")], age_days=i)
        t = [0.0]
        out = io.StringIO()
        real = usage._count_file

        def slow(path, counts, deadline=None):
            t[0] += 1.0
            return real(path, counts, deadline)
        with mock.patch.object(usage, "_clock", lambda: t[0]), mock.patch.object(usage, "_count_file", slow), \
                mock.patch.object(usage.sys, "stderr", out):
            usage.collect(cfg, 30)
        lines = out.getvalue().strip().splitlines()
        self.assertEqual(len(lines), 2, lines)  # 5 s of fake time: ticks at 2 s and 4 s
        self.assertIn("reading usage history", lines[-1])

    def test_time_cap_returns_partial_counts(self):
        cfg = os.path.join(self.tmp, "cfg")
        for i in range(6):
            self._session(cfg, "p", f"s{i}.jsonl", [self.skill_line("x")], age_days=i)
        t = [0.0]
        real = usage._count_file

        def slow(path, counts, deadline=None):  # each file "takes" 10 s of fake time
            t[0] += 10.0
            return real(path, counts, deadline)
        with mock.patch.object(usage, "_clock", lambda: t[0]), mock.patch.object(usage, "_count_file", slow):
            u = usage.collect(cfg, 30, max_seconds=35, progress=False)
        self.assertTrue(u["partial"])
        self.assertEqual(u["files_total"], 6)
        self.assertLess(u["files_read"], 6)
        self.assertGreater(u["files_read"], 0)
        self.assertEqual(u["counts"], {"x": u["files_read"]})
        self.assertIn(f"PARTIAL usage history: counted from {u['files_read']} of 6 recent session files (time limit", usage.partial_note(u))
        self.assertEqual(usage.partial_note({"partial": False}), "")
        u2 = usage.collect(cfg, 30)
        self.assertFalse(u2["partial"])
        self.assertEqual(u2["files_read"], 6)

    def test_prefilter_skips_json_loads_on_other_lines(self):
        cfg = os.path.join(self.tmp, "cfg")
        self._session(cfg, "p", "a.jsonl", ['{"type":"assistant","message":{"content":"big"}}', self.skill_line("y")])
        with mock.patch.object(usage.json, "loads", wraps=usage.json.loads) as jl:
            u = usage.collect(cfg, 30)
        self.assertEqual(jl.call_count, 1)
        self.assertEqual(u["counts"], {"y": 1})

    def test_scan_shows_and_skips_usage(self):
        cfg = make_cfg(self.tmp, with_plugin=False)
        self._session(cfg, "p", "a.jsonl", [self.skill_line("canal-lock-scheduler")] * 2)
        code, out = run(["--config-dir", cfg, "scan"])
        self.assertIn("Used in the last 30 days", out)
        self.assertRegex(out, r"\n\s+2  canal-lock-scheduler")
        code, out = run(["--config-dir", cfg, "scan", "--no-usage"])
        self.assertNotIn("Used in the last", out)


SKIP = ("too-many-skills",)  # the tool's own state folder (reports, backups) is not the user's files


class Tune(Base):
    def setUp(self):
        super().setUp()
        self.cfg = make_cfg(self.tmp)
        self.proj = os.path.join(self.tmp, "proj")
        shutil.copytree(os.path.join(FIX, "estate40", "project"), os.path.join(self.proj, ".claude", "skills"))
        self.base = ["--config-dir", self.cfg, "--project", self.proj]
        self.h0 = tree(self.tmp)
        wb = mock.patch("webbrowser.open")
        wb.start()
        self.addCleanup(wb.stop)

    def state_files(self):
        return sorted(os.listdir(os.path.join(install.state_dir(self.cfg), "backups"))) \
            if os.path.isdir(os.path.join(install.state_dir(self.cfg), "backups")) else []

    def test_dry_run_changes_nothing(self):
        code, out = run(self.base + ["tune", "--no-open"])
        self.assertEqual(code, 0, out)
        self.assertEqual(tree(self.tmp, skip=SKIP), self.h0)
        self.assertEqual(self.state_files(), [])  # no backup session: no file of the user's was touched
        self.assertIn("Dry run: nothing was changed.", out)
        reports = os.path.join(install.state_dir(self.cfg), "reports")
        md = open(os.path.join(reports, os.listdir(reports)[0], "report.md"), encoding="utf-8").read()
        self.assertIn("Claude Code cannot read this skill's description", md)
        self.assertIn("| safe |", md)
        self.assertIn("| medium |", md)
        self.assertIn("Claude Code ignores name-only for plugin skills.", md)
        self.assertIn("demo:harbor-pilot", md)

    def test_apply_safe_changes_only_yaml(self):
        code, out = run(self.base + ["tune", "--apply", "safe", "--no-open"])
        self.assertEqual(code, 0, out)
        now = tree(self.tmp, skip=SKIP)
        changed = [k for k in now if now[k] != self.h0.get(k)]
        self.assertTrue(changed)
        self.assertTrue(all(k.endswith("SKILL.md") for k in changed), changed)
        self.assertEqual(len(changed), 2)
        st = json.load(open(os.path.join(self.cfg, "settings.json"), encoding="utf-8"))
        self.assertNotIn("hooks", st)
        self.assertNotIn("skillOverrides", st)
        self.assertEqual([s.name for s in sk_mod.discover(cfg=self.cfg) if s.yaml_problems], [])

    def test_apply_all_leaves_plugin_skill_alone_and_undo(self):
        code, out = run(self.base + ["tune", "--apply", "all", "--no-open"])
        self.assertEqual(code, 0, out)
        self.assertIn("No model consent", out)
        st = json.load(open(os.path.join(self.cfg, "settings.json"), encoding="utf-8"))
        self.assertNotIn("demo:harbor-pilot", st["skillOverrides"])
        self.assertIn("hooks", st)
        self.assertTrue(all(len(sk_mod.load_skill(s.path, s.source).description) >= 200
                            for s in sk_mod.discover(cfg=self.cfg) if st["skillOverrides"].get(s.name) == "name-only"))
        lines = out.strip().splitlines()
        self.assertEqual(lines[-1], "To put everything back: python too-many-skills.py undo")
        code, out = run(self.base + ["undo"])
        self.assertEqual(code, 0, out)
        self.assertEqual(tree(self.tmp, skip=SKIP), self.h0)

    def test_risky_rewrite_needs_consent_and_flag(self):
        reply = json.dumps({"canal-lock-scheduler": "Use when scheduling canal locks."})
        with mock.patch("too_many_skills.probe.run_text", return_value=(reply, {})) as rt:
            run(self.base + ["tune", "--apply", "all", "--yes", "--no-model", "--rewrite", "--no-open"])
            run(self.base + ["tune", "--apply", "all", "--no-open"])
            self.assertFalse(rt.called)  # no consent, or --no-model: never
            run(self.base + ["undo"])
            with mock.patch("too_many_skills.expand.expand", return_value=({}, 1)), \
                    mock.patch("too_many_skills.embed.available", return_value=False), \
                    mock.patch("too_many_skills.embed.download"):
                run(self.base + ["tune", "--apply", "all", "--yes", "--no-open"])
                self.assertFalse(rt.called)  # --yes alone is not enough for a rewrite
                run(self.base + ["undo"])
                run(self.base + ["tune", "--apply", "all", "--yes", "--rewrite", "--no-open"])
            self.assertTrue(rt.called)
        run(self.base + ["undo"])
        self.assertEqual(tree(self.tmp, skip=SKIP), self.h0)

    def test_summary_is_five_lines_and_read_only(self):
        code, out = run(self.base + ["tune", "--summary"])
        self.assertEqual(code, 0)
        self.assertEqual(len(out.strip().splitlines()), 5, out)
        self.assertIn("Skills found: 41", out)
        self.assertIn("unknown (no usage history found)", out)
        self.assertEqual(tree(self.tmp), self.h0)  # not even a report
        code, out = run(self.base + ["tune", "--summary", "--json"])
        j = json.loads(out)
        self.assertEqual(sorted(j), ["broken", "days", "list_tokens", "never_used", "skills", "tokens_saved", "usage_partial"])
        self.assertEqual(j["skills"], 41)
        self.assertEqual(j["broken"], 2)
        self.assertIsNone(j["never_used"])

    def test_rc2_preview_and_done_are_read_only_without_model_calls(self):
        with mock.patch("too_many_skills.probe.run_text") as model, mock.patch("too_many_skills.expand.expand") as expand:
            code, text = run(self.base + ['tune', '--preview'])
            self.assertEqual(code, 0)
            self.assertIn('Report preview', text)
            self.assertIn('quote the description', text)
            self.assertEqual(tree(self.tmp), self.h0)
            code, text, _ = self.menu(['d'])
            self.assertEqual(code, 0)
            self.assertLess(text.index('Report preview'), text.index('1  Repair unreadable'))
            self.assertIn('U  Undo', text)
            self.assertIn('D  Done', text)
            model.assert_not_called(); expand.assert_not_called()
            self.assertEqual(tree(self.tmp), self.h0)
        print('RC2 skills menu PASS: report visible before descriptive repairs, Done cancelled without file changes or model calls; Undo/Done separated from repair numbers.')

    def test_options_after_the_command(self):
        code, out = run(["tune", "--config-dir", self.cfg, "--apply", "all", "--no-open", "--policy", "none"])
        self.assertEqual(code, 0, out)
        self.assertIn("Skills listed by name only: 0", out)

    def test_policy_unused_long_and_unused(self):
        line = json.dumps({"type": "assistant", "message": {"content": [
            {"type": "tool_use", "name": "Skill", "input": {"skill": "canal-lock-scheduler"}}]}})
        write(os.path.join(self.cfg, "projects", "p", "a.jsonl"), line + "\n")
        sk = sk_mod.discover(cfg=self.cfg)
        trim, why = tune.choose_trim(sk, usage.collect(self.cfg, 30), "unused", 30)
        self.assertNotIn("canal-lock-scheduler", trim)
        self.assertIn("not used in 30 days", why)
        self.assertTrue(all(len(s.description) >= 200 for s in sk if s.name in trim))
        trim2, why2 = tune.choose_trim(sk, {"sessions": 0, "counts": {}}, "unused", 30)
        self.assertIn("no usage history", why2)
        self.assertGreaterEqual(len(trim2), len(trim))
        self.assertEqual(tune.choose_trim(sk, {}, "none", 30)[0], [])
        # flagged "consider removing" but never deleted
        code, out = run(self.base + ["tune", "--no-open"])
        reports = os.path.join(install.state_dir(self.cfg), "reports")
        md = open(os.path.join(reports, os.listdir(reports)[0], "report.md"), encoding="utf-8").read()
        self.assertIn("consider removing it", md)
        self.assertTrue(all(os.path.isfile(s.path) for s in sk))

    # ---- the no-argument menu

    def menu(self, answers):
        with mock.patch.object(sys.stdin, "isatty", return_value=True, create=True), \
                mock.patch("builtins.input", side_effect=answers) as inp, \
                mock.patch.dict(os.environ, {"CLAUDE_CONFIG_DIR": self.cfg}), \
                mock.patch("os.getcwd", return_value=self.proj):
            code, out = run([])
        return code, out, inp

    def test_menu_shows_preview_repairs_and_separate_actions(self):
        code, out, _ = self.menu(["s"])
        lines = out.splitlines()
        self.assertEqual(code, 0, out)
        self.assertEqual(lines[0], "Skills found: 35")
        self.assertIn("Report preview", out)
        self.assertLess(out.index("Report preview"), out.index("1  Repair unreadable"))
        self.assertIn("Claude model calls on your login", out)
        self.assertIn("U  Undo the last repair", out)
        self.assertIn("D  Done", out)
        self.assertIn("Nothing was changed. Report:", out)
        self.assertEqual(tree(self.tmp, skip=SKIP), self.h0)

    def test_menu_1_then_undo(self):
        code, out, inp = self.menu(["1", "u"])
        self.assertEqual(code, 0, out)
        self.assertEqual(inp.call_count, 2)
        self.assertIn("Broken skills fixed: 2", out)
        self.assertIn("Router: off", out)
        self.assertIn("U  Undo the repair", out)
        self.assertIn("Undone: restored 2 file(s)", out)
        self.assertEqual(tree(self.tmp, skip=SKIP), self.h0)

    def test_menu_1_then_done_then_undo_action(self):
        code, out, _ = self.menu(["1", "d"])
        self.assertEqual(code, 0)
        self.assertNotEqual(tree(self.tmp, skip=SKIP), self.h0)
        code, out, _ = self.menu(["u"])
        self.assertIn("Undone: restored 2 file(s)", out)
        self.assertEqual(tree(self.tmp, skip=SKIP), self.h0)

    def test_f7_menu_conflict_cancel_has_no_verification_failure_summary(self):
        code, _, _ = self.menu(["1", "d"])
        self.assertEqual(code, 0)
        repaired = tree(self.tmp)
        changed = [p for p in self.h0 if repaired.get(p) != self.h0[p]]
        self.assertTrue(changed)
        target = os.path.join(self.tmp, changed[0])
        write(target, 'Later invented hand edit.\n')
        before = tree(self.tmp)
        code, out, _ = self.menu(["u", "cancel"])
        self.assertEqual(code, 1, 'preserve existing cancelled-undo exit contract')
        self.assertEqual(out.strip().splitlines()[-1], 'Cancelled; no files changed.')
        self.assertNotIn('did NOT verify', out)
        self.assertEqual(tree(self.tmp), before)
        print('F7 PASS: terminal Undo conflict -> Cancel; only cancellation summary, all bytes preserved, exit 1 unchanged.')

    def test_f7_real_restore_failure_still_reports_verification_failure(self):
        self.assertEqual(tune._restore_line({'verified': False, 'mismatches': ['invented.md']}),
                         'Restore did NOT verify: invented.md')

    def test_menu_2_is_the_consent(self):
        with mock.patch("too_many_skills.expand.expand", return_value=({}, 4)) as ex, \
                mock.patch("too_many_skills.embed.available", return_value=False), \
                mock.patch("too_many_skills.embed.download") as dl:
            code, out, inp = self.menu(["2", "d"])
        self.assertEqual(code, 0, out)
        self.assertTrue(ex.called and dl.called)
        self.assertEqual(inp.call_count, 2)  # the choice, then Undo/Done: nothing else asked
        self.assertIn("Router: on", out)
        self.assertIn("Report: ", out)

    def test_no_arguments_without_terminal_prints_help(self):
        with mock.patch.object(sys.stdin, "isatty", return_value=False, create=True):
            code, out = run([])
        self.assertEqual(code, 0)
        self.assertIn("usage:", out)
        self.assertEqual(tree(self.tmp), self.h0)


if __name__ == "__main__":
    unittest.main()


class Repair2MenuContract(unittest.TestCase):
    def test_d12_command_never_invents_model_call_count(self):
        with open(os.path.join(ROOT, 'commands', 'optimize.md'), encoding='utf-8') as f:
            command = f.read()
        self.assertNotIn('N Claude calls', command)
        self.assertNotIn('about N', command)
        self.assertIn('Do not invent or estimate a numeric model-call count', command)

    def test_d16_terminal_and_plugin_use_repairs_then_undo_done_save(self):
        with open(os.path.join(ROOT, 'commands', 'optimize.md'), encoding='utf-8') as f:
            command = f.read()
        plugin = command.split('Step 2.')[1].split('Step 3.')[0]
        for text in [tune.MENU_TEXT, plugin]:
            self.assertLess(text.index('Repair unreadable'), text.index('Repair descriptions'))
            self.assertLess(text.index('Repair descriptions'), text.index('Undo the last repair'))
            self.assertLess(text.index('Undo the last repair'), text.index('Done - leave') if text == plugin else text.index('Done — leave'))
            self.assertLess(text.index('Done'), text.index('Save the report'))
            self.assertNotRegex(text, r'(?m)^\s*[3-9][. ]+.*(?:Undo|Done|Save)')
        with mock.patch('too_many_skills.tune._read', side_effect=['1', '2', 'u']):
            self.assertEqual(tune._pick('ud', 'Undo U / Done D: '), 'u')
        print('D12/D16 PASS: plugin has no invented count; repair 1/2 then lettered Undo/Done/Save; post-repair digits do not trigger Undo.')
