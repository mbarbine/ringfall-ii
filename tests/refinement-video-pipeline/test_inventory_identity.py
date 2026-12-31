# tests/refinement-video-pipeline/test_inventory_identity.py — Bind inventory byte counts and hashes to one inspected file.
import hashlib
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
from integrity import inventory


class InventoryIdentityTests(unittest.TestCase):
    def test_changed_size_after_inventory_inspection_is_rejected(self):
        self.check_change(lambda file: file.write_bytes(b'longer replacement'))

    def test_same_size_replacement_after_inventory_inspection_is_rejected(self):
        def replace(file):
            other = file.parent.parent / 'replacement'
            other.write_bytes(b'changed')
            other.replace(file)
        self.check_change(replace)

    def check_change(self, change):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / 'artifacts'; root.mkdir()
            file = root / 'sample'; file.write_bytes(b'fixture')
            real_lstat = Path.lstat
            changed = False
            def lstat(path, *args, **kwargs):
                nonlocal changed
                info = real_lstat(path, *args, **kwargs)
                if path == file and not changed:
                    changed = True
                    change(file)
                return info
            with patch.object(Path, 'lstat', lstat), self.assertRaises(ValueError):
                inventory(root)
            self.assertTrue(changed)

    def test_stable_file_metadata_matches_contents(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); data = b'fixture'
            (root / 'sample').write_bytes(data)
            self.assertEqual(inventory(root), {'sample': {
                'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}})


if __name__ == '__main__':
    unittest.main()
