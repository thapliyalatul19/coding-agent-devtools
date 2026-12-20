import hashlib
import json
import os
import shutil
import tempfile
import unittest

from too_many_skills import backup, optimize, skills

HERE = os.path.dirname(os.path.abspath(__file__))
ESTATE = os.path.join(HERE, "fixtures", "estate40")


def rb(p):
    with open(p, "rb") as f:
        return f.read()


def wb(p, data):
    with open(p, "wb") as f:
        f.write(data)


def tree_state(root):
    files, dirs = {}, set()
    for d, ds, fs in os.walk(root):
        for x in ds:
            dirs.add(os.path.relpath(os.path.join(d, x), root))
        for f in fs:
            p = os.path.join(d, f)
            with open(p, "rb") as fh:
                files[os.path.relpath(p, root)] = hashlib.sha256(fh.read()).hexdigest()
    return files, dirs


class BackupUndo(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.tree = os.path.join(self.tmp, "cfg")
        shutil.copytree(ESTATE, os.path.join(self.tree, "skills"))
        with open(os.path.join(self.tree, "settings.json"), "w", encoding="utf-8", newline="") as f:
            f.write('{\r\n  "theme": "dark",\r\n  "n": 1\r\n}\r\n')
        self.state = os.path.join(self.tmp, "state")

    def test_full_cycle(self):
        orig_files, orig_dirs = tree_state(self.tree)
        sk = skills.load_dir(os.path.join(self.tree, "skills", "user"), "user")
        s1 = backup.begin(self.state, "optimize")
        self.assertEqual(optimize.apply(optimize.propose(sk), s1), 9)
        s1.close()
        mid_files, _ = tree_state(self.tree)
        self.assertNotEqual(mid_files, orig_files)

        s2 = backup.begin(self.state, "extra")
        newp = os.path.join(self.tree, "skills", "brand-new", "deep", "SKILL.md")
        s2.save(newp)
        os.makedirs(os.path.dirname(newp))
        with open(newp, "w") as f:
            f.write("---\nname: x\n---\n")
        sp = os.path.join(self.tree, "settings.json")
        s2.save(sp)
        s2.save(sp)  # idempotent
        with open(sp, "w") as f:
            json.dump({"theme": "light"}, f)
        s2.close()

        ids = [x["id"] for x in backup.list_sessions(self.state)]
        self.assertEqual(ids, [s2.id, s1.id])

        res = backup.undo(self.state)
        self.assertTrue(res["verified"])
        self.assertEqual(res["mismatches"], [])
        self.assertEqual(res["deleted"], 1)
        self.assertEqual(res["restored"], 10)  # settings.json + 9 skill files
        files, dirs = tree_state(self.tree)
        self.assertEqual(files, orig_files)
        self.assertEqual(dirs, orig_dirs)

        again = backup.undo(self.state)
        self.assertEqual((again["restored"], again["deleted"]), (0, 0))
        self.assertEqual(tree_state(self.tree), (orig_files, orig_dirs))
        self.assertEqual(backup.list_sessions(self.state), [])
        self.assertTrue(os.path.isdir(os.path.join(self.state, "backups", "_undone", s1.id)))

    def test_undo_single_session(self):
        sp = os.path.join(self.tree, "settings.json")
        before = rb(sp)
        a = backup.begin(self.state, "a")
        a.save(sp)
        wb(sp, b"one")
        a.close()
        b = backup.begin(self.state, "b")
        b.save(sp)
        wb(sp, b"two")
        b.close()
        backup.undo(self.state, b.id)
        self.assertEqual(rb(sp), b"one")
        backup.undo(self.state, a.id)
        self.assertEqual(rb(sp), before)

    def test_unclosed_session_refuses_unverified_overwrite_and_keeps_recovery(self):
        sp = os.path.join(self.tree, "settings.json")
        before = rb(sp)
        s = backup.begin(self.state, "crash")
        s.save(sp)
        wb(sp, b"half written")
        res = backup.undo(self.state)  # never closed
        self.assertFalse(res["verified"])
        self.assertEqual(res["mismatches"], [sp])
        self.assertEqual(rb(sp), b"half written")
        self.assertEqual(rb(os.path.join(s.root, "f0000.bin")), before)


if __name__ == "__main__":
    unittest.main()
