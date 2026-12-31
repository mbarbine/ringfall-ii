# tests/refinement-video-pipeline/test_reference_read_identity.py — Reject stale reference verification results.
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
import integrity


class ReferenceReadIdentityTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        root = Path(temporary.name)
        self.reference = root / 'reference'
        self.reference.mkdir()
        self.source = root / 'source'
        self.source.write_bytes(b'synthetic source')
        self.clip = self.reference / 'clip.json'
        self.clip.write_text('{"training_eligible":false}')
        self.manifest = self.reference / 'manifest.json'
        integrity.write_json(self.manifest, {
            'schema': 'frwf2.motion-reference.bundle.v1',
            'private_raw_reference_delete_no_later_than_utc': (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat(),
            'source': {'sha256': integrity.digest(self.source)},
            'clips': [{'clip_path': 'clip.json'}],
        })
        self.sums = self.reference / 'SHA256SUMS'

    def after_read(self, method, target, mutation):
        original = getattr(integrity, method)
        def read(path):
            result = original(path)
            if path == target:
                mutation()
            return result
        with patch.object(integrity, method, read):
            with self.assertRaisesRegex(ValueError, 'changed during verification'):
                integrity.verify_reference(self.reference, self.source)

    def write_sums(self):
        self.sums.write_text(f'{integrity.digest(self.clip)}  clip.json\n')

    def test_manifest_replaced_after_parse(self):
        self.after_read('load_json', self.manifest, lambda: self.manifest.write_text('{}'))

    def test_source_changed_after_hash(self):
        self.after_read('digest', self.source, lambda: self.source.write_bytes(b'changed source'))

    def test_clip_changed_after_parse_without_checksums(self):
        self.after_read('load_json', self.clip, lambda: self.clip.write_text('{"training_eligible":true}'))

    def test_clip_changed_with_matching_new_checksum(self):
        self.write_sums()
        def mutate():
            self.clip.write_text('{"training_eligible":true}')
            self.write_sums()
        self.after_read('load_json', self.clip, mutate)

    def test_checksum_list_changed_after_read(self):
        self.write_sums()
        self.after_read('digest', self.clip, lambda: self.sums.write_text(''))

    def test_stable_reference_with_checksums(self):
        self.write_sums()
        self.assertEqual(integrity.verify_reference(self.reference, self.source), integrity.load_json(self.manifest))


if __name__ == '__main__':
    unittest.main()
