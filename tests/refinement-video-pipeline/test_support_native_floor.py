# tests/refinement-video-pipeline/test_support_native_floor.py — Validate authored floor support with exact synthetic audit fixtures.
import copy
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

import numpy as np

from test_retarget import authored_candidate, authored_rig, retarget

MODULE = Path(__file__).resolve().parents[2] / "tools/refinement-video/support_native_floor.py"
if not MODULE.is_file():
    MODULE = Path(__file__).resolve().parents[1] / "support_native_floor.py"
import sys
sys.modules.setdefault("retarget", retarget)
spec = importlib.util.spec_from_file_location("support_native_floor", MODULE)
support = importlib.util.module_from_spec(spec); spec.loader.exec_module(support)


def audit_fixture(root, candidate_path, minima=None):
    candidate = json.loads(candidate_path.read_text())
    count = candidate["frame_count"]
    values = np.asarray(minima) if minima is not None else -.08-.004*(-1.)**np.arange(count)
    directory = root/"audit"; directory.mkdir()
    summary = {"schema":"frwf2.native-skin-audit.v1", "candidate_sha256":hashlib.sha256(candidate_path.read_bytes()).hexdigest(),
               "expires_at":candidate["expires_at"], "fitted_rig_receipt_sha256":candidate["fitted_rig_receipt_sha256"],
               "native_fitted_skin_cpu_evaluated":True, "native_fk_agreement_pass":True, "fitted_segment_invariance_pass":True,
               "evaluated_frames":count, "actor_frame_samples":count, "floor":{"y_m":0},
               "evidence_basis":"authored_unit_test_audit_only",
               "actors":[{"actor":"A", "profile_id":"fixture", "mesh_count":1, "vertices_per_frame":1,
                          "evaluated_frames":count, "minimum_mesh_y_m":float(values.min())}]}
    rows = []
    for frame, minimum in zip(candidate["frames"],values):
        rows.append({"frame":frame["frame"], "actor":"A", "profile_id":"fixture", "expires_at":candidate["expires_at"],
                     **{key:frame.get(key) for key in ("time_s", "source_frame", "source_time_s", "synthetic")},
                     "minimum_mesh_y_m":float(minimum), "evaluated_vertices":1,
                     "meshes":[{"vertex_count":1, "minimum_y_m":float(minimum)}]})
    (directory/"native-skin-audit.json").write_text(json.dumps(summary))
    (directory/"native-skin-frames.jsonl").write_text("".join(json.dumps(row)+"\n" for row in rows))
    refresh_checksums(directory)
    return directory


def refresh_checksums(directory):
    names = ("native-skin-audit.json", "native-skin-frames.jsonl")
    (directory/"SHA256SUMS").write_text("".join(hashlib.sha256((directory/name).read_bytes()).hexdigest()+"  "+name+"\n" for name in names))


class NativeSupportTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(); self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.receipt = authored_rig(); source = authored_candidate(self.receipt)
        self.source = self.root/"motion.json"; self.rig = self.root/"rig.json"; self.candidate = self.root/"raw.json"
        self.source.write_text(json.dumps(source)); self.rig.write_text(json.dumps(self.receipt))
        retarget.run_retarget(self.source,{"fixture":self.rig},self.candidate)
        self.audit = audit_fixture(self.root,self.candidate)

    def test_support_covers_every_measured_minimum_without_stretching_or_relabeling(self):
        before_bytes = self.candidate.read_bytes(); before = json.loads(before_bytes)
        output = self.root/"supported.json"
        report = support.support_native_floor(self.candidate,self.audit,output)
        after = json.loads(output.read_text()); rig = retarget.load_rig(self.receipt)
        self.assertEqual(self.candidate.read_bytes(),before_bytes)
        for original, changed in zip(before["frames"],after["frames"]):
            self.assertEqual({k:v for k,v in original.items() if k!="actors"},{k:v for k,v in changed.items() if k!="actors"})
            a,b = original["actors"][0],changed["actors"][0]
            self.assertEqual(a["local_rotations_xyzw"],b["local_rotations_xyzw"])
            self.assertEqual(a["source_actor_evidence"],b["source_actor_evidence"])
            self.assertEqual(a["canonical_target_xyz_m"],b["canonical_target_xyz_m"])
            delta = np.asarray(b["world_xyz_m"])-np.asarray(a["world_xyz_m"])
            self.assertTrue(np.allclose(delta,delta[:1],atol=1e-9))
            self.assertTrue(np.allclose(delta[:,[0,2]],0,atol=1e-10))
            self.assertGreaterEqual(b["authored_floor_support"]["predicted_mesh_minimum_y_m"],.001-1e-10)
            fk = retarget.forward_kinematics(rig,np.array(b["local_rotations_xyzw"]),{b["root_joint_index"]:np.array(b["root_local_translation_m"])})
            self.assertTrue(np.allclose(fk[:,:3,3],b["world_xyz_m"],atol=2e-9))
        self.assertEqual(before["expires_at"],after["expires_at"])
        self.assertFalse(after["native_contact_validated"]); self.assertFalse(after["replacement_eligible"])
        self.assertTrue(report["independent_supported_skin_audit_required"])
        self.assertLess(after["evaluation"]["A"]["max_fixed_native_segment_length_error_m"],1e-8)

    def test_upper_envelope_smoothing_is_scored_after_lift_and_retains_limits(self):
        result = support.support_native_floor(self.candidate,self.audit,self.root/"supported.json")
        report = result["actors"]["A"]; chosen = report["selected"]
        self.assertGreater(chosen["sigma_frames"],0)
        self.assertLess(chosen["metrics"]["source_window_joint_jerk_rms_m_s3"],report["unsmoothed_supported_metrics"]["source_window_joint_jerk_rms_m_s3"])
        self.assertLessEqual(chosen["maximum_world_root_lift_m"],.35)
        self.assertLessEqual(chosen["maximum_extra_clearance_m"],.02)

    def test_unsmoothed_baseline_wins_when_smoothing_introduces_noise(self):
        t = np.arange(80); minima = -.08-.004*(-1.)**t
        positions = np.zeros((80,3,3)); positions[:,:,1] = minima[:,None]
        lift, report = support._lift_candidates(positions,minima,np.ones(80,dtype=bool),floor_m=0,margin_m=.001,
                                                max_lift_m=.35,max_overshoot_m=.02,loop=True)
        self.assertEqual(report["selected"]["sigma_frames"],0)
        self.assertTrue(np.allclose(lift,.001-minima))
        self.assertTrue(any(not trial["eligible"] for trial in report["trials"][1:]))

    def test_audit_identity_or_artifact_tampering_is_rejected(self):
        original = self.candidate.read_bytes()
        changed = json.loads(original); changed["label"] = "Different bytes"
        self.candidate.write_text(json.dumps(changed))
        with self.assertRaises(support.RetargetError):
            support.support_native_floor(self.candidate,self.audit,self.root/"bad.json")
        self.candidate.write_bytes(original)
        with (self.audit/"native-skin-frames.jsonl").open("a") as stream: stream.write("{}\n")
        with self.assertRaises(support.RetargetError):
            support.support_native_floor(self.candidate,self.audit,self.root/"bad.json")
        self.assertFalse((self.root/"bad.json").exists())

    def test_complete_frame_coverage_and_root_lift_bound_are_required(self):
        path = self.audit/"native-skin-frames.jsonl"; lines = path.read_text().splitlines()
        path.write_text("\n".join(lines[:-1])+"\n"); refresh_checksums(self.audit)
        with self.assertRaises(support.RetargetError):
            support.support_native_floor(self.candidate,self.audit,self.root/"bad.json")
        path.write_text("\n".join(lines)+"\n"); refresh_checksums(self.audit)
        with self.assertRaises(support.RetargetError):
            support.support_native_floor(self.candidate,self.audit,self.root/"bad.json",max_lift_m=.05)
        self.assertFalse((self.root/"bad.json").exists())

    def test_supported_output_cannot_overwrite_raw_or_compound_support(self):
        with self.assertRaises(FileExistsError): support.support_native_floor(self.candidate,self.audit,self.candidate)
        target = self.root/"supported.json"; support.support_native_floor(self.candidate,self.audit,target)
        with self.assertRaises(support.RetargetError): support.support_native_floor(target,self.audit,self.root/"twice.json")


if __name__ == "__main__":
    unittest.main()
