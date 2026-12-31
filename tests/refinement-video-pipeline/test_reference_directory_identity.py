# tests/refinement-video-pipeline/test_reference_directory_identity.py — Reject observed reference namespace substitutions.
from datetime import datetime, timedelta, timezone
from pathlib import Path
import os
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
import integrity


class ReferenceDirectoryIdentityTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.reference = self.root / 'reference'
        self.nested = self.reference / 'nested' / 'clips'
        self.nested.mkdir(parents=True)
        self.clip = self.nested / 'clip.json'
        self.clip.write_text('{"training_eligible":false}')
        self.source = self.root / 'source'
        self.source.write_bytes(b'synthetic source')
        self.sums = self.reference / 'SHA256SUMS'
        self.manifest = {
            'schema': 'frwf2.motion-reference.bundle.v1',
            'private_raw_reference_delete_no_later_than_utc': (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat(),
            'source': {'sha256': integrity.digest(self.source)},
            'clips': [{'clip_path': 'nested/clips/clip.json'}],
        }
        integrity.write_json(self.reference / 'manifest.json', self.manifest)

    def after_read(self, method, target, mutation):
        original = getattr(integrity, method)
        def read(path):
            result = original(path)
            if path == target:
                mutation()
            return result
        with patch.object(integrity, method, read), self.assertRaises(ValueError):
            integrity.verify_reference(self.reference, self.source)

    def test_nested_directory_link_after_clip_parse(self):
        def mutate():
            moved = self.root / 'moved'
            self.nested.rename(moved)
            self.nested.symlink_to(moved, target_is_directory=True)
        self.after_read('load_json', self.clip, mutate)

    def test_directory_replacement_preserving_leaf_inode(self):
        replacement = self.root / 'replacement'
        replacement.mkdir()
        os.link(self.clip, replacement / self.clip.name)
        def mutate():
            self.nested.rename(self.root / 'original')
            replacement.rename(self.nested)
        self.after_read('load_json', self.clip, mutate)

    def test_reference_root_link_after_last_checksum(self):
        self.sums.write_text(f'{integrity.digest(self.clip)}  nested/clips/clip.json\n')
        def mutate():
            moved = self.root / 'moved'
            self.reference.rename(moved)
            self.reference.symlink_to(moved, target_is_directory=True)
        self.after_read('digest', self.clip, mutate)

    def test_optional_checksum_appears_after_absence_observed(self):
        original = integrity._reference_artifact
        def resolve(root, relative, **kwargs):
            result = original(root, relative, **kwargs)
            if relative == 'SHA256SUMS' and result is None:
                self.sums.write_text('0' * 64 + '  nested/clips/clip.json\n')
            return result
        with patch.object(integrity, '_reference_artifact', resolve), self.assertRaises(ValueError):
            integrity.verify_reference(self.reference, self.source)

    def test_stable_nested_reference_with_and_without_checksums(self):
        self.assertEqual(integrity.verify_reference(self.reference, self.source), self.manifest)
        self.sums.write_text(f'{integrity.digest(self.clip)}  nested/clips/clip.json\n')
        self.assertEqual(integrity.verify_reference(self.reference, self.source), self.manifest)


if __name__ == '__main__':
    unittest.main()
