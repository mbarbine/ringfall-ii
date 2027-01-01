# tests/refinement-video-pipeline/test_stage_expiry_boundary.py — Enforce the original deadline at stage boundaries.
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
import shutil
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
import integrity
import run


class StageExpiryTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.source = root / 'source'; self.source.write_bytes(b'synthetic source')
        self.reference = root / 'reference'; self.reference.mkdir()
        self.baseline = root / 'baseline.json'
        self.out = root / 'out'
        self.deadline = datetime(2050, 1, 1, tzinfo=timezone.utc)
        self.now = self.deadline - timedelta(seconds=1)
        integrity.write_json(self.baseline, {'revision': 'a' * 40})
        integrity.write_json(self.reference / 'clip.json', {'training_eligible': False})
        integrity.write_json(self.reference / 'manifest.json', {
            'schema': 'frwf2.motion-reference.bundle.v1',
            'private_raw_reference_delete_no_later_than_utc': self.deadline.isoformat(),
            'source': {'sha256': integrity.digest(self.source)},
            'clips': [{'clip_path': 'clip.json'}],
        })
        self.actions = []
        self.activate(patch.object(run, 'require_live', lambda deadline, *, now=None: integrity.require_live(deadline, now=max(self.now, now) if now is not None else self.now)))
        self.activate(patch.object(run, 'tool_versions', return_value={'fixture': True}))
        self.activate(patch.dict(sys.modules, {
            'video': SimpleNamespace(run_video=lambda s, r, p: self.action(p)),
            'motion': SimpleNamespace(run_motion=lambda r, b, p, *a: self.action(p)),
            'render': SimpleNamespace(run_review=lambda r, m, v, p, **k: self.action(p)),
        }))

    def activate(self, patcher):
        patcher.start()
        self.addCleanup(patcher.stop)

    def action(self, path):
        self.actions.append(path.name)
        path.mkdir()
        integrity.write_json(path / 'result.json', {'fixture': True})
        return {'fixture': True}

    def execute(self, **kwargs):
        return run.pipeline(self.source, self.reference, self.baseline, self.out, **kwargs)

    def expire_after_inventory(self, name):
        def inventory(path, **kwargs):
            result = integrity.inventory(path, **kwargs)
            if path == self.out / name:
                self.now = self.deadline
            return result
        return patch.object(run, 'inventory', inventory)

    def test_first_stage_expiry_during_inventory_is_not_published_complete(self):
        with self.expire_after_inventory('video'), self.assertRaisesRegex(ValueError, 'expired'):
            self.execute()
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['stages']['video']['status'], 'failed')
        self.assertEqual(self.actions, ['video'])
        self.assertFalse((self.out / '.running').exists())

    def test_final_stage_expiry_during_inventory_cannot_complete_job(self):
        with self.expire_after_inventory('review'), self.assertRaisesRegex(ValueError, 'expired'):
            self.execute()
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['status'], 'failed')
        self.assertEqual(receipt['stages']['review']['status'], 'failed')
        self.assertNotIn('completed_at', receipt)

    def test_expired_resume_does_not_publish_reuse(self):
        self.execute()
        self.actions.clear()
        def verify(path, entries):
            observed = integrity.verify_inventory(path, entries)
            if path == self.out / 'review':
                self.now = self.deadline
            return observed
        with patch.object(run, 'verify_inventory', verify), self.assertRaisesRegex(ValueError, 'expired'):
            self.execute(resume=True)
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['status'], 'failed')
        self.assertNotIn('last_access', receipt['stages']['review'])
        self.assertNotIn('last_resumed_at', receipt)
        self.assertEqual(self.actions, [])

    def test_verify_stops_before_next_stage_after_expiry(self):
        self.execute()
        visited = []
        def verify(path, entries):
            visited.append(path.name)
            observed = integrity.verify_inventory(path, entries)
            self.now = self.deadline
            return observed
        with patch.object(run, 'verify_inventory', verify), self.assertRaisesRegex(ValueError, 'expired'):
            run.verify_job(self.out)
        self.assertEqual(visited, ['video'])

    def test_stage_receipt_write_crossing_deadline_prevents_action(self):
        def write(path, value):
            integrity.write_json(path, value)
            if value.get('stages', {}).get('video', {}).get('status') == 'running':
                self.now = self.deadline
        with patch.object(run, 'write_json', write), self.assertRaisesRegex(ValueError, 'expired'):
            self.execute()
        self.assertEqual(self.actions, [])

    def test_last_stage_receipt_crossing_deadline_prevents_job_completion(self):
        def write(path, value):
            integrity.write_json(path, value)
            if value.get('stages', {}).get('review', {}).get('status') == 'complete':
                self.now = self.deadline
        with patch.object(run, 'write_json', write), self.assertRaisesRegex(ValueError, 'expired'):
            self.execute()
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['status'], 'failed')
        self.assertNotIn('completed_at', receipt)

    def test_source_fingerprint_expiry_stops_before_reference_inventory(self):
        def hash_input(path):
            value = integrity.digest(path)
            if path == self.source:
                self.now = self.deadline
            return value
        with patch.object(run, 'digest', hash_input), \
                patch.object(run, 'inventory', wraps=integrity.inventory) as inspect, \
                self.assertRaisesRegex(ValueError, 'expired'):
            self.execute()
        inspect.assert_not_called()
        self.assertFalse(self.out.exists())

    def test_reference_fingerprint_expiry_stops_before_baseline_hash(self):
        def inspect(path, **kwargs):
            value = integrity.inventory(path, **kwargs)
            if path == self.reference:
                self.now = self.deadline
            return value
        with patch.object(run, 'inventory', inspect), \
                patch.object(run, 'digest', wraps=integrity.digest) as hash_input, \
                self.assertRaisesRegex(ValueError, 'expired'):
            self.execute()
        self.assertNotIn(self.baseline, [call.args[0] for call in hash_input.call_args_list])
        self.assertFalse(self.out.exists())

    def test_baseline_fingerprint_expiry_does_not_create_job(self):
        def hash_input(path):
            value = integrity.digest(path)
            if path == self.baseline:
                self.now = self.deadline
            return value
        with patch.object(run, 'digest', hash_input), self.assertRaisesRegex(ValueError, 'expired'):
            self.execute()
        self.assertFalse(self.out.exists())
        self.assertEqual(self.actions, [])

    def test_live_pipeline_and_resume_preserve_original_deadline(self):
        first = self.execute()
        resumed = self.execute(resume=True)
        self.assertEqual(first['expires_at'], self.deadline.isoformat())
        self.assertEqual(resumed['completed_at'], first['completed_at'])
        self.assertEqual(self.actions, ['video', 'motion', 'review'])
        self.assertEqual(run.verify_job(self.out)['status'], 'verified')


    def test_baseline_receipt_expiry_prevents_tool_probe_and_job_creation(self):
        def read(path):
            value = integrity.load_json(path)
            if path == self.baseline:
                self.now = self.deadline
            return value
        with patch.object(run, 'load_json', read), \
                patch.object(run, 'tool_versions') as probe, \
                self.assertRaisesRegex(ValueError, 'expired'):
            self.execute()
        probe.assert_not_called()
        self.assertFalse(self.out.exists())

    def test_tool_probe_expiry_prevents_job_creation(self):
        def probe():
            self.now = self.deadline
            return {'fixture': True}
        with patch.object(run, 'tool_versions', probe), self.assertRaisesRegex(ValueError, 'expired'):
            self.execute()
        self.assertFalse(self.out.exists())

    def test_completion_receipt_crossing_expiry_cannot_return_success(self):
        def write(path, value):
            integrity.write_json(path, value)
            if value.get('status') == 'complete':
                self.now = self.deadline
        with patch.object(run, 'write_json', write), self.assertRaisesRegex(ValueError, 'expired'):
            self.execute()
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['status'], 'failed')
        self.assertNotIn('completed_at', receipt)
        self.assertNotIn('qualification', receipt)
        self.assertFalse((self.out / '.running').exists())

    def test_resume_completion_expiry_preserves_old_completion_history(self):
        first = self.execute()
        def write(path, value):
            integrity.write_json(path, value)
            if value.get('status') == 'complete':
                self.now = self.deadline
        with patch.object(run, 'write_json', write), self.assertRaisesRegex(ValueError, 'expired'):
            self.execute(resume=True)
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['status'], 'failed')
        self.assertEqual(receipt['completed_at'], first['completed_at'])
        self.assertNotIn('last_resumed_at', receipt)

    def test_new_job_does_not_overwrite_concurrent_writer_receipt(self):
        marker = {'other_writer': True}
        def probe():
            self.out.mkdir()
            (self.out / '.running').touch()
            integrity.write_json(self.out / 'job.json', marker)
            return {'fixture': True}
        with patch.object(run, 'tool_versions', probe), self.assertRaises(FileExistsError):
            self.execute()
        self.assertEqual(integrity.load_json(self.out / 'job.json'), marker)
        self.assertTrue((self.out / '.running').exists())
        self.assertEqual(self.actions, [])

    def test_new_job_does_not_overwrite_receipt_created_during_probe(self):
        marker = {'other_writer': True}
        def probe():
            self.out.mkdir()
            integrity.write_json(self.out / 'job.json', marker)
            return {'fixture': True}
        with patch.object(run, 'tool_versions', probe), self.assertRaises(FileExistsError):
            self.execute()
        self.assertEqual(integrity.load_json(self.out / 'job.json'), marker)
        self.assertFalse((self.out / '.running').exists())
        self.assertEqual(self.actions, [])

    def test_resume_does_not_read_receipt_before_writer_lock(self):
        self.execute()
        self.actions.clear()
        lock = self.out / '.running'
        lock.touch()
        with patch.object(run, 'load_json', wraps=integrity.load_json) as read, self.assertRaises(FileExistsError):
            self.execute(resume=True)
        self.assertNotIn(self.out / 'job.json', [call.args[0] for call in read.call_args_list])
        self.assertTrue(lock.exists())
        self.assertEqual(self.actions, [])

    def test_receipt_initialization_holds_writer_lock(self):
        def write(path, value):
            self.assertTrue((self.out / '.running').exists())
            integrity.write_json(path, value)
        with patch.object(run, 'write_json', write):
            self.execute()
        self.assertFalse((self.out / '.running').exists())

    def assert_overlap_rejected(self, **kwargs):
        with patch.object(run, 'verify_reference', wraps=integrity.verify_reference) as verify, \
                self.assertRaisesRegex(ValueError, 'Output must not contain or overwrite its inputs'):
            self.execute(**kwargs)
        verify.assert_not_called()
        self.assertEqual(self.actions, [])

    def test_output_cannot_contain_reference_bundle(self):
        self.execute()
        receipt = integrity.load_json(self.out / 'job.json')
        receipt['status'] = 'failed'
        receipt['stages']['video']['status'] = 'failed'
        integrity.write_json(self.out / 'job.json', receipt)
        shutil.rmtree(self.out / 'video')  # Only synthetic test data.
        self.reference = self.reference.rename(self.out / 'video')
        self.actions.clear()
        original_manifest = (self.reference / 'manifest.json').read_bytes()
        try:
            self.assert_overlap_rejected(resume=True)
        finally:
            self.assertTrue((self.reference / 'manifest.json').is_file())
            self.assertEqual((self.reference / 'manifest.json').read_bytes(), original_manifest)

    def test_output_cannot_contain_support_hints(self):
        self.out.mkdir()
        hints = self.out / 'support.json'
        integrity.write_json(hints, {'schema': 'frwf2.authored-support-hints.v1',
            'source_sha256': integrity.digest(self.source), 'expires_at': self.deadline.isoformat(), 'clips': {}})
        self.assert_overlap_rejected(support_hints_path=hints, resume=True)

    def configure_native_preflight(self):
        manifest = integrity.load_json(self.reference / 'manifest.json')
        manifest['clips'][0]['id'] = 'E01'
        integrity.write_json(self.reference / 'manifest.json', manifest)
        integrity.write_json(self.reference / 'clip.json', {'id': 'E01', 'training_eligible': False})
        self.activate(patch.dict(sys.modules, {
            'compare': SimpleNamespace(validate_binding=lambda *args: None, validate_pair_actors=lambda *args: None),
            'motion': SimpleNamespace(load_clip=lambda value: (None, [], None)),
        }))

    def test_output_cannot_contain_native_manifest(self):
        self.configure_native_preflight()
        self.out.mkdir()
        repo = self.out.parent / 'repo'; repo.mkdir()
        manifest = self.out / 'native.json'; integrity.write_json(manifest, {})
        self.assert_overlap_rejected(native_repo=repo, native_manifest=manifest, resume=True)

    def test_output_cannot_contain_comparison_binding(self):
        self.configure_native_preflight()
        self.out.mkdir()
        repo = self.out.parent / 'repo'; repo.mkdir()
        manifest = self.out.parent / 'native.json'; integrity.write_json(manifest, {})
        binding = self.out / 'binding.json'; integrity.write_json(binding, {})
        self.assert_overlap_rejected(native_repo=repo, native_manifest=manifest,
                                     comparison_binding_path=binding, resume=True)

    def test_output_cannot_contain_native_checkout(self):
        self.configure_native_preflight()
        self.out.mkdir()
        repo = self.out / 'repo'; repo.mkdir()
        manifest = self.out.parent / 'native.json'; integrity.write_json(manifest, {})
        self.assert_overlap_rejected(native_repo=repo, native_manifest=manifest, resume=True)

    def test_later_action_cannot_mutate_earlier_completed_stage(self):
        def action(path):
            result = original(path)
            if path.name == 'motion':
                (self.out / 'video' / 'result.json').write_text('corrupted')
            return result
        original = self.action
        with patch.object(self, 'action', action), self.assertRaisesRegex(ValueError, 'Previously verified stage evidence changed'):
            self.execute()
        self.assertEqual(self.actions, ['video', 'motion'])
        self.assertEqual(integrity.load_json(self.out / 'job.json')['status'], 'failed')

    def test_resume_rechecks_earlier_stage_after_last_verification(self):
        self.execute()
        self.actions.clear()
        def verify(path, entries):
            observed = integrity.verify_inventory(path, entries)
            if path.name == 'review':
                (self.out / 'video' / 'result.json').write_text('corrupted')
            return observed
        with patch.object(run, 'verify_inventory', verify), self.assertRaisesRegex(ValueError, 'Previously verified stage evidence changed'):
            self.execute(resume=True)
        self.assertEqual(self.actions, [])
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['status'], 'failed')
        self.assertNotIn('last_resumed_at', receipt)

    def test_completion_publication_rechecks_stage_identity(self):
        def write(path, value):
            integrity.write_json(path, value)
            if value.get('status') == 'complete':
                (self.out / 'motion' / 'result.json').write_text('corrupted')
        with patch.object(run, 'write_json', write), self.assertRaisesRegex(ValueError, 'Previously verified stage evidence changed'):
            self.execute()
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['status'], 'failed')
        self.assertNotIn('completed_at', receipt)

    def test_running_receipt_rechecks_prior_artifact_before_action(self):
        def write(path, value):
            integrity.write_json(path, value)
            if value.get('stages', {}).get('motion', {}).get('status') == 'running':
                (self.out / 'video' / 'result.json').write_text('corrupted')
        with patch.object(run, 'write_json', write), self.assertRaisesRegex(ValueError, 'Previously verified stage evidence changed'):
            self.execute()
        self.assertEqual(self.actions, ['video'])
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['stages']['motion']['status'], 'failed')

    def test_inventory_mutation_blocks_stage_completion_receipt(self):
        def inspect(path, **kwargs):
            observed = integrity.inventory(path, **kwargs)
            if path == self.out / 'motion':
                (self.out / 'video' / 'result.json').write_text('corrupted')
            return observed
        with patch.object(run, 'inventory', inspect), self.assertRaisesRegex(ValueError, 'Previously verified stage evidence changed'):
            self.execute()
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['stages']['motion']['status'], 'failed')
        self.assertNotIn('artifacts', receipt['stages']['motion'])

    def test_reuse_mutation_cannot_publish_last_access(self):
        self.execute()
        self.actions.clear()
        def verify(path, entries):
            observed = integrity.verify_inventory(path, entries)
            if path.name == 'motion':
                (self.out / 'video' / 'result.json').write_text('corrupted')
            return observed
        with patch.object(run, 'verify_inventory', verify), self.assertRaisesRegex(ValueError, 'Previously verified stage evidence changed'):
            self.execute(resume=True)
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertNotIn('last_access', receipt['stages']['motion'])
        self.assertEqual(self.actions, [])

    def test_stage_publication_mutation_does_not_leave_complete_stage(self):
        def write(path, value):
            integrity.write_json(path, value)
            if value.get('stages', {}).get('motion', {}).get('status') == 'complete':
                (self.out / 'motion' / 'result.json').write_text('corrupted')
        with patch.object(run, 'write_json', write), self.assertRaisesRegex(ValueError, 'Previously verified stage evidence changed'):
            self.execute()
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['stages']['motion']['status'], 'failed')
        self.assertEqual(self.actions, ['video', 'motion'])

    def test_reuse_publication_mutation_restores_previous_access(self):
        self.execute()
        self.actions.clear()
        def write(path, value):
            integrity.write_json(path, value)
            if value.get('stages', {}).get('motion', {}).get('last_access'):
                (self.out / 'motion' / 'result.json').write_text('corrupted')
        with patch.object(run, 'write_json', write), self.assertRaisesRegex(ValueError, 'Previously verified stage evidence changed'):
            self.execute(resume=True)
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertNotIn('last_access', receipt['stages']['motion'])
        self.assertEqual(self.actions, [])

    def test_empty_stage_cannot_be_published_complete(self):
        def empty(path):
            self.actions.append(path.name)
            path.mkdir()
            return {'fixture': True}
        with patch.object(self, 'action', empty), self.assertRaisesRegex(ValueError, 'Completed stage has no artifact receipt'):
            self.execute()
        self.assertEqual(self.actions, ['video'])
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['stages']['video']['status'], 'failed')

    def test_resume_rejects_completed_descendant_of_failed_stage(self):
        receipt = self.execute()
        receipt['status'] = 'failed'
        receipt['stages']['motion']['status'] = 'failed'
        integrity.write_json(self.out / 'job.json', receipt)
        before = (self.out / 'job.json').read_bytes()
        self.actions.clear()
        with self.assertRaisesRegex(ValueError, 'stage dependency'):
            self.execute(resume=True)
        self.assertEqual(self.actions, [])
        self.assertEqual((self.out / 'job.json').read_bytes(), before)
        self.assertFalse((self.out / '.running').exists())

    def test_resume_rejects_missing_predecessor_of_completed_stage(self):
        receipt = self.execute()
        receipt['status'] = 'failed'
        del receipt['stages']['motion']
        shutil.rmtree(self.out / 'motion')
        integrity.write_json(self.out / 'job.json', receipt)
        before = (self.out / 'job.json').read_bytes()
        self.actions.clear()
        with self.assertRaisesRegex(ValueError, 'stage dependency'):
            self.execute(resume=True)
        self.assertEqual(self.actions, [])
        self.assertEqual((self.out / 'job.json').read_bytes(), before)

    def test_native_comparison_requires_completed_native_predecessor(self):
        receipt = self.execute()
        receipt['status'] = 'failed'
        receipt['inputs']['native_manifest_sha256'] = 'a' * 64
        receipt['input_fingerprint'] = run.fingerprint(receipt['inputs'])
        del receipt['stages']['review']
        receipt['stages']['native'] = {'status': 'running'}
        receipt['stages']['comparison'] = receipt['stages']['motion'].copy()
        with self.assertRaisesRegex(ValueError, 'stage dependency'):
            run.validate_job_receipt(receipt)

    def interrupted_job(self):
        with patch.object(sys.modules['motion'], 'run_motion', side_effect=RuntimeError('fixture failure')):
            with self.assertRaisesRegex(RuntimeError, 'fixture failure'):
                self.execute()
        return (self.out / 'job.json').read_bytes()

    def test_resume_rejects_changed_toolchain_before_reuse(self):
        before = self.interrupted_job()
        with patch.object(run, 'tool_versions', return_value={'fixture': 'changed'}), \
                patch.object(run, 'verify_inventory', wraps=integrity.verify_inventory) as inspect, \
                self.assertRaisesRegex(ValueError, 'toolchain'):
            self.execute(resume=True)
        inspect.assert_not_called()
        self.assertEqual(self.actions, ['video'])
        self.assertEqual((self.out / 'job.json').read_bytes(), before)
        self.assertFalse((self.out / '.running').exists())

    def test_resume_rejects_missing_toolchain_before_reuse(self):
        self.interrupted_job()
        receipt = integrity.load_json(self.out / 'job.json')
        del receipt['tools']
        integrity.write_json(self.out / 'job.json', receipt)
        before = (self.out / 'job.json').read_bytes()
        with self.assertRaisesRegex(ValueError, 'toolchain'):
            self.execute(resume=True)
        self.assertEqual(self.actions, ['video'])
        self.assertEqual((self.out / 'job.json').read_bytes(), before)
        self.assertFalse((self.out / '.running').exists())

    def test_resume_tool_probe_expiry_preserves_receipt(self):
        before = self.interrupted_job()
        def probe():
            self.assertTrue((self.out / '.running').exists())
            self.now = self.deadline
            return {'fixture': True}
        with patch.object(run, 'tool_versions', probe), self.assertRaisesRegex(ValueError, 'expired'):
            self.execute(resume=True)
        self.assertEqual(self.actions, ['video'])
        self.assertEqual((self.out / 'job.json').read_bytes(), before)
        self.assertFalse((self.out / '.running').exists())

    def test_completed_resume_does_not_probe_unused_toolchain(self):
        self.execute()
        with patch.object(run, 'tool_versions', side_effect=AssertionError('unneeded probe')) as probe:
            self.execute(resume=True)
        probe.assert_not_called()
        self.assertEqual(self.actions, ['video', 'motion', 'review'])

    def test_source_drift_after_reference_validation_blocks_initialization(self):
        def verify(*args, **kwargs):
            manifest = integrity.verify_reference(*args, **kwargs)
            self.source.write_bytes(b'changed source')
            return manifest
        with patch.object(run, 'verify_reference', verify), self.assertRaisesRegex(ValueError, 'reference evidence changed'):
            self.execute()
        self.assertFalse(self.out.exists())
        self.assertEqual(self.actions, [])

    def test_clip_drift_during_fingerprint_blocks_initialization(self):
        def inspect(path, **kwargs):
            if path == self.reference:
                integrity.write_json(self.reference / 'clip.json', {'training_eligible': True})
            return integrity.inventory(path, **kwargs)
        with patch.object(run, 'inventory', inspect), self.assertRaisesRegex(ValueError, 'reference evidence changed'):
            self.execute()
        self.assertFalse(self.out.exists())
        self.assertEqual(self.actions, [])

    def test_reference_drift_during_stage_blocks_completion(self):
        original = self.action
        def action(path):
            result = original(path)
            if path.name == 'video':
                integrity.write_json(self.reference / 'clip.json', {'training_eligible': True})
            return result
        with patch.object(self, 'action', action), self.assertRaisesRegex(ValueError, 'reference evidence changed'):
            self.execute()
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['status'], 'failed')
        self.assertEqual(receipt['stages']['video']['status'], 'failed')
        self.assertEqual(self.actions, ['video'])

    def test_resume_reference_drift_during_probe_preserves_receipt(self):
        before = self.interrupted_job()
        def probe():
            integrity.write_json(self.reference / 'clip.json', {'training_eligible': True})
            return {'fixture': True}
        with patch.object(run, 'tool_versions', probe), self.assertRaisesRegex(ValueError, 'reference evidence changed'):
            self.execute(resume=True)
        self.assertEqual((self.out / 'job.json').read_bytes(), before)
        self.assertEqual(self.actions, ['video'])
        self.assertFalse((self.out / '.running').exists())

    def test_baseline_drift_during_fingerprint_blocks_initialization(self):
        def hash_input(path):
            value = integrity.digest(path)
            if path == self.baseline:
                integrity.write_json(path, {'revision': 'b' * 40})
            return value
        with patch.object(run, 'digest', hash_input), self.assertRaisesRegex(ValueError, 'baseline evidence changed'):
            self.execute()
        self.assertFalse(self.out.exists())
        self.assertEqual(self.actions, [])

    def test_baseline_drift_during_initial_probe_blocks_initialization(self):
        def probe():
            integrity.write_json(self.baseline, {'revision': 'b' * 40})
            return {'fixture': True}
        with patch.object(run, 'tool_versions', probe), self.assertRaisesRegex(ValueError, 'baseline evidence changed'):
            self.execute()
        self.assertFalse(self.out.exists())
        self.assertEqual(self.actions, [])

    def test_baseline_drift_during_stage_blocks_completion(self):
        original = self.action
        def action(path):
            result = original(path)
            if path.name == 'motion':
                integrity.write_json(self.baseline, {'revision': 'b' * 40})
            return result
        with patch.object(self, 'action', action), self.assertRaisesRegex(ValueError, 'baseline evidence changed'):
            self.execute()
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['status'], 'failed')
        self.assertEqual(receipt['stages']['motion']['status'], 'failed')
        self.assertEqual(self.actions, ['video', 'motion'])

    def test_resume_baseline_drift_during_probe_preserves_receipt(self):
        before = self.interrupted_job()
        def probe():
            integrity.write_json(self.baseline, {'revision': 'b' * 40})
            return {'fixture': True}
        with patch.object(run, 'tool_versions', probe), self.assertRaisesRegex(ValueError, 'baseline evidence changed'):
            self.execute(resume=True)
        self.assertEqual((self.out / 'job.json').read_bytes(), before)
        self.assertEqual(self.actions, ['video'])
        self.assertFalse((self.out / '.running').exists())

    def test_resume_recovers_valid_incomplete_tail(self):
        with patch.object(sys.modules['motion'], 'run_motion', side_effect=RuntimeError('fixture failure')):
            with self.assertRaisesRegex(RuntimeError, 'fixture failure'):
                self.execute()
        receipt = integrity.load_json(self.out / 'job.json')
        self.assertEqual(receipt['stages']['motion']['status'], 'failed')
        self.assertEqual(self.actions, ['video'])
        resumed = self.execute(resume=True)
        self.assertEqual(self.actions, ['video', 'motion', 'review'])
        self.assertEqual(resumed['status'], 'complete')
        self.assertEqual(run.verify_job(self.out)['status'], 'verified')

if __name__ == '__main__':
    unittest.main()
