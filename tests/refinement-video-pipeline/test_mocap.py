# tests/refinement-video-pipeline/test_mocap.py — Verify declared BVH units, axes, channels and provenance with authored fixtures.
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

import numpy as np

MODULE_PATH = Path(__file__).resolve().parents[2] / "tools/refinement-video/mocap.py"
if not MODULE_PATH.is_file():
    MODULE_PATH = Path(__file__).resolve().parents[1] / "mocap.py"
SPEC = importlib.util.spec_from_file_location("mocap_pipeline", MODULE_PATH)
mocap = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(mocap)


def fixture(rotation_order=("Zrotation", "Xrotation", "Yrotation"), root_values=None):
    """Authored geometry only: these samples are parser fixtures, never capture evidence."""
    tree = ("Hips", (0, 100, 0), [
        ("Chest", (0, 50, 0), [
            ("Head", (0, 25, 0), []),
            ("LeftShoulder", (-20, 0, 0), [("LeftElbow", (-25, 0, 0), [("LeftWrist", (-20, 0, 0), [])])]),
            ("RightShoulder", (20, 0, 0), [("RightElbow", (25, 0, 0), [("RightWrist", (20, 0, 0), [])])]),
        ]),
        ("LeftHip", (-10, 0, 0), [("LeftKnee", (0, -45, 0), [("LeftAnkle", (0, -45, 0), [])])]),
        ("RightHip", (10, 0, 0), [("RightKnee", (0, -45, 0), [("RightAnkle", (0, -45, 0), [])])]),
    ])
    lines, channels = ["HIERARCHY"], []

    def visit(node, root=False):
        name, offset, children = node
        node_channels = ("Xposition", "Yposition", "Zposition", *rotation_order) if root else rotation_order
        channels.extend((name, channel) for channel in node_channels)
        lines.extend([("ROOT " if root else "JOINT ") + name, "{", "OFFSET " + " ".join(map(str, offset)),
                      "CHANNELS " + str(len(node_channels)) + " " + " ".join(node_channels)])
        for child in children:
            visit(child)
        if not children:
            lines.extend(["End Site", "{", "OFFSET 0 5 0", "}"])
        lines.append("}")

    visit(tree, True)
    lines.extend(["MOTION", "Frames: 3", "Frame Time: 0.03333333333333333"])
    lines.append(" ".join("0" for _ in channels))
    values = root_values or {}
    lines.append(" ".join(str(values.get(channel, 0)) if name == "Hips" else "0" for name, channel in channels))
    lines.append(" ".join("0" for _ in channels))
    return "\n".join(lines) + "\n"


def config():
    return {"id": "Fixture01", "label": "Authored parser fixture, not mocap evidence", "source_units": "cm",
            "source_up_axis": "+Y", "source_forward_axis": "+Z", "source_handedness": "right",
            "near_side": "left", "far_side": "right", "expires_at": "2099-01-01T00:00:00Z",
            "joint_map": dict(zip(mocap.JOINT_ORDER, ["Hips", "Chest", "Head", "LeftShoulder", "LeftElbow", "LeftWrist",
                                                   "RightShoulder", "RightElbow", "RightWrist", "LeftHip", "LeftKnee", "LeftAnkle",
                                                   "RightHip", "RightKnee", "RightAnkle"]))}


