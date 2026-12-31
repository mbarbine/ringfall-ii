# tests/refinement-video-pipeline/test_reference_expiry_during_verification.py — Stop reference verification at its original deadline.
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
import integrity


class ReferenceExpiryDuringVerificationTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        root = Path(temporary.name)
        self.reference = root / 'reference'
        self.reference.mkdir()
        self.source = root / 'source'
        self.source.write_bytes(b'synthetic source')
        self.deadline = datetime(2030, 1, 1, tzinfo=timezone.utc)
        self.now = self.deadline - timedelta(seconds=1)
        self.manifest = {
            'schema': 'frwf2.motion-reference.bundle.v1',
            'private_raw_reference_delete_no_later_than_utc': self.deadline.isoformat(),
            'source': {'sha256': integrity.digest(self.source)},
            'clips': [{'clip_path': name} for name in ('first.json', 'second.json')],
        }
        for item in self.manifest['clips']:
            integrity.write_json(self.reference / item['clip_path'], {'training_eligible': False})
        integrity.write_json(self.reference / 'manifest.json', self.manifest)
        (self.reference / 'SHA256SUMS').write_text(''.join(
            f"{integrity.digest(self.reference / item['clip_path'])}  {item['clip_path']}\n"
            for item in self.manifest['clips']), encoding='utf-8')

    def verify(self, expire_after=None):
        owner = self
        calls = []
        real_digest, real_load = integrity.digest, integrity.load_json

        class Clock(datetime):
            @classmethod
            def now(cls, tz=None):
                return owner.now.astimezone(tz) if tz else owner.now.replace(tzinfo=None)

        def observe(operation, original, path):
            result = original(path)
            event = (operation, path.name)
            calls.append(event)
            if event == expire_after:
                owner.now = owner.deadline
            return result

        with patch.object(integrity, 'datetime', Clock), \
                patch.object(integrity, 'digest', lambda path: observe('hash', real_digest, path)), \
                patch.object(integrity, 'load_json', lambda path: observe('parse', real_load, path)):
            if expire_after is None and self.now < self.deadline:
                self.assertEqual(integrity.verify_reference(self.reference, self.source), self.manifest)
            else:
                with self.assertRaisesRegex(ValueError, 'expired'):
                    integrity.verify_reference(self.reference, self.source)
        return calls

    def test_expiry_during_source_hash_prevents_clip_reads(self):
        self.assertEqual(self.verify(('hash', 'source')), [
            ('parse', 'manifest.json'), ('hash', 'source')])

    def test_expiry_during_clip_parse_prevents_next_clip(self):
        self.assertEqual(self.verify(('parse', 'first.json')), [
            ('parse', 'manifest.json'), ('hash', 'source'), ('parse', 'first.json')])

    def test_expiry_during_last_clip_prevents_checksum_hashes(self):
        self.assertEqual(self.verify(('parse', 'second.json')), [
            ('parse', 'manifest.json'), ('hash', 'source'),
            ('parse', 'first.json'), ('parse', 'second.json')])

    def test_expiry_during_checksum_hash_prevents_next_hash(self):
        self.assertEqual(self.verify(('hash', 'first.json'))[-1], ('hash', 'first.json'))

    def test_expiry_during_last_checksum_hash_prevents_success(self):
        self.assertEqual(self.verify(('hash', 'second.json'))[-1], ('hash', 'second.json'))

    def test_expired_at_entry_prevents_source_read(self):
        self.now = self.deadline
        self.assertEqual(self.verify(), [('parse', 'manifest.json')])

    def test_live_reference_preserves_deadline_and_checksums(self):
        self.assertEqual(self.verify(), [
            ('parse', 'manifest.json'), ('hash', 'source'), ('parse', 'first.json'),
            ('parse', 'second.json'), ('hash', 'first.json'), ('hash', 'second.json')])


if __name__ == '__main__':
    unittest.main()
