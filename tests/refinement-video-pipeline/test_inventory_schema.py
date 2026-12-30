# tests/refinement-video-pipeline/test_inventory_schema.py — Verify exact byte-count and digest receipt types.
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
from integrity import inventory, load_json, verify_inventory


class InventorySchemaTests(unittest.TestCase):
    def test_boolean_byte_counts_cannot_pass_as_integers(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'one').write_bytes(b'x')
            (root / 'zero').write_bytes(b'')
            receipt = inventory(root)
            for name, value in [('one', True), ('zero', False)]:
                with self.subTest(name=name):
                    invalid = json.loads(json.dumps(receipt))
                    invalid[name]['bytes'] = value
                    with self.assertRaises(ValueError):
                        verify_inventory(root, invalid)

    def test_integral_float_byte_counts_cannot_pass_as_integers(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'sample').write_bytes(b'fixture')
            receipt = inventory(root)
            receipt['sample']['bytes'] = 7.0
            with self.assertRaises(ValueError):
                verify_inventory(root, receipt)

    def test_invalid_digest_or_extra_metadata_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'sample').write_bytes(b'fixture')
            receipt = inventory(root)
            for change in [{'sha256': None}, {'sha256': 'a' * 63},
                           {'sha256': 'z' * 64}, {'extra': True}, {'bytes': -1}]:
                with self.subTest(change=change), self.assertRaises(ValueError):
                    verify_inventory(root, {'sample': {**receipt['sample'], **change}})

    def test_exact_json_round_trip_including_empty_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / 'artifacts'; root.mkdir()
            (root / 'zero').write_bytes(b'')
            (root / 'one').write_bytes(b'x')
            receipt = root.parent / 'receipt.json'
            receipt.write_text(json.dumps(inventory(root)), encoding='utf-8')
            verify_inventory(root, load_json(receipt))


if __name__ == '__main__':
    unittest.main()
