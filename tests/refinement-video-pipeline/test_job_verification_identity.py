# tests/refinement-video-pipeline/test_job_verification_identity.py — Reject observed receipt and writer changes during verification.
from datetime import datetime, timezone
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
import integrity
import run


class JobVerificationIdentityTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.out = Path(temp.name)
        self.receipt = self.out / 'job.json'
        self.lock = self.out / '.running'
        expiry = datetime(2050, 1, 1, tzinfo=timezone.utc).isoformat()
        inputs = dict(source_sha256='a'*64, reference_files={}, baseline_sha256='b'*64,
                      code={}, expires_at=expiry, render_media=False, profiles=None,
                      support_hints=None, native_manifest_sha256=None)
        stages = {}
        for name in ('video', 'motion', 'review'):
            directory = self.out / name
            directory.mkdir()
            (directory / 'artifact').write_bytes(b'synthetic')
            stages[name] = {'status': 'complete', 'artifacts': integrity.inventory(directory)}
        self.job = dict(schema=run.SCHEMA, inputs=inputs, input_fingerprint=run.fingerprint(inputs),
                        expires_at=expiry, status='complete', stages=stages)
        integrity.write_json(self.receipt, self.job)
        self.visited = []

    def during_first_stage(self, mutation):
        def verify(path, entries):
            self.visited.append(path.name)
            observed = integrity.verify_inventory(path, entries)
            if path.name == 'video':
                mutation()
            return observed
        return patch.object(run, 'verify_inventory', verify)

    def test_stable_receipt_verifies(self):
        self.assertEqual(run.verify_job(self.out)['status'], 'verified')

    def test_dangling_writer_marker_rejected_before_artifact_reads(self):
        self.lock.symlink_to(self.out / 'missing')
        with patch.object(run, 'verify_inventory') as verify:
            with self.assertRaises(ValueError):
                run.verify_job(self.out)
            verify.assert_not_called()

    def test_writer_appearing_stops_before_next_stage(self):
        with self.during_first_stage(lambda: self.lock.touch()), self.assertRaises(ValueError):
            run.verify_job(self.out)
        self.assertEqual(self.visited, ['video'])

    def test_writer_appearing_and_disappearing_is_observed(self):
        def cycle():
            self.lock.touch()
            self.lock.unlink()
        with self.during_first_stage(cycle), self.assertRaises(ValueError):
            run.verify_job(self.out)
        self.assertEqual(self.visited, ['video'])

    def test_receipt_replaced_after_first_stage_is_rejected(self):
        def replace():
            integrity.write_json(self.receipt, {**self.job, 'status': 'failed'})
        with self.during_first_stage(replace), self.assertRaises(ValueError):
            run.verify_job(self.out)
        self.assertEqual(self.visited, ['video'])

    def test_receipt_modified_in_place_after_first_stage_is_rejected(self):
        def modify():
            self.receipt.write_text(self.receipt.read_text().replace('"complete"', '"running!"', 1))
        with self.during_first_stage(modify), self.assertRaises(ValueError):
            run.verify_job(self.out)
        self.assertEqual(self.visited, ['video'])

    def during_last_stage(self, mutation):
        def verify(path, entries):
            observed = integrity.verify_inventory(path, entries)
            if path.name == 'review':
                mutation()
            return observed
        return patch.object(run, 'verify_inventory', verify)

    def test_earlier_stage_same_size_edit_rejected(self):
        artifact = self.out / 'video' / 'artifact'
        with self.during_last_stage(lambda: artifact.write_bytes(b'corrupted')), self.assertRaises(ValueError):
            run.verify_job(self.out)

    def test_earlier_stage_file_replacement_rejected(self):
        artifact = self.out / 'motion' / 'artifact'
        def replace():
            artifact.unlink()
            artifact.write_bytes(b'synthetic')
        with self.during_last_stage(replace), self.assertRaises(ValueError):
            run.verify_job(self.out)

    def test_earlier_stage_nested_membership_change_rejected(self):
        directory = self.out / 'video' / 'empty'
        directory.mkdir()
        with self.during_last_stage(lambda: (directory / 'unrecorded').touch()), self.assertRaises(ValueError):
            run.verify_job(self.out)

    def test_earlier_stage_empty_directory_replacement_rejected(self):
        directory = self.out / 'motion' / 'empty'
        directory.mkdir()
        def replace():
            directory.rmdir()
            directory.mkdir()
        with self.during_last_stage(replace), self.assertRaises(ValueError):
            run.verify_job(self.out)
