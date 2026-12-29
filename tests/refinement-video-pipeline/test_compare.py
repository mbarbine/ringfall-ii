# tests/refinement-video-pipeline/test_compare.py — prove phase joining preserves distinct source and authority evidence.
import copy
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest

MODULE = Path(__file__).resolve().parents[2] / "tools/refinement-video/compare.py"
if not MODULE.is_file():
    MODULE = Path(__file__).resolve().parents[1] / "compare.py"
sys.path.insert(0, str(MODULE.parent))
SPEC = importlib.util.spec_from_file_location("motion_authority_compare", MODULE)
compare = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(compare)


class ComparisonTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.native = self.root / "native"
        self.native.mkdir()
        self.candidate_path = self.root / "candidate.json"
        frames = []
        for f in range(7):
            observed = f == 2
            frames.append({"frame": f, "time_s": f / 60, "source_frame": 24 if observed else None,
                "source_time_s": .8 if observed else None, "synthetic": not observed,
                "pose_basis": "source_proxy" if observed else "authored", "phase": "review",
                "actors": [{"actor": name, "profile_id": "test", "xyz": [[slot + f * .1, 1 + j * .01, 0] for j in range(15)],
                    "observed_2d_mask": [observed] * 15, "observed_3d_mask": [False] * 15,
                    "supplied_3d_mask": [False] * 15, "joint_fill_reason": ["authored_depth"] * 15} for slot, name in enumerate(["A", "B"])]})
        self.clip = {"schema": "frwf2.motion-candidate.clip.v2", "id": "E01", "fps": 60,
            "frame_count": 7, "expires_at": "2099-01-01T00:00:00Z", "training_eligible": False,
            "coordinate_system": {"units": "m"}, "joint_order": ["pelvis"] + [f"joint_{i}" for i in range(14)],
            "action_start_frame": 2, "action_end_frame_exclusive": 4, "frames": frames}
        self.rows = [{"schema": "frwf2.native-authority-frame.v1", "revision": "a" * 40, "rules": 39,
            "tick": t, "time_s": t / 60, "match_phase": "live", "state_sha256": "b" * 64,
            "actors": [{"slot": s, "id": f"native_{s}", "rootXZ": [5 + 2 * s + t * .1, 5],
                        "heading_rad": 0, "mode": "ready"} for s in [0, 1]],
            "events": [{"n": 1, "t": 3, "type": "throw", "move": "fixture_move", "outcome": "hit"}] if t == 3 else []} for t in range(7)]
        self.binding = {"schema": "frwf2.motion-authority-binding.v1", "id": "fixture-binding",
            "reference_clip_id": "E01", "reference_frame_anchors": [0, 2, 4, 6],
            "authority_tick_anchors": [0, 2, 4, 6], "actor_map": {"A": 0, "B": 1},
            "phase_labels": ["entry", "action", "recovery_reset"],
            "origin_alignment": "translate_each_initial_pair_midpoint_to_zero",
            "purpose": "illustrative_structural_comparison", "source_action_equivalence": False}
        self.write_inputs()

    def tearDown(self):
        self.temp.cleanup()

    def write_inputs(self):
        self.candidate_path.write_text(json.dumps(self.clip))
        (self.native / "authority-frames.jsonl").write_text("\n".join(map(json.dumps, self.rows)) + "\n")
        (self.native / "native-summary.json").write_text(json.dumps({"ticks": 6, "completeMovement": True}))
        (self.native / "replay-proof.json").write_text(json.dumps({"ticks": 6, "revision": "a" * 40, "deterministic": True}))

    def test_consumes_both_outputs_preserving_ticks_geometry_and_event_separation(self):
        before = (self.native / "authority-frames.jsonl").read_bytes()
        report = compare.run_compare(self.candidate_path, self.native, self.root / "comparison", self.binding)
        joined = [json.loads(x) for x in (self.root / "comparison/comparison.jsonl").read_text().splitlines()]
        self.assertEqual([r["tick"] for r in joined], list(range(7)))
        self.assertEqual([r["authority"]["tick"] for r in joined], list(range(7)))
        self.assertEqual([r["reference"]["frame"] for r in joined], list(range(7)))
        self.assertEqual(joined[2]["reference"]["actors"], self.clip["frames"][2]["actors"])
        self.assertEqual(joined[3]["authority_events"], self.rows[3]["events"])
        self.assertTrue(all(r["reference_events"] == [] for r in joined))
        self.assertEqual(report["native_hit_events"], 1)
        self.assertEqual(report["reference_hit_events"], 0)
        self.assertAlmostEqual(report["structural_differences"]["pair_separation_mean_difference_m"], -1)
        self.assertAlmostEqual(report["coverage"]["observed_or_interpolated_2d_fraction"], 1 / 7)
        self.assertEqual(report["coverage"]["without_supplied_3d_fraction"], 1)
        self.assertAlmostEqual(report["coverage"]["generated_row_fraction"], 6 / 7)
        self.assertEqual(report["expires_at"], self.clip["expires_at"])
        self.assertEqual((self.native / "authority-frames.jsonl").read_bytes(), before)
        self.assertFalse(report["replacement_admission"])

    def test_phase_anchor_mapping_changes_reference_lookup_only(self):
        binding = copy.deepcopy(self.binding)
        binding["reference_frame_anchors"] = [0, 1, 5, 6]
        report = compare.run_compare(self.candidate_path, self.native, self.root / "remap", binding)
        rows = [json.loads(x) for x in (self.root / "remap/comparison.jsonl").read_text().splitlines()]
        self.assertEqual([rows[t]["reference"]["frame"] for t in [0, 2, 4, 6]], [0, 1, 5, 6])
        self.assertTrue(report["native_timeline_unchanged"])
        self.assertTrue(all(r["alignment"]["phase_family_compatibility"] == "unknown" for r in rows))

    def test_invalid_or_uncovered_phase_anchors_rejected(self):
        for anchors in [[0, 2, 2, 6], [0, 2, 4, 5], [0, "2", 4, 6], [0, True, 4, 6], [0, 4, 2, 6]]:
            binding = copy.deepcopy(self.binding)
            binding["authority_tick_anchors"] = anchors
            with self.subTest(anchors=anchors), self.assertRaises(ValueError):
                compare.run_compare(self.candidate_path, self.native, self.root / "bad", binding)

    def test_missing_tick_or_timestamp_rejected(self):
        self.rows[3]["tick"] = 4
        self.write_inputs()
        with self.assertRaisesRegex(ValueError, "contiguous"):
            compare.run_compare(self.candidate_path, self.native, self.root / "bad", self.binding)
        self.rows[3]["tick"] = 3
        self.rows[3]["time_s"] = .2
        self.write_inputs()
        with self.assertRaisesRegex(ValueError, "timestamps"):
            compare.run_compare(self.candidate_path, self.native, self.root / "bad", self.binding)

    def test_nonnumeric_coordinates_and_nan_rejected(self):
        for value in ["1.0", True, float("nan")]:
            self.clip["frames"][1]["actors"][0]["xyz"][0][0] = value
            self.write_inputs()
            with self.subTest(value=value), self.assertRaises(ValueError):
                compare.run_compare(self.candidate_path, self.native, self.root / "bad", self.binding)

    def test_expired_candidate_and_false_equivalence_rejected(self):
        binding = copy.deepcopy(self.binding)
        binding["source_action_equivalence"] = True
        with self.assertRaisesRegex(ValueError, "equivalence"):
            compare.run_compare(self.candidate_path, self.native, self.root / "bad", binding)
        self.clip["expires_at"] = "2001-01-01T00:00:00Z"
        self.write_inputs()
        with self.assertRaisesRegex(ValueError, "expired"):
            compare.run_compare(self.candidate_path, self.native, self.root / "bad", self.binding)


if __name__ == "__main__":
    unittest.main()
