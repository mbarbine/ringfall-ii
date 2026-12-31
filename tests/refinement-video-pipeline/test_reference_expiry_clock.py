# tests/refinement-video-pipeline/test_reference_expiry_clock.py — Preserve elapsed expiry across wall-clock corrections.
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
import integrity


class ReferenceExpiryClockTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.reference = root / 'reference'
        self.reference.mkdir()
        self.source = root / 'source'
        self.source.write_bytes(b'synthetic source')
        self.deadline = datetime(2030, 1, 1, tzinfo=timezone.utc)
        self.wall = self.deadline - timedelta(seconds=10)
        self.tick = 100_000_000_000
        self.manifest = {
            'schema': 'frwf2.motion-reference.bundle.v1',
            'private_raw_reference_delete_no_later_than_utc': self.deadline.isoformat(),
            'source': {'sha256': integrity.digest(self.source)},
            'clips': [{'clip_path': name} for name in ('first.json', 'second.json')],
        }
        for item in self.manifest['clips']:
            integrity.write_json(self.reference / item['clip_path'], {'training_eligible': False})
        integrity.write_json(self.reference / 'manifest.json', self.manifest)
        self.events = []

    def verify(self, updates, *, expires=True):
        owner = self
        real_load, real_digest = integrity.load_json, integrity.digest

        class Clock(datetime):
            @classmethod
            def now(cls, tz=None):
                return owner.wall.astimezone(tz) if tz else owner.wall.replace(tzinfo=None)

        def observe(operation, original, path):
            value = original(path)
            event = (operation, path.name)
            self.events.append(event)
            if event in updates:
                seconds, wall = updates[event]
                self.tick += int(seconds * 1_000_000_000)
                self.wall = self.deadline + timedelta(seconds=wall)
            return value

        # create=True keeps the exact baseline testable before the clock is added.
        with patch.object(integrity, 'datetime', Clock), \
                patch.object(integrity, 'monotonic_ns', lambda: self.tick, create=True), \
                patch.object(integrity, 'load_json', lambda path: observe('parse', real_load, path)), \
                patch.object(integrity, 'digest', lambda path: observe('hash', real_digest, path)):
            if expires:
                with self.assertRaisesRegex(ValueError, 'expired'):
                    integrity.verify_reference(self.reference, self.source)
            else:
                self.assertEqual(integrity.verify_reference(self.reference, self.source), self.manifest)

    def test_manifest_read_crosses_deadline_during_wall_rollback(self):
        self.verify({('parse', 'manifest.json'): (10, -100)})
        self.assertEqual(self.events, [('parse', 'manifest.json')])

    def test_source_hash_crosses_deadline_during_wall_rollback(self):
        self.verify({('hash', 'source'): (10, -100)})
        self.assertEqual(self.events[-1], ('hash', 'source'))

    def test_forward_correction_cannot_be_undone_by_later_rollback(self):
        self.verify({('hash', 'source'): (1, -2), ('parse', 'first.json'): (2, -100)})
        self.assertEqual(self.events[-1], ('parse', 'first.json'))

    def test_final_parse_crosses_deadline_during_rollback(self):
        self.verify({('parse', 'first.json'): (4, -100), ('parse', 'second.json'): (6, -200)})
        self.assertEqual(self.events[-1], ('parse', 'second.json'))

    def test_elapsed_budget_remaining_preserves_live_reference(self):
        self.verify({('hash', 'source'): (3, -100), ('parse', 'second.json'): (6, -200)}, expires=False)
        self.assertEqual(self.events[-1], ('parse', 'second.json'))


if __name__ == '__main__':
    unittest.main()
