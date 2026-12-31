# tests/refinement-video-pipeline/test_reference_artifact_boundary.py — Check reference files before opening private evidence.
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
from integrity import digest, verify_reference


class ReferenceArtifactBoundaryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.reference = self.root / 'reference'; self.reference.mkdir()
        self.source = self.root / 'video'; self.source.write_bytes(b'synthetic video')
        self.clip = self.reference / 'clip.json'
        self.clip.write_text(json.dumps({'training_eligible': False}))
        self.manifest = self.reference / 'manifest.json'
        self.manifest.write_text(json.dumps({
            'schema': 'frwf2.motion-reference.bundle.v1',
            'private_raw_reference_delete_no_later_than_utc': (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat(),
            'source': {'sha256': digest(self.source)},
            'clips': [{'clip_path': 'clip.json'}],
        }))

    def link_outside(self, path):
        outside = self.root / ('outside-' + path.name)
        path.rename(outside)
        path.symlink_to(outside)
        return outside

    def test_linked_manifest_is_rejected_before_parsing(self):
        self.link_outside(self.manifest)
        with self.assertRaises(ValueError):
            verify_reference(self.reference, self.source)

    def test_internal_linked_clip_is_rejected(self):
        actual = self.reference / 'actual.json'
        self.clip.rename(actual); self.clip.symlink_to(actual)
        with self.assertRaises(ValueError):
            verify_reference(self.reference, self.source)

    def test_linked_intermediate_directory_is_rejected(self):
        actual = self.reference / 'actual'; actual.mkdir()
        self.clip.rename(actual / 'clip.json')
        (self.reference / 'alias').symlink_to(actual, target_is_directory=True)
        manifest = json.loads(self.manifest.read_text())
        manifest['clips'][0]['clip_path'] = 'alias/clip.json'
        self.manifest.write_text(json.dumps(manifest))
        with self.assertRaises(ValueError):
            verify_reference(self.reference, self.source)

    def test_linked_checksum_list_is_rejected(self):
        sums = self.reference / 'SHA256SUMS'
        sums.write_text(f'{digest(self.clip)}  clip.json\n')
        self.link_outside(sums)
        with self.assertRaises(ValueError):
            verify_reference(self.reference, self.source)

    def test_dangling_checksum_link_is_not_treated_as_absent(self):
        (self.reference / 'SHA256SUMS').symlink_to(self.root / 'missing')
        with self.assertRaises(ValueError):
            verify_reference(self.reference, self.source)

    def test_checksum_target_link_is_rejected(self):
        actual = self.reference / 'actual'; actual.write_bytes(b'fixture')
        (self.reference / 'alias').symlink_to(actual)
        (self.reference / 'SHA256SUMS').write_text(f'{digest(actual)}  alias\n')
        with self.assertRaises(ValueError):
            verify_reference(self.reference, self.source)

    def test_fifo_manifest_is_rejected_without_opening(self):
        self.manifest.unlink(); os.mkfifo(self.manifest)
        with patch('integrity.load_json', side_effect=AssertionError('nonregular manifest was opened')):
            with self.assertRaises(ValueError):
                verify_reference(self.reference, self.source)

    def test_regular_reference_with_optional_checksum_is_accepted(self):
        expected = json.loads(self.manifest.read_text())
        self.assertEqual(verify_reference(self.reference, self.source), expected)
        (self.reference / 'SHA256SUMS').write_text(f'{digest(self.clip)}  clip.json\n')
        self.assertEqual(verify_reference(self.reference, self.source), expected)

    def test_checksum_replaced_with_link_at_open_is_rejected(self):
        sums = self.reference / 'SHA256SUMS'
        sums.write_text(f'{digest(self.clip)}  clip.json\n')
        external = self.root / 'external-sums'; external.write_bytes(sums.read_bytes())
        real_path_open, real_os_open = Path.open, os.open
        def replace_if_checksum(path):
            if Path(path) == sums and not sums.is_symlink():
                sums.unlink(); sums.symlink_to(external)
        def path_open(path, *args, **kwargs):
            replace_if_checksum(path)
            return real_path_open(path, *args, **kwargs)
        def os_open(path, *args, **kwargs):
            replace_if_checksum(path)
            return real_os_open(path, *args, **kwargs)
        with patch.object(Path, 'open', path_open), patch('integrity.os.open', side_effect=os_open):
            with self.assertRaises(ValueError):
                verify_reference(self.reference, self.source)


if __name__ == '__main__':
    unittest.main()
