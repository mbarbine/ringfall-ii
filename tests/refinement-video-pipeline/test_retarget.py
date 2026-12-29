# tests/refinement-video-pipeline/test_retarget.py — Verify native hierarchy and provenance using authored fixtures.
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

import numpy as np
from scipy.spatial.transform import Rotation

MODULE = Path(__file__).resolve().parents[2] / "tools/refinement-video/retarget.py"
if not MODULE.is_file():
    MODULE = Path(__file__).resolve().parents[1] / "retarget.py"
spec = importlib.util.spec_from_file_location("retarget", MODULE)
retarget = importlib.util.module_from_spec(spec); spec.loader.exec_module(retarget)


def authored_rig():
    names = ["pelvis", "abdomen", "chest", "head", "leftUpperArm", "leftForearm", "leftHand",
             "rightUpperArm", "rightForearm", "rightHand", "leftThigh", "leftShin", "leftFoot",
             "rightThigh", "rightShin", "rightFoot", "leftIndex1", "leftIndex2"]
    parents = [None, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14, 6, 16]
    points = np.array([[0,1,0], [0,1.2,0], [0,1.45,0], [0,1.7,0],
                       [-.28,1.45,0], [-.6,1.45,0], [-.9,1.45,0],
                       [.28,1.45,0], [.6,1.45,0], [.9,1.45,0],
                       [-.18,1,0], [-.18,.55,0], [-.18,.1,0],
                       [.18,1,0], [.18,.55,0], [.18,.1,0],
                       [-.98,1.45,.025], [-1.03,1.45,.025]])
    ancestor = np.eye(4)
    ancestor[:3,:3] = Rotation.from_euler("y", .3).as_matrix() * 1.1
    ancestor[:3,3] = [.2,.05,-.1]
    joints = []
    for i, name in enumerate(names):
        matrix = ancestor.copy()
        matrix[:3,3] = (ancestor @ np.r_[points[i], 1])[:3]
        local = points[i] if parents[i] is None else points[i] - points[parents[i]]
        joints.append({"index": i, "name": name, "parent_joint_index": parents[i],
                       "parent_bridge_matrix": (ancestor if parents[i] is None else np.eye(4)).flatten(order="F").tolist(),
                       "rest_local": {"translation": local.tolist(), "rotation_xyzw": [0,0,0,1], "scale": [1,1,1]},
                       "rest_world_matrix": matrix.flatten(order="F").tolist()})
    mapped = ["pelvis", "chest", "head", "leftUpperArm", "leftForearm", "leftHand",
              "rightUpperArm", "rightForearm", "rightHand", "leftThigh", "leftShin", "leftFoot",
              "rightThigh", "rightShin", "rightFoot"]
    return {"schema": "frwf2.native-fitted-rig.v1", "profile_id": "fixture",
            "fitted_runtime_actor_evaluated": True, "evidence_basis": "authored_test_fixture_only",
            "coordinate_system": {"units":"m", "up":"+Y", "forward":"+Z", "handedness":"right", "matrix_layout":"column-major"},
            "near_side": "left", "joints": joints, "canonical_to_native": dict(zip(retarget.CANONICAL, mapped))}


def authored_candidate(receipt, count=41):
    lookup = {j["name"]: np.array(j["rest_world_matrix"]).reshape(4,4,order="F")[:3,3] for j in receipt["joints"]}
    rest = np.array([lookup[receipt["canonical_to_native"][name]] for name in retarget.CANONICAL])
    frames = []
    for i in range(count):
        u = i/(count-1)
        rotation = Rotation.from_euler("yx", [.2*np.sin(2*np.pi*u), .1*np.sin(2*np.pi*u)]).as_matrix()
        points = (rest-rest[:1]) @ rotation.T + rest[:1] + [.1*np.sin(2*np.pi*u), .05*np.sin(2*np.pi*u), 0]
        synthetic = i < 5 or i >= count-10
        basis = "synthetic_entry" if i < 5 else "synthetic_loop_reset" if i >= count-10 else "normalized_authored_source_proxy"
        mask = [not synthetic]*15; mask[14] = False
        frames.append({"frame": i, "time_s": i/60, "source_frame": None if synthetic else 100+i,
                       "source_time_s": None if synthetic else (100+i)/30,
                       "input_sample_span": None if synthetic else [i,i], "input_time_s": None if synthetic else i/30,
                       "pose_basis": basis, "synthetic": synthetic, "phase": "authored_test_phase",
                       "telemetry": {"contact_verified": False},
                       "actors": [{"actor":"A", "profile_id":"fixture", "xyz": points.tolist(),
                                   "observed_2d_mask": mask, "observation_2d_status": ["manual_visible" if x else "not_source" for x in mask],
                                   "observed_3d_mask": [False]*15, "supplied_3d_mask": [False]*15,
                                   "joint_fill_reason": ["authored_test_proxy"]*15,
                                   "support_assumption": {"assumed":False, "contact_verified":False}}]})
    return {"schema":"frwf2.motion-candidate.clip.v2", "id":"AUTHORED_TEST", "label":"Authored test motion",
            "fps":60, "frame_count":count, "duration_s":count/60, "joint_order":list(retarget.CANONICAL),
            "coordinate_system":{"units":"m", "up":"+Y", "handedness":"right", "forward":"+Z"},
            "entry_frames":5, "action_start_frame":5, "action_end_frame_exclusive":count-10,
            "body_frames":count-15, "bridge_start_frame":count-10, "loop":True,
            "expires_at":"2099-01-01T00:00:00Z", "source_clip_sha256":"a"*64,
            "sequence_completeness":{"timeline_complete":True, "observed_complete_movement":False},
            "gap_ledger":[{"reason":"test authored entry and reset"}], "frames":frames}


class RetargetTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.receipt = authored_rig()
        cls.source = authored_candidate(cls.receipt)
        cls.output = retarget.retarget_clip(cls.source, {"fixture":cls.receipt})

    def test_rest_fk_reconstructs_rotated_translated_scaled_parent_world(self):
        rig = retarget.load_rig(self.receipt)
        worlds = retarget.forward_kinematics(rig)
        expected = np.array([j["rest_world_matrix"] for j in self.receipt["joints"]]).reshape(-1,4,4).transpose(0,2,1)
        self.assertTrue(np.allclose(worlds, expected, atol=1e-12))
        pelvis = worlds[0,:3,3]
        self.assertTrue(np.allclose(pelvis, [.2,1.15,-.1], atol=1e-12))

    def test_exported_local_rotations_and_root_reconstruct_exported_world_positions(self):
        rig = retarget.load_rig(self.receipt)
        for frame in self.output["frames"]:
            actor = frame["actors"][0]
            world = retarget.forward_kinematics(rig, np.array(actor["local_rotations_xyzw"]),
                                              {actor["root_joint_index"]:np.array(actor["root_local_translation_m"])})
            self.assertTrue(np.allclose(world[:,:3,3], actor["world_xyz_m"], atol=2e-9, rtol=0))

    def test_exact_native_proportion_fixture_hits_targets_without_stretching(self):
        evaluation = self.output["evaluation"]["A"]
        self.assertLess(evaluation["max_fixed_native_segment_length_error_m"], 1e-12)
        self.assertLess(evaluation["root_target_max_error_m"], 1e-12)
        self.assertLess(evaluation["mapped_target_residual_max_m"], 1e-12)

    def test_transport_crosses_antipodal_direction_without_a_spurious_axis_flip(self):
        angles = np.linspace(0,2*np.pi,241)
        directions = np.c_[np.cos(angles),np.sin(angles),np.zeros(len(angles))]
        rotations, _ = retarget._transport_track(directions, np.eye(4), np.array([1.,0,0]), 180)
        self.assertTrue(np.allclose(rotations @ np.array([1.,0,0]), directions, atol=1e-10))
        delta = Rotation.from_matrix(np.transpose(rotations[:-1], (0,2,1)) @ rotations[1:]).magnitude()
        self.assertLess(float(delta.max()), .027)
        self.assertTrue(np.allclose(np.linalg.det(rotations),1,atol=1e-12))

    def test_synthetic_twist_closure_does_not_change_source_frames_or_bone_directions(self):
        t = np.linspace(0,2*np.pi,91)
        directions = np.c_[np.cos(t), np.sin(t), .45*np.sin(t*2)+.25]
        directions /= np.linalg.norm(directions,axis=-1)[:,None]
        plain, _ = retarget._transport_track(directions, np.eye(4), np.array([1.,0,0]), None)
        corrected, evidence = retarget._transport_track(directions, np.eye(4), np.array([1.,0,0]), 60)
        self.assertTrue(np.array_equal(plain[:60], corrected[:60]))
        self.assertTrue(np.allclose(corrected @ np.array([1.,0,0]), directions, atol=1e-10))
        self.assertTrue(evidence["synthetic_reset_twist_closure_applied"])
        self.assertTrue(np.allclose(corrected[0],corrected[-1],atol=1e-10))

    def test_fingers_distal_rest_and_abdomen_fill_are_not_measured_native_tracks(self):
        names = self.output["rigs"]["A"]["native_joint_order"]
        for frame in self.output["frames"]:
            actor = frame["actors"][0]
            self.assertEqual(len(actor["local_rotations_xyzw"]),len(names))
            for name in ("head", "leftHand", "leftFoot", "leftIndex1", "leftIndex2"):
                index = names.index(name)
                self.assertTrue(np.allclose(actor["local_rotations_xyzw"][index],[0,0,0,1],atol=1e-12))
                self.assertIn("rest_orientation",actor["joint_provenance"][index]["rotation_basis"])
            for evidence in actor["joint_provenance"]:
                self.assertFalse(evidence["native_position_measured"])
                self.assertFalse(evidence["native_rotation_measured"])
            abdomen = actor["joint_provenance"][names.index("abdomen")]
            self.assertEqual(abdomen["rotation_basis"],"authored_abdomen_partition")
        self.assertFalse(self.output["replacement_eligible"])
        self.assertFalse(self.output["native_skin_animation_validated"])

    def test_evidence_timing_expiry_and_inputs_survive_unchanged(self):
        original_source = copy.deepcopy(self.source); original_rig = copy.deepcopy(self.receipt)
        output = retarget.retarget_clip(self.source, {"fixture":self.receipt})
        self.assertEqual(self.source,original_source); self.assertEqual(self.receipt,original_rig)
        for key in ("expires_at", "sequence_completeness", "gap_ledger", "frame_count", "source_clip_sha256"):
            self.assertEqual(output[key],self.source[key])
        for source, native in zip(self.source["frames"],output["frames"]):
            for key in ("frame", "time_s", "source_frame", "source_time_s", "input_sample_span", "pose_basis", "synthetic"):
                self.assertEqual(source[key],native[key])
            for key in ("observed_2d_mask", "observed_3d_mask", "supplied_3d_mask", "joint_fill_reason", "support_assumption"):
                self.assertEqual(source["actors"][0][key],native["actors"][0]["source_actor_evidence"][key])

    def test_bad_hierarchy_and_unfitted_or_distorting_rigs_are_rejected(self):
        for mutation in ("cycle", "unfitted", "nonuniform", "wrong_world", "implicit_sides"):
            bad = copy.deepcopy(self.receipt)
            if mutation == "cycle": bad["joints"][0]["parent_joint_index"] = 2
            elif mutation == "unfitted": bad["fitted_runtime_actor_evaluated"] = False
            elif mutation == "nonuniform": bad["joints"][0]["parent_bridge_matrix"][0] *= 2
            elif mutation == "wrong_world": bad["joints"][0]["rest_world_matrix"][12] += .1
            else: bad.pop("near_side")
            with self.subTest(mutation=mutation), self.assertRaises(retarget.RetargetError):
                retarget.load_rig(bad)

    def test_expired_or_mismatched_source_is_not_converted(self):
        bad = copy.deepcopy(self.source); bad["expires_at"] = "2000-01-01T00:00:00Z"
        with self.assertRaises(retarget.RetargetError): retarget.retarget_clip(bad,{"fixture":self.receipt})
        bad = copy.deepcopy(self.source); bad["frames"][0]["actors"][0]["observed_3d_mask"] = [False]*14
        with self.assertRaises(retarget.RetargetError): retarget.retarget_clip(bad,{"fixture":self.receipt})
        bad = copy.deepcopy(self.source); bad["frames"][2]["actors"][0]["actor"] = "B"
        with self.assertRaises(retarget.RetargetError): retarget.retarget_clip(bad,{"fixture":self.receipt})

    def test_file_export_hashes_inputs_and_refuses_to_overwrite_prior_run(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); source = root/"source.json"; rig = root/"rig.json"; output = root/"retarget.json"
            source.write_text(json.dumps(self.source)); rig.write_text(json.dumps(self.receipt))
            result = retarget.run_retarget(source,{"fixture":rig},output)
            saved = json.loads(output.read_text())
            self.assertEqual(result["source_candidate_sha256"],saved["source_candidate_sha256"])
            self.assertEqual(len(saved["fitted_rig_receipt_sha256"]["fixture"]),64)
            prior = output.read_bytes()
            with self.assertRaises(FileExistsError): retarget.run_retarget(source,{"fixture":rig},output)
            self.assertEqual(output.read_bytes(),prior)


if __name__ == "__main__":
    unittest.main()
