# tests/refinement-video-pipeline/test_baseline_named_catalogue.py
"""Catalogue provenance must identify the named regular file that supplied it."""
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools' / 'refinement-video'))
from baseline import from_catalog
from test_baseline_catalog_integrity import REVISION, catalogue


class NamedCatalogueTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.parent = self.root / 'source'
        self.parent.mkdir()
        self.path = self.parent / 'catalog.json'
        self.raw = json.dumps(catalogue()).encode()
        self.path.write_bytes(self.raw)

    def test_regular_named_source_preserves_exact_raw_digest(self):
        result = from_catalog(self.path, REVISION)
        self.assertEqual(result['catalog_sha256'], hashlib.sha256(self.raw).hexdigest())
        self.assertEqual(result['roster'], catalogue()['roster'])

    def test_symbolic_link_is_not_pinned_catalogue(self):
        alias = self.root / 'alias.json'
        alias.symlink_to(self.path)
        with self.assertRaises(ValueError):
            from_catalog(alias, REVISION)

    def check_replaced_parent(self, replacement):
        original_path_open, original_fdopen = Path.open, os.fdopen
        moved = False

        def change_parent():
            nonlocal moved
            if moved:
                return
            moved = True
            self.parent.rename(self.root / 'old')
            if replacement:
                self.parent.mkdir()
                data = catalogue()
                data['roster'][0]['physics']['reachM'] = 2.5
                self.path.write_bytes(json.dumps(data).encode())

        def path_open(path, mode='r', *args, **kwargs):
            handle = original_path_open(path, mode, *args, **kwargs)
            if path == self.path and mode == 'rb':
                change_parent()
            return handle

        def fdopen(fd, mode='r', *args, **kwargs):
            handle = original_fdopen(fd, mode, *args, **kwargs)
            if mode == 'rb':
                change_parent()
            return handle

        with patch.object(Path, 'open', path_open), patch.object(os, 'fdopen', fdopen):
            with self.assertRaises(ValueError):
                from_catalog(self.path, REVISION)
        self.assertTrue(moved)

    def test_open_catalogue_parent_replaced(self):
        self.check_replaced_parent(True)

    def test_open_catalogue_parent_disappears(self):
        self.check_replaced_parent(False)

    def test_display_name_must_be_text(self):
        data = catalogue()
        data['roster'][0]['name'] = {'unexpected': 'shape'}
        self.path.write_bytes(json.dumps(data).encode())
        with self.assertRaises(ValueError):
            from_catalog(self.path, REVISION)

    def test_empty_display_name_not_a_roster_identity(self):
        data = catalogue()
        data['roster'][0]['name'] = '  '
        self.path.write_bytes(json.dumps(data).encode())
        with self.assertRaises(ValueError):
            from_catalog(self.path, REVISION)

    def test_nonobject_physics_fails_with_validation_error(self):
        data = catalogue()
        data['roster'][0]['physics'] = []
        self.path.write_bytes(json.dumps(data).encode())
        with self.assertRaises(ValueError):
            from_catalog(self.path, REVISION)

    def test_nonarray_roster_fails_with_validation_error(self):
        self.path.write_bytes(b'{"roster": {"chad": {}, "dale": {}}}')
        with self.assertRaises(ValueError):
            from_catalog(self.path, REVISION)