class MocapImporterTests(unittest.TestCase):
    def test_known_root_rotation_and_unit_conversion(self):
        data = mocap.convert_bvh(fixture(root_values={"Xposition": 10, "Yposition": 20, "Zrotation": 90}), config())
        points = np.asarray(data["frames"][1]["actors"][0]["xyz"])
        np.testing.assert_allclose(points[0], [.1, 1.2, 0], atol=1e-12)
        np.testing.assert_allclose(points[1], [-.4, 1.2, 0], atol=1e-12)
        np.testing.assert_allclose(points[2], [-.65, 1.2, 0], atol=1e-12)
        self.assertEqual(len(data["frames"]), 3)
        self.assertEqual(data["coordinate_system"], {"units": "m", "up": "+Y", "forward": "+Z", "handedness": "right"})

    def test_declared_rotation_channel_order_changes_result(self):
        first = mocap.convert_bvh(fixture(root_values={"Zrotation": 90, "Xrotation": 90}), config())
        second = mocap.convert_bvh(fixture(("Xrotation", "Zrotation", "Yrotation"), {"Zrotation": 90, "Xrotation": 90}), config())
        p1 = np.asarray(first["frames"][1]["actors"][0]["xyz"])
        p2 = np.asarray(second["frames"][1]["actors"][0]["xyz"])
        np.testing.assert_allclose(p1[1] - p1[0], [0, 0, .5], atol=1e-12)
        np.testing.assert_allclose(p2[1] - p2[0], [-.5, 0, 0], atol=1e-12)

    def test_explicit_axis_conversion_preserves_handedness(self):
        settings = config()
        settings.update(source_up_axis="+Z", source_forward_axis="+Y")
        clip = mocap.convert_bvh(fixture(), settings)
        points = np.asarray(clip["frames"][0]["actors"][0]["xyz"])
        np.testing.assert_allclose(points[0], [0, 0, 1], atol=1e-12)
        np.testing.assert_allclose(points[3], [.2, 0, 1.5], atol=1e-12)
        self.assertAlmostEqual(np.linalg.det(clip["conversion"]["source_to_target_matrix"]), 1)

    def test_missing_or_ambiguous_configuration_is_rejected(self):
        for change in [
            {"source_units": "unknown"}, {"source_up_axis": "Y"}, {"source_forward_axis": "+Y"},
            {"source_handedness": "left"}, {"near_side": "right"}, {"expires_at": "2000-01-01T00:00:00Z"},
            {"calibrated_3d": True},
        ]:
            with self.subTest(change=change), self.assertRaises(mocap.BVHError):
                mocap.convert_bvh(fixture(), {**config(), **change})
        settings = config()
        settings["joint_map"].pop("head")
        with self.assertRaises(mocap.BVHError):
            mocap.convert_bvh(fixture(), settings)

    def test_nonfinite_truncated_and_extra_motion_data_are_rejected(self):
        text = fixture()
        for invalid in [text.replace("OFFSET 0 100 0", "OFFSET 0 nan 0"),
                        text.rsplit(" ", 1)[0], text + "0\n", text.replace("Frames: 3", "Frames: 4")]:
            with self.subTest(invalid=invalid[-50:]), self.assertRaises(mocap.BVHError):
                mocap.parse_bvh(invalid)

    def test_duplicate_hierarchy_joint_and_channel_are_rejected(self):
        for invalid in [fixture().replace("JOINT Head", "JOINT Chest"),
                        fixture().replace("Zrotation Xrotation Yrotation", "Zrotation Zrotation Yrotation", 1)]:
            with self.assertRaises(mocap.BVHError):
                mocap.parse_bvh(invalid)

    def test_import_bundle_retains_expiry_and_unverified_provenance(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            source = root / "authored-fixture.bvh"
            source.write_text(fixture())
            result = mocap.import_bvh(source, config(), root / "result")
            self.assertEqual(result["source_frames_imported"], 3)
            self.assertEqual(result["joints_per_frame"], 15)
            self.assertFalse(result["calibrated_3d_verified"])
            self.assertFalse(result["complete_combat_movement_verified"])
            self.assertEqual(result["expires_at"], config()["expires_at"])
            manifest = json.loads((root / "result/manifest.json").read_text())
            clip = json.loads((root / "result" / result["clip"]).read_text())
            self.assertEqual(manifest["source"]["sha256"], clip["capture"]["source_sha256"])
            self.assertFalse(clip["training_eligible"])
            self.assertFalse(clip["capture"]["calibrated_3d"])
            self.assertTrue(all(frame["source_frame"] is None for frame in clip["frames"]))
            with self.assertRaises(FileExistsError):
                mocap.import_bvh(source, config(), root / "result")


if __name__ == "__main__":
    unittest.main()
