# tests/refinement-video-pipeline/test_job_scope_flags.py — Prevent reference-only receipts from asserting wider authority.
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
import integrity
import run


FLAGS = ('training_eligible', 'live_runtime_modified', 'animation_replacement_qualified')


class JobScopeFlagTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.source = root / 'source'
        self.source.write_bytes(b'synthetic source')
        self.reference = root / 'reference'
        self.reference.mkdir()
        integrity.write_json(self.reference / 'clip.json', {'training_eligible': False})
        integrity.write_json(self.reference / 'manifest.json', {
            'schema': 'frwf2.motion-reference.bundle.v1',
            'private_raw_reference_delete_no_later_than_utc': '2050-01-01T00:00:00Z',
            'source': {'sha256': integrity.digest(self.source)},
            'clips': [{'clip_path': 'clip.json'}],
        })
        self.baseline = root / 'baseline.json'
        integrity.write_json(self.baseline, {'revision': 'a' * 40})
        self.out = root / 'out'
        self.path = self.out / 'job.json'
        self.calls = []
        modules = {
            'video': SimpleNamespace(run_video=lambda s, r, p: self.stage(p)),
            'motion': SimpleNamespace(run_motion=lambda r, b, p, *a: self.stage(p)),
            'render': SimpleNamespace(run_review=lambda r, m, v, p, **k: self.stage(p)),
        }
        self.enterContext(patch.dict(sys.modules, modules))
        self.enterContext(patch.object(run, 'tool_versions', return_value={'fixture': True}))
        self.original = self.execute()
        self.calls.clear()

    def stage(self, path):
        self.calls.append(path.name)
        path.mkdir()
        integrity.write_json(path / 'result.json', {'fixture': True})
        return {'fixture': True}

    def execute(self, **options):
        return run.pipeline(self.source, self.reference, self.baseline, self.out, **options)

    def reject_verification(self, flag, value):
        integrity.write_json(self.path, {**self.original, flag: value})
        with patch.object(run, 'verify_inventory') as inspect:
            with self.assertRaisesRegex(ValueError, 'reference-only'):
                run.verify_job(self.out)
            inspect.assert_not_called()

    def test_training_eligibility_cannot_be_asserted(self):
        self.reject_verification('training_eligible', True)

    def test_runtime_modification_cannot_be_asserted(self):
        self.reject_verification('live_runtime_modified', True)

    def test_replacement_qualification_cannot_be_asserted(self):
        self.reject_verification('animation_replacement_qualified', True)

    def test_non_boolean_false_like_values_are_not_valid(self):
        for value in (0, None, 'false', [], {}):
            with self.subTest(value=value):
                self.reject_verification('training_eligible', value)

    def test_resume_refuses_contradictory_scope_before_reuse(self):
        integrity.write_json(self.path, {**self.original, 'training_eligible': True})
        before = self.path.read_bytes()
        with patch.object(run, 'verify_inventory', wraps=integrity.verify_inventory) as inspect:
            with self.assertRaisesRegex(ValueError, 'reference-only'):
                self.execute(resume=True)
            inspect.assert_not_called()
        self.assertEqual(self.path.read_bytes(), before)
        self.assertEqual(self.calls, [])
        self.assertFalse((self.out / '.running').exists())

    def test_legacy_receipt_without_scope_is_structural_only_not_resumable(self):
        legacy = {key: value for key, value in self.original.items() if key not in FLAGS}
        integrity.write_json(self.path, legacy)
        verified = run.verify_job(self.out)
        self.assertEqual(verified['verification_scope'], 'recorded_job_structure_and_stage_artifact_bytes')
        with self.assertRaisesRegex(ValueError, 'reference-only'):
            self.execute(resume=True)
        self.assertEqual(self.calls, [])
        self.assertEqual(integrity.load_json(self.path), legacy)

    def test_explicit_reference_only_receipt_verifies_and_resumes(self):
        self.assertTrue(all(self.original[flag] is False for flag in FLAGS))
        self.assertEqual(run.verify_job(self.out)['status'], 'verified')
        resumed = self.execute(resume=True)
        self.assertTrue(all(resumed[flag] is False for flag in FLAGS))
        self.assertEqual(self.calls, [])
