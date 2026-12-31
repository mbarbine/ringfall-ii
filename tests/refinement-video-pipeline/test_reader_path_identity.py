# tests/refinement-video-pipeline/test_reader_path_identity.py — Bind returned evidence to its named path.
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
import integrity


class ReaderPathIdentityTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.parent = self.root / 'current'
        self.parent.mkdir()
        self.path = self.parent / 'receipt.json'
        self.raw = b'{"training_eligible": false}\n'
        self.path.write_bytes(self.raw)

    def relocate_parent(self, replace):
        self.parent.rename(self.root / 'prior')
        if replace:
            self.parent.mkdir()
            self.path.write_bytes(b'{"training_eligible": true}\n')

    def test_parent_replaced_during_parse(self):
        real_load = json.load
        def read(reader, *args, **kwargs):
            result = real_load(reader, *args, **kwargs)
            self.relocate_parent(True)
            return result
        with patch('integrity.json.load', side_effect=read), self.assertRaisesRegex(ValueError, 'path changed during read'):
            integrity.load_json(self.path)

    def test_parent_removed_during_parse(self):
        real_load = json.load
        def read(reader, *args, **kwargs):
            result = real_load(reader, *args, **kwargs)
            self.relocate_parent(False)
            return result
        with patch('integrity.json.load', side_effect=read), self.assertRaisesRegex(ValueError, 'path changed during read'):
            integrity.load_json(self.path)

    def test_parent_replaced_during_digest(self):
        real_sha256 = hashlib.sha256
        def new_hash():
            hasher = real_sha256()
            class RelocatingHash:
                def update(inner, block):
                    hasher.update(block)
                    self.relocate_parent(True)
                def hexdigest(inner):
                    return hasher.hexdigest()
            return RelocatingHash()
        with patch('integrity.hashlib.sha256', side_effect=new_hash), self.assertRaisesRegex(ValueError, 'path changed during read'):
            integrity.digest(self.path)

    def test_stable_named_path(self):
        self.assertEqual(integrity.load_json(self.path), {'training_eligible': False})
        self.assertEqual(integrity.digest(self.path), hashlib.sha256(self.raw).hexdigest())
