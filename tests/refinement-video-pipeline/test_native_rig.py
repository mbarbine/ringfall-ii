# tests/refinement-video-pipeline/test_native_rig.py — Guard raw native-rig evidence without promoting it to runtime fit.
import hashlib
import importlib.util
import json
from pathlib import Path
import struct
import tempfile
import unittest

import numpy as np

MODULE = Path(__file__).resolve().parents[2] / "tools/refinement-video/native_rig.py"
if not MODULE.is_file():
    MODULE = Path(__file__).resolve().parents[1] / "native_rig.py"
if not MODULE.is_file():
    MODULE = Path(__file__).with_name("native_rig.py")
SPEC = importlib.util.spec_from_file_location("native_rig", MODULE)
rig = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(rig)


def fixture(change=None):
    """A deliberately tiny authored skin proves math and rejection, never native footage."""
    names = ["pelvis", "chest", "head", "leftUpperArm", "leftForearm", "leftHand", "rightUpperArm",
             "rightForearm", "rightHand", "leftThigh", "leftShin", "leftFoot", "rightThigh", "rightShin", "rightFoot", "abdomen"]
    nodes = [{"name": "root", "children": list(range(1, len(names) + 2))}, {"name": "fixture_mesh", "mesh": 0, "skin": 0}]
    inverse = []
    for i, name in enumerate(names):
        translation = [float(i) / 10, 1.0, 0.0]
        nodes.append({"name": name, "translation": translation})
        matrix = np.eye(4); matrix[:3, 3] = -np.asarray(translation)
        inverse.append(matrix.flatten(order="F"))
    arrays = [(np.asarray([[0, 0, 0], [1, 2, 0], [0, 1, 1]], dtype="<f4"), 5126, "VEC3"),
              (np.tile(np.array([[1, 0, 0, 0]], dtype="<f4"), (3, 1)), 5126, "VEC4"),
              (np.zeros((3, 4), dtype="<u2"), 5123, "VEC4"),
              (np.asarray(inverse, dtype="<f4"), 5126, "MAT4")]
    binary, accessors, views = b"", [], []
    for values, component, kind in arrays:
        binary += bytes((-len(binary)) % 4)
        block = values.tobytes()
        views.append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(block)})
        accessors.append({"bufferView": len(views)-1, "componentType": component, "type": kind, "count": len(values)})
        binary += block
    doc = {"asset": {"version": "2.0"}, "buffers": [{"byteLength": len(binary)}], "bufferViews": views,
           "accessors": accessors, "nodes": nodes, "skins": [{"joints": list(range(2, len(nodes))), "inverseBindMatrices": 3}],
           "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "WEIGHTS_0": 1, "JOINTS_0": 2}}]}]}
    if change:
        change(doc)
    header = json.dumps(doc, allow_nan=False, separators=(",", ":")).encode(); header += b" "*((-len(header)) % 4)
    binary += bytes((-len(binary)) % 4)
    body = struct.pack("<II", len(header), 0x4E4F534A) + header + struct.pack("<II", len(binary), 0x004E4942) + binary
    return struct.pack("<III", 0x46546C67, 2, 12+len(body)) + body


class NativeRigTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.path = Path(self.directory.name) / "fixture.glb"
        self.profile = {"id": "fixture", "physics": {"standingHeightM": 1.91}}

    def inspect(self, raw, near_side="left"):
        self.path.write_bytes(raw)
        sha = hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest()
        return rig.inspect_native_rig(self.path, sha, self.profile, near_side)

    def test_skin_bind_math_mapping_and_unqualified_output(self):
        result = self.inspect(fixture())
        self.assertAlmostEqual(result["source_bounds"]["height"], 2)
        self.assertAlmostEqual(result["raw_to_catalog_scale"], .955)
        self.assertEqual(result["canonical_to_native"]["near_wrist"], "leftHand")
        self.assertEqual(result["unmapped_native_joints"], ["abdomen"])
        self.assertLess(result["maximum_inverse_bind_identity_residual"], 1e-6)
        self.assertFalse(result["full_native_motion_coverage"])
        self.assertFalse(result["fitted_runtime_actor_evaluated"])
        self.assertFalse(result["replacement_eligible"])
        self.assertEqual(result["native_joint_mapping_fraction"], 15/16)

    def test_original_blob_identity_is_required(self):
        raw = fixture(); self.path.write_bytes(raw)
        with self.assertRaisesRegex(rig.RigError, "expected Git blob"):
            rig.inspect_native_rig(self.path, "0"*40, self.profile, "left")
        with self.assertRaisesRegex(rig.RigError, "Git blob SHA"):
            rig.inspect_native_rig(self.path, "latest", self.profile, "left")

    def test_explicit_anatomical_sides(self):
        result = self.inspect(fixture(), "right")
        self.assertEqual(result["canonical_to_native"]["near_wrist"], "rightHand")
        self.assertEqual(result["canonical_to_native"]["far_ankle"], "leftFoot")
        with self.assertRaises(rig.RigError):
            self.inspect(fixture(), "camera_left")

    def test_truncated_header_chunk_bounds_and_external_buffer_rejected(self):
        for raw in (fixture()[:-4], fixture()[:16], fixture(lambda d: d["buffers"][0].update(uri="external.bin"))):
            with self.subTest(length=len(raw)), self.assertRaises(rig.RigError):
                self.inspect(raw)

    def test_ambiguous_or_missing_joint_mapping_rejected(self):
        for change in (lambda d: d["nodes"][2].update(name="chest"),
                       lambda d: d["nodes"][2].update(name="unknown"),
                       lambda d: d["skins"][0]["joints"].append(2)):
            with self.subTest(change=change), self.assertRaises(rig.RigError):
                self.inspect(fixture(change))

    def test_accessor_escape_and_extra_influences_rejected(self):
        for change in (lambda d: d["accessors"][0].update(count=100),
                       lambda d: d["meshes"][0]["primitives"][0]["attributes"].update(WEIGHTS_1=1),
                       lambda d: d["accessors"][1].update(normalized=True)):
            with self.subTest(change=change), self.assertRaises(rig.RigError):
                self.inspect(fixture(change))

    def test_cyclic_or_ambiguous_node_hierarchy_rejected(self):
        for change in (lambda d: d["nodes"][2].update(children=[0]),
                       lambda d: d["nodes"][3].update(children=[2])):
            with self.subTest(change=change), self.assertRaises(rig.RigError):
                self.inspect(fixture(change))


if __name__ == "__main__":
    unittest.main()
