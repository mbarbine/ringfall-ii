# tests/refinement-video-pipeline/test_private_json.py — Private atomic job receipt regression tests.
import json
import os
from pathlib import Path
import stat
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
from integrity import write_json


class PrivateJsonTests(unittest.TestCase):
    def test_receipt_is_private_under_permissive_umask(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'job.json'
            old = os.umask(0)
            try:
                write_json(path, {'expires_at': 'fixture'})
            finally:
                os.umask(old)
            self.assertEqual(stat.S_IMODE(path.stat().st_mode), 0o600)

    def test_stale_partial_symlink_is_not_followed_or_moved(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); path = root / 'job.json'
            outside = root / 'unrelated'; outside.write_text('preserve')
            partial = root / 'job.json.partial'; partial.symlink_to(outside)
            write_json(path, {'expires_at': 'fixture'})
            self.assertEqual(outside.read_text(), 'preserve')
            self.assertTrue(partial.is_symlink())
            self.assertFalse(path.is_symlink())
            self.assertEqual(json.loads(path.read_text()), {'expires_at': 'fixture'})

    def test_failed_serialization_keeps_previous_receipt_and_no_residue(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); path = root / 'job.json'
            write_json(path, {'expires_at': 'original'})
            with self.assertRaises(ValueError):
                write_json(path, {'private': 'fixture', 'invalid': float('nan')})
            self.assertEqual(json.loads(path.read_text()), {'expires_at': 'original'})
            self.assertEqual(list(root.iterdir()), [path])

    def test_replaces_receipt_without_changing_json_format_or_expiry(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); path = root / 'job.json'
            write_json(path, {'expires_at': 'original', 'state': 'running'})
            value = {'expires_at': 'original', 'state': 'passed'}
            write_json(path, value)
            self.assertEqual(path.read_text(), json.dumps(value, indent=2) + '\n')
            self.assertEqual(list(root.iterdir()), [path])

    def test_replace_failure_removes_only_its_own_temporary_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); path = root / 'job.json'; path.mkdir()
            stale = root / 'job.json.partial'; stale.write_text('preserve')
            with self.assertRaises(OSError):
                write_json(path, {'private': 'fixture'})
            self.assertEqual(stale.read_text(), 'preserve')
            self.assertEqual(set(root.iterdir()), {path, stale})


if __name__ == '__main__':
    unittest.main()
