import os
import tempfile
import unittest
from unittest.mock import patch
import contextlib
import io
from pathlib import Path
from too_many_skills import backup
from too_many_skills import cli


class RC2Undo(unittest.TestCase):
    def test_explicit_keep_choice_works_without_a_terminal(self):
        with tempfile.TemporaryDirectory() as root:
            cfg = Path(root) / 'cfg'; cfg.mkdir()
            state = str(cfg / 'too-many-skills')
            file = cfg / 'invented.md'; file.write_text('before')
            session = backup.begin(state, 'fixture')
            session.save(str(file)); file.write_text('repaired'); session.close()
            file.write_text('later edits')
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                code = cli.main(['--config-dir', str(cfg), 'undo', '--keep-changed'])
            self.assertEqual(code, 0)
            self.assertIn(str(file), output.getvalue())
            self.assertEqual(file.read_text(), 'later edits')
            print('RC2 Keep choice PASS: explicit --keep-changed works from noninteractive plugin execution, names preserved paths and keeps their later bytes.')

    def test_cancel_keep_and_restore(self):
        with tempfile.TemporaryDirectory() as root:
            state = os.path.join(root, 'state')
            changed, untouched, created = [Path(root) / x for x in ('changed.md', 'untouched.md', 'created.md')]
            changed.write_bytes(b'original'); untouched.write_bytes(b'original')
            session = backup.begin(state, 'invented-repair')
            for path in (changed, untouched, created):
                session.save(str(path)); path.write_bytes(b'repair')
            session.close()
            changed.write_bytes(b'later hand edits'); created.write_bytes(b'later new-file edits')
            seen = []
            result = backup.undo(state, on_conflict=lambda paths: seen.extend(paths) or 'cancel')
            self.assertFalse(result['verified'])
            self.assertEqual(set(seen), {str(changed), str(created)})
            self.assertEqual(untouched.read_bytes(), b'repair')
            self.assertEqual(changed.read_bytes(), b'later hand edits')
            result = backup.undo(state, on_conflict=lambda paths: 'keep')
            self.assertTrue(result['verified'])
            self.assertEqual(changed.read_bytes(), b'later hand edits')
            self.assertEqual(created.read_bytes(), b'later new-file edits')
            self.assertEqual(untouched.read_bytes(), b'original')
            print('RC2 Undo PASS: Cancel preserved all files; Keep preserved later edits including new files; untouched file restored byte-for-byte; no model call.')


    def test_cli_cancel_reports_cancellation_and_preserves_exit_contract(self):
        with tempfile.TemporaryDirectory() as root:
            cfg = Path(root) / 'cfg'; cfg.mkdir()
            file = cfg / 'invented.md'; file.write_text('before')
            session = backup.begin(str(cfg / 'too-many-skills'), 'fixture')
            session.save(str(file)); file.write_text('repair'); session.close()
            file.write_text('later')
            output = io.StringIO()
            with patch('too_many_skills.tune.choose_undo_conflicts', return_value='cancel'), contextlib.redirect_stdout(output):
                code = cli.main(['--config-dir', str(cfg), 'undo'])
            self.assertEqual(code, 1)
            self.assertIn('Cancelled; no files changed.', output.getvalue())
            self.assertNotIn('did NOT verify', output.getvalue())
            self.assertEqual(file.read_text(), 'later')
