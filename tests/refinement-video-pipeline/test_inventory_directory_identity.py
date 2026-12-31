# tests/refinement-video-pipeline/test_inventory_directory_identity.py — Detect directory substitutions and changing membership.
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
import integrity


class InventoryDirectoryIdentityTests(unittest.TestCase):
    def check_directory_substitution(self, nested):
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            root = workspace / 'artifacts'; root.mkdir()
            selected = root / 'child' if nested else root
            if nested:
                selected.mkdir()
            (selected / 'original').write_bytes(b'fixture')
            external = workspace / 'external'; external.mkdir()
            (external / 'foreign').write_bytes(b'synthetic external fixture')
            saved = workspace / 'saved'
            real_lstat = Path.lstat
            real_digest = integrity._digest
            replaced = False
            read_foreign = []

            def lstat(path, *args, **kwargs):
                nonlocal replaced
                info = real_lstat(path, *args, **kwargs)
                if path == selected and not replaced:
                    replaced = True
                    selected.rename(saved)
                    selected.symlink_to(external, target_is_directory=True)
                return info

            def digest(path, **kwargs):
                if path.name == 'foreign':
                    read_foreign.append(path)
                return real_digest(path, **kwargs)

            with patch.object(Path, 'lstat', lstat), patch.object(integrity, '_digest', digest):
                with self.assertRaisesRegex(ValueError, 'directory changed'):
                    integrity.inventory(root)
            self.assertTrue(replaced)
            self.assertEqual(read_foreign, [])

    def test_root_substitution_after_inspection_is_rejected(self):
        self.check_directory_substitution(False)

    def test_queued_child_substitution_after_inspection_is_rejected(self):
        self.check_directory_substitution(True)

    def test_new_member_after_enumeration_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'original').write_bytes(b'fixture')
            real_iterdir = Path.iterdir

            def iterdir(path):
                entries = list(real_iterdir(path))
                if path == root:
                    (root / 'new').write_bytes(b'new fixture')
                return iter(entries)

            with patch.object(Path, 'iterdir', iterdir):
                with self.assertRaisesRegex(ValueError, 'directory changed'):
                    integrity.inventory(root)

    def test_removed_member_after_hash_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); child = root / 'child'; child.mkdir()
            file = child / 'sample'; file.write_bytes(b'fixture')
            real_digest = integrity._digest

            def digest(path, **kwargs):
                result = real_digest(path, **kwargs)
                if path == file:
                    file.unlink()
                return result

            with patch.object(integrity, '_digest', digest):
                with self.assertRaisesRegex(ValueError, 'directory changed'):
                    integrity.inventory(root)

    def test_stable_nested_tree_and_empty_directory_are_supported(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); child = root / 'child'; child.mkdir()
            (child / 'empty').mkdir()
            (child / 'sample').write_bytes(b'fixture')
            (root / 'rootfile').write_bytes(b'x')
            receipt = integrity.inventory(root)
            self.assertEqual(list(receipt), ['child/sample', 'rootfile'])
            integrity.verify_inventory(root, receipt)


if __name__ == '__main__':
    unittest.main()
