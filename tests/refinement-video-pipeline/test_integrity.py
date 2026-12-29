# tests/refinement-video-pipeline/test_integrity.py — Verify provenance and resumable artifact boundaries.
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2] / "tools/refinement-video"
if not ROOT.is_dir():
    ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import integrity
from baseline import from_catalog


class IntegrityTests(unittest.TestCase):
    def test_original_expiry_boundary_and_timezone_are_required(self):
        when = datetime(2030, 1, 1, tzinfo=timezone.utc)
        with self.assertRaises(ValueError):
            integrity.require_live("2030-01-01T00:00:00Z", now=when)
        with self.assertRaises(ValueError):
            integrity.require_live("2030-01-01T00:00:00", now=when)
        self.assertEqual(integrity.require_live("2030-01-01T00:00:01Z", now=when).second, 1)

    def test_relative_escape_and_symlink_escape_are_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)/"job"; root.mkdir()
            outside = Path(temp)/"private"; outside.write_text("fixture")
            (root/"link").symlink_to(outside)
            for path in ["../private", str(outside), "link"]:
                with self.assertRaises(ValueError):
                    integrity.contained(root, path)
            with self.assertRaises(ValueError):
                integrity.inventory(root)

    def test_resume_receipt_detects_equal_size_byte_tampering(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); data = root/"sample.json"; data.write_text('{"a":1}')
            receipt = integrity.inventory(root)
            integrity.verify_inventory(root, receipt)
            data.write_text('{"a":2}')
            with self.assertRaises(ValueError):
                integrity.verify_inventory(root, receipt)

    def test_inventory_requires_exact_files_and_rejects_internal_links(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); data = root/"sample.json"; data.write_text('{"a":1}')
            receipt = integrity.inventory(root)
            extra = root/"unrecorded.json"; extra.write_text("{}")
            with self.assertRaisesRegex(ValueError, "file set"):
                integrity.verify_inventory(root, receipt)
            extra.unlink()
            data.rename(root/"moved.json")
            data.symlink_to(root/"moved.json")
            with self.assertRaisesRegex(ValueError, "symbolic links"):
                integrity.verify_inventory(root, receipt)
            data.unlink()
            with self.assertRaisesRegex(ValueError, "file set"):
                integrity.verify_inventory(root, receipt)
            with self.assertRaisesRegex(ValueError, "real directory"):
                integrity.verify_inventory(root/"missing", {})

    def test_json_rejects_nonfinite_data(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)/"bad.json"; path.write_text('{"x":NaN}')
            with self.assertRaises(ValueError):
                integrity.load_json(path)

    def test_baseline_reads_catalog_metres_without_resizing_to_pose(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)/"catalog.json"
            values = [{"id": key, "name": key, "physics": {"standingHeightM": h, "shoulderWidthM": .57,
                       "hipWidthM": .39, "reachM": 2.02, "armLength": 1.07}}
                      for key,h in [("chad",1.91),("dale",1.9304)]]
            path.write_text(json.dumps({"roster":values}))
            baseline = from_catalog(path,"1"*40)
            self.assertEqual(baseline["roster"][1]["physics"]["standingHeightM"],1.9304)
            self.assertEqual(baseline["units"]["armLength"],"dimensionless factor")
            values[0]["physics"]["standingHeightM"] = 0
            path.write_text(json.dumps({"roster":values}))
            with self.assertRaises(ValueError):
                from_catalog(path,"1"*40)


if __name__ == "__main__":
    unittest.main()
