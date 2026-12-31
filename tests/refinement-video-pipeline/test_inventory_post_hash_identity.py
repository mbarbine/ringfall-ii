# tests/refinement-video-pipeline/test_inventory_post_hash_identity.py — Reject observed post-hash file changes.
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
import integrity


class InventoryPostHashIdentityTests(unittest.TestCase):
    def test_post_hash_same_size_mutation(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            file = root / 'sample'
            file.write_bytes(b'old')
            original = integrity._digest

            def digest(path, **kwargs):
                result = original(path, **kwargs)
                path.write_bytes(b'new')
                return result

            with patch.object(integrity, '_digest', digest):
                with self.assertRaisesRegex(ValueError, 'file changed after hashing'):
                    integrity.inventory(root)

    def test_later_digest_mutates_previously_hashed_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name in ('first', 'second'):
                (root / name).write_bytes(b'old')
            original = integrity._digest
            visited = []

            def digest(path, **kwargs):
                result = original(path, **kwargs)
                if visited:
                    visited[0].write_bytes(b'longer replacement')
                visited.append(path)
                return result

            with patch.object(integrity, '_digest', digest):
                with self.assertRaisesRegex(ValueError, 'file changed after hashing'):
                    integrity.inventory(root)
            self.assertEqual(len(visited), 2)

    def test_cached_verification_rejects_post_hash_mutation(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            file = root / 'sample'
            file.write_bytes(b'old')
            receipt = integrity.inventory(root)
            original = integrity._digest

            def digest(path, **kwargs):
                result = original(path, **kwargs)
                path.write_bytes(b'changed')
                return result

            with patch.object(integrity, '_digest', digest):
                with self.assertRaisesRegex(ValueError, 'file changed after hashing'):
                    integrity.verify_inventory(root, receipt)


if __name__ == '__main__':
    unittest.main()
