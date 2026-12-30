# tests/refinement-video-pipeline/test_inventory_boundary.py — Fail closed on incomplete private artifact inventories.
import os
from pathlib import Path
import socket
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
from integrity import inventory, verify_inventory


class InventoryBoundaryTests(unittest.TestCase):
    def test_missing_and_regular_file_roots_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            file = root / 'receipt.json'; file.write_text('{}')
            for invalid in (root / 'missing', file):
                with self.subTest(path=invalid.name), self.assertRaises(ValueError):
                    inventory(invalid)

    def test_linked_root_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); actual = root / 'actual'; actual.mkdir()
            (actual / 'sample').write_text('fixture')
            link = root / 'link'; link.symlink_to(actual, target_is_directory=True)
            with self.assertRaises(ValueError):
                inventory(link)

    def test_unrecorded_fifo_is_rejected_on_verification(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); (root / 'sample').write_text('fixture')
            receipt = inventory(root)
            os.mkfifo(root / 'unrecorded')
            with self.assertRaises(ValueError):
                verify_inventory(root, receipt)

    def test_unrecorded_socket_is_rejected_even_if_excluded(self):
        with tempfile.TemporaryDirectory() as tmp, socket.socket(socket.AF_UNIX) as sock:
            root = Path(tmp); endpoint = root / 'endpoint'; sock.bind(str(endpoint))
            with self.assertRaises(ValueError):
                inventory(root, exclude={'endpoint'})

    def test_unreadable_subtree_is_not_silently_omitted(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); blocked = root / 'blocked'; blocked.mkdir()
            (blocked / 'sample').write_text('fixture')
            # Path.iterdir uses listdir on Python 3.12 and scandir on newer
            # interpreters. Inject the same failure at the shared boundary.
            scan = Path.iterdir
            def guarded(path):
                if path == blocked:
                    raise PermissionError('synthetic denied subtree')
                return scan(path)
            with patch.object(Path, 'iterdir', guarded), self.assertRaises(ValueError) as caught:
                inventory(root)
            self.assertIsInstance(caught.exception.__cause__, PermissionError)

    def test_regular_nested_artifacts_and_exclusion_are_unchanged(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); (root / 'sub').mkdir(); (root / 'sub' / 'empty').mkdir()
            (root / 'sub' / 'sample').write_bytes(b'fixture')
            (root / 'ignored').write_text('fixture')
            receipt = inventory(root, exclude={'ignored'})
            self.assertEqual(list(receipt), ['sub/sample'])
            self.assertEqual(receipt['sub/sample']['bytes'], 7)
            (root / 'ignored').unlink()
            verify_inventory(root, receipt)


if __name__ == '__main__':
    unittest.main()
