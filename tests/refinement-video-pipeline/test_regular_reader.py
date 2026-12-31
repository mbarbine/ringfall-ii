# tests/refinement-video-pipeline/test_regular_reader.py — Reject unsafe evidence reads before parsing or hashing.
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
from integrity import digest, load_json


class RegularReaderTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.file = self.root / 'receipt.json'
        self.raw = b'{"training_eligible": false}\n'
        self.file.write_bytes(self.raw)

    def test_regular_receipt_and_digest(self):
        self.assertEqual(load_json(self.file), {'training_eligible': False})
        self.assertEqual(digest(self.file), hashlib.sha256(self.raw).hexdigest())

    def test_linked_receipt_is_not_read(self):
        alias = self.root / 'alias'; alias.symlink_to(self.file)
        with self.assertRaises(ValueError):
            load_json(alias)

    def test_linked_digest_target_is_not_read(self):
        alias = self.root / 'alias'; alias.symlink_to(self.file)
        with self.assertRaises(ValueError):
            digest(alias)

    def test_fifo_is_rejected_before_open(self):
        fifo = self.root / 'fifo'; os.mkfifo(fifo)
        # Prevent the deliberately vulnerable baseline from blocking.
        with patch.object(Path, 'open', side_effect=AssertionError('unsafe open attempted')):
            for read in (load_json, digest):
                with self.subTest(reader=read.__name__), self.assertRaises(ValueError):
                    read(fifo)

    def test_directory_is_rejected(self):
        for read in (load_json, digest):
            with self.subTest(reader=read.__name__), self.assertRaises(ValueError):
                read(self.root)

    def test_replaced_regular_file_is_not_read(self):
        replacement = self.root / 'replacement'
        replacement.write_bytes(b'{"training_eligible": true}\n')
        real_open = os.open
        def swap(path, flags, *args, **kwargs):
            replacement.replace(self.file)
            return real_open(path, flags, *args, **kwargs)
        with patch('integrity.os.open', side_effect=swap), self.assertRaises(ValueError):
            load_json(self.file)

    def test_link_inserted_after_inspection_is_not_followed(self):
        target = self.root / 'target'; target.write_bytes(self.raw)
        real_open = os.open
        def swap(path, flags, *args, **kwargs):
            self.file.unlink(); self.file.symlink_to(target)
            return real_open(path, flags, *args, **kwargs)
        with patch('integrity.os.open', side_effect=swap), self.assertRaises(ValueError):
            digest(self.file)

    def test_missing_file_remains_missing(self):
        with self.assertRaises(FileNotFoundError):
            load_json(self.root / 'missing')

    def test_same_inode_json_mutation_during_parse_is_rejected(self):
        real_load = json.load
        def mutate(reader, *args, **kwargs):
            result = real_load(reader, *args, **kwargs)
            self.file.write_bytes(b'{"training_eligible": true }\n')
            # Preserve size but make metadata change deterministic.
            os.utime(self.file, ns=(1_000_000_000, 1_000_000_000))
            return result
        with patch('integrity.json.load', side_effect=mutate), self.assertRaises(ValueError):
            load_json(self.file)

    def test_same_inode_digest_mutation_during_hash_is_rejected(self):
        real_sha256 = hashlib.sha256
        class MutatingHash:
            def __init__(inner):
                inner.hasher = real_sha256()
            def update(inner, block):
                inner.hasher.update(block)
                self.file.write_bytes(b'X' * len(self.raw))
                os.utime(self.file, ns=(1_000_000_000, 1_000_000_000))
            def hexdigest(inner):
                return inner.hasher.hexdigest()
        with patch('integrity.hashlib.sha256', side_effect=MutatingHash), self.assertRaises(ValueError):
            digest(self.file)
