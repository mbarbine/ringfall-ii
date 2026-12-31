# tests/refinement-video-pipeline/test_job_expiry_clock.py — Preserve elapsed private evidence deadlines across wall-clock corrections.
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
import integrity
import run


class JobExpiryClockTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.source = root / 'source'; self.source.write_bytes(b'synthetic source')
        self.reference = root / 'reference'; self.reference.mkdir()
        self.baseline = root / 'baseline.json'
        self.out = root / 'out'
        self.deadline = datetime(2050, 1, 1, tzinfo=timezone.utc)
        self.wall = self.deadline - timedelta(seconds=10)
        self.tick = 100_000_000_000
        integrity.write_json(self.baseline, {'revision': 'a' * 40})
        integrity.write_json(self.reference / 'clip.json', {'training_eligible': False})
        integrity.write_json(self.reference / 'manifest.json', {
            'schema': 'frwf2.motion-reference.bundle.v1',
            'private_raw_reference_delete_no_later_than_utc': self.deadline.isoformat(),
            'source': {'sha256': integrity.digest(self.source)},
            'clips': [{'clip_path': 'clip.json'}],
        })
        self.actions = []
        self.updates = {}
        owner = self

        class Clock(datetime):
            @classmethod
            def now(cls, tz=None):
                return owner.wall.astimezone(tz) if tz else owner.wall.replace(tzinfo=None)

        for patcher in (patch.object(integrity, 'datetime', Clock),
                        patch.object(integrity, 'monotonic_ns', lambda: self.tick),
                        patch.object(run, 'tool_versions', return_value={'fixture': True}),
                        patch.dict(sys.modules, {
                            'video': SimpleNamespace(run_video=lambda s, r, p: self.action(p)),
                            'motion': SimpleNamespace(run_motion=lambda r, b, p, *a: self.action(p)),
                            'render': SimpleNamespace(run_review=lambda r, m, v, p, **k: self.action(p)),
                        })):
            patcher.start()
            self.addCleanup(patcher.stop)

    def advance(self, elapsed, wall_offset):
        self.tick += int(elapsed * 1_000_000_000)
        self.wall = self.deadline + timedelta(seconds=wall_offset)

    def action(self, path):
        self.actions.append(path.name)
        path.mkdir()
        integrity.write_json(path / 'result.json', {'fixture': True})
        if path.name in self.updates:
            self.advance(*self.updates[path.name])
        return {'fixture': True}

    def execute(self, **kwargs):
        return run.pipeline(self.source, self.reference, self.baseline, self.out, **kwargs)

    def test_elapsed_expiry_after_action_blocks_next_stage(self):
        self.updates = {'video': (10, -100)}
        with self.assertRaisesRegex(ValueError, 'expired'):
            self.execute()
        self.assertEqual(self.actions, ['video'])
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['stages']['video']['status'], 'failed')
        self.assertNotIn('completed_at', receipt)

    def test_forward_wall_correction_is_not_undone_by_rollback(self):
        self.updates = {'video': (1, -2), 'motion': (2, -100)}
        with self.assertRaisesRegex(ValueError, 'expired'):
            self.execute()
        self.assertEqual(self.actions, ['video', 'motion'])

    def test_reference_clock_observations_carry_into_pipeline(self):
        original_digest, original_load = integrity.digest, integrity.load_json

        def digest(path):
            value = original_digest(path)
            if path == self.source:
                self.advance(1, -2)
            return value

        def load(path):
            value = original_load(path)
            if path == self.reference / 'clip.json':
                self.advance(1, -100)
            return value

        self.updates = {'video': (1, -100)}
        with patch.object(integrity, 'digest', digest), \
                patch.object(integrity, 'load_json', load), \
                self.assertRaisesRegex(ValueError, 'expired'):
            self.execute()
        self.assertEqual(self.actions, ['video'])

    def test_resumed_verification_cannot_publish_reuse_after_elapsed_expiry(self):
        self.execute()
        self.actions.clear()
        original = integrity.verify_inventory

        def verify(path, entries):
            result = original(path, entries)
            self.advance(10, -100)
            return result

        with patch.object(run, 'verify_inventory', verify), self.assertRaisesRegex(ValueError, 'expired'):
            self.execute(resume=True)
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(self.actions, [])
        self.assertNotIn('last_access', receipt['stages']['video'])
        self.assertNotIn('last_resumed_at', receipt)

    def test_verification_rejects_expiry_after_wall_rollback(self):
        self.execute()
        visited = []
        original = integrity.verify_inventory

        def verify(path, entries):
            visited.append(path.name)
            result = original(path, entries)
            self.advance(10, -100)
            return result

        with patch.object(run, 'verify_inventory', verify), self.assertRaisesRegex(ValueError, 'expired'):
            run.verify_job(self.out)
        self.assertEqual(visited, ['video'])

    def test_live_elapsed_budget_preserves_original_deadline(self):
        self.updates = {'video': (3, -100), 'review': (6, -200)}
        result = self.execute()
        self.assertEqual(result['status'], 'complete')
        self.assertEqual(result['expires_at'], self.deadline.isoformat())
        self.assertEqual(self.actions, ['video', 'motion', 'review'])


if __name__ == '__main__':
    unittest.main()
