# tests/refinement-video-pipeline/test_baseline_catalog_integrity.py
"""Sizing evidence is unambiguous, numeric, and bound to the original bytes."""
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools' / 'refinement-video'))
from baseline import from_catalog


REVISION = 'a' * 40


def catalogue():
    physics = dict(standingHeightM=1.91, shoulderWidthM=0.57, hipWidthM=0.39,
                   reachM=2.02, armLength=1.07, legLength=1, torsoLength=1.04)
    return {'roster': [{'id': key, 'name': key.title(), 'physics': dict(physics)}
                       for key in ('chad', 'dale')]}


class CatalogueIntegrity(unittest.TestCase):
    def parse(self, raw):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'catalog.json'
            path.write_bytes(raw)
            return from_catalog(path, REVISION)

    def test_valid_bytes_and_original_provenance(self):
        data = catalogue()
        raw = (json.dumps(data, indent=2) + '\n').encode()
        receipt = self.parse(raw)
        self.assertEqual(receipt['roster'], data['roster'])
        self.assertEqual(receipt['revision'], REVISION)
        self.assertEqual(receipt['catalog_sha256'], hashlib.sha256(raw).hexdigest())
        self.assertEqual(receipt['catalog_blob'], hashlib.sha1(
            b'blob ' + str(len(raw)).encode() + b'\0' + raw).hexdigest())
        self.assertIn('caller supplied', receipt['revision_attestation'])

    def test_boolean_is_not_a_physical_dimension(self):
        data = catalogue()
        data['roster'][0]['physics']['standingHeightM'] = True
        with self.assertRaises(ValueError):
            self.parse(json.dumps(data).encode())

    def test_duplicate_dimension_key_is_ambiguous(self):
        raw = json.dumps(catalogue()).replace('"standingHeightM": 1.91',
            '"standingHeightM": 1.0, "standingHeightM": 1.91', 1).encode()
        with self.assertRaises(ValueError):
            self.parse(raw)

    def test_duplicate_root_key_is_ambiguous(self):
        raw = json.dumps(catalogue()).replace('{"roster":', '{"roster": [], "roster":', 1).encode()
        with self.assertRaises(ValueError):
            self.parse(raw)

    def test_nonfinite_unvalidated_physics_metadata(self):
        data = catalogue()
        data['roster'][0]['physics']['optional'] = float('nan')
        with self.assertRaises(ValueError):
            self.parse(json.dumps(data).encode())

    def test_overflowing_json_number(self):
        raw = json.dumps(catalogue()).replace('"armLength": 1.07', '"armLength": 1e999', 1).encode()
        with self.assertRaises(ValueError):
            self.parse(raw)

    def test_invalid_scale_factors(self):
        for field in ('armLength', 'legLength', 'torsoLength'):
            for value in (False, 0, -1, '1.0', None):
                with self.subTest(field=field, value=value):
                    data = catalogue()
                    data['roster'][0]['physics'][field] = value
                    with self.assertRaises(ValueError):
                        self.parse(json.dumps(data).encode())

    def test_missing_required_dimension(self):
        data = catalogue()
        del data['roster'][0]['physics']['reachM']
        with self.assertRaises(ValueError):
            self.parse(json.dumps(data).encode())

    def test_optional_scale_omission_is_preserved(self):
        data = catalogue()
        del data['roster'][0]['physics']['armLength']
        self.assertEqual(self.parse(json.dumps(data).encode())['roster'], data['roster'])

    def test_oversized_dimension_is_rejected_as_invalid(self):
        data = catalogue()
        data['roster'][0]['physics']['standingHeightM'] = 10 ** 400
        with self.assertRaises(ValueError):
            self.parse(json.dumps(data).encode())


if __name__ == '__main__':
    unittest.main()
