# tests/refinement-video-pipeline/test_job_qualification_scope.py — Reject unsupported qualification assertions in reference-only receipts.
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
import integrity
import run


class QualificationScopeTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.out = Path(temp.name)
        self.path = self.out / 'job.json'
        expiry = '2050-01-01T00:00:00Z'
        inputs = dict(source_sha256='a'*64, reference_files={}, baseline_sha256='b'*64,
                      code={}, expires_at=expiry, render_media=False, profiles=None,
                      support_hints=None, native_manifest_sha256=None)
        stages = {}
        for name in ('video', 'motion', 'review'):
            directory = self.out / name
            directory.mkdir()
            (directory / 'artifact').write_bytes(b'synthetic')
            stages[name] = {'status': 'complete', 'artifacts': integrity.inventory(directory)}
        self.qualification = dict(image_measurement='complete', motion_candidate_timeline='complete',
                                  source_movement_fidelity='not-established', native_authority_fixture='not-run',
                                  native_rendered_retargeting='not-run', live_animation_replacement='not-qualified',
                                  browser_media_playback='not-run', physical_deletion_service='not-installed')
        self.job = dict(schema=run.SCHEMA, inputs=inputs, input_fingerprint=run.fingerprint(inputs),
                        expires_at=expiry, status='complete', stages=stages, training_eligible=False,
                        live_runtime_modified=False, animation_replacement_qualified=False,
                        qualification=self.qualification)

    def reject(self, qualification):
        integrity.write_json(self.path, {**self.job, 'qualification': qualification})
        with patch.object(run, 'verify_inventory') as inspect:
            with self.assertRaisesRegex(ValueError, 'qualification'):
                run.verify_job(self.out)
            inspect.assert_not_called()
        with self.assertRaisesRegex(ValueError, 'qualification'):
            run.validate_job_receipt({**self.job, 'qualification': qualification})

    def test_false_qualification_claims(self):
        for field, value in (
            ('source_movement_fidelity', 'established'),
            ('native_authority_fixture', 'passed'),
            ('native_rendered_retargeting', 'passed'),
            ('live_animation_replacement', 'qualified'),
            ('browser_media_playback', 'passed'),
            ('physical_deletion_service', 'installed'),
        ):
            with self.subTest(field=field):
                self.reject({**self.qualification, field: value})

    def test_invalid_qualification_shape(self):
        for value in (None, True, [], 'passed', {}, {**self.qualification, 'consent_verified': True}):
            with self.subTest(value=value):
                self.reject(value)

    def test_exact_reference_only_qualification_and_legacy_receipt(self):
        integrity.write_json(self.path, self.job)
        self.assertEqual(run.verify_job(self.out)['status'], 'verified')
        legacy = {k: v for k, v in self.job.items() if k != 'qualification'}
        integrity.write_json(self.path, legacy)
        self.assertEqual(run.verify_job(self.out)['verification_scope'],
                         'recorded_job_structure_and_stage_artifact_bytes')

    def test_native_fixture_is_not_native_gameplay_qualification(self):
        inputs = {**self.job['inputs'], 'native_manifest_sha256': 'c'*64}
        stages = {**self.job['stages']}
        for name in ('native', 'comparison'):
            directory = self.out / name
            directory.mkdir()
            (directory / 'artifact').write_bytes(b'synthetic')
            stages[name] = {'status': 'complete', 'artifacts': integrity.inventory(directory)}
        job = {**self.job, 'inputs': inputs, 'input_fingerprint': run.fingerprint(inputs), 'stages': stages,
               'qualification': {**self.qualification, 'native_authority_fixture': 'passed'}}
        integrity.write_json(self.path, job)
        self.assertEqual(run.verify_job(self.out)['status'], 'verified')
        integrity.write_json(self.path, {**job, 'qualification': {**job['qualification'],
                                                                  'native_rendered_retargeting': 'passed'}})
        with self.assertRaisesRegex(ValueError, 'qualification'):
            run.verify_job(self.out)
