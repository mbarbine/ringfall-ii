# tests/refinement-video-pipeline/test_synthetic_transition_anchors.py — Preserve authored and source-linked transition boundaries.
import importlib.util
from pathlib import Path
import unittest

import numpy as np
from scipy.spatial.transform import Rotation

MODULE = Path(__file__).resolve().parents[2] / "tools" / "refinement-video" / "motion.py"
spec = importlib.util.spec_from_file_location("motion_transition", MODULE)
motion = importlib.util.module_from_spec(spec)
spec.loader.exec_module(motion)


def rig_fixture():
    q = np.array([[0, 1, 0], [0, 1.5, 0], [0, 1.8, 0],
                  [-.25, 1.5, 0], [-.55, 1.5, 0], [-.8, 1.5, 0],
                  [.25, 1.5, 0], [.55, 1.5, 0], [.8, 1.5, 0],
                  [-.18, 1, 0], [-.18, .53, 0], [-.18, .06, 0],
                  [.18, 1, 0], [.18, .53, 0], [.18, .06, 0]])
    rig = {"shoulder_width_m": .5, "hip_width_m": .36,
           "bone_lengths_m": [np.linalg.norm(q[b] - q[a]) for a, b in motion.BONES],
           "joint_radii_m": [.05] * 15}
    return q, rig


def fixture(source_indices, events=(), seats=1, count=61, mocap=False):
    q, rig = rig_fixture()
    poses = np.tile(q, (count, seats, 1, 1))
    lifts = np.full((count, seats), .125)
    source_indices = set(source_indices)
    for frame in range(count):
        for seat in range(seats):
            poses[frame, seat, :, 0] += seat * 3 + (.9 if frame == count - 1 else 0.) * (1 if seat == 0 else -1)
    clip = {"schema": "frwf2.mocap.joint-tracks.v1" if mocap else "frwf2.motion-reference.clip.v1",
            "fps": 60, "frames": [{"source_frame": i if i in source_indices else None} for i in range(count)],
            "events": [{"frame": i} for i in events]}
    return poses, lifts, np.arange(count) / 60, clip, [rig] * seats


class SyntheticTransitionAnchors(unittest.TestCase):
    def refit(self, args):
        return motion._refit_synthetic_phases(*args)

    def test_bridge_reaches_next_source_pose_without_last_tick_snap(self):
        args = fixture({0, 60})
        poses, _, spans = self.refit(args)
        steps = np.linalg.norm(np.diff(poses[:, 0, 0], axis=0), axis=-1)
        self.assertLess(float(steps.max()), .03)
        self.assertEqual(spans[0]["phase_anchor_body_frames"], [0, 60])
        self.assertEqual(spans[0]["start_body_frame"], 1)
        self.assertEqual(spans[0]["end_body_frame_exclusive"], 60)

    def test_source_pose_and_original_projection_receipt_immutable(self):
        args = fixture({0, 30, 60}, seats=2)
        poses, lifts, _ = self.refit(args)
        for index in (0, 30, 60):
            np.testing.assert_array_equal(poses[index], args[0][index])
            np.testing.assert_array_equal(lifts[index], args[1][index])

    def test_authored_event_anchor_and_receipt_immutable(self):
        args = fixture({0, 60}, events=(20, 40))
        args[0][20, 0, :, 2] += .4
        args[0][40, 0, :, 2] -= .2
        poses, lifts, spans = self.refit(args)
        for index in (20, 40):
            np.testing.assert_array_equal(poses[index], args[0][index])
            np.testing.assert_array_equal(lifts[index], args[1][index])
        self.assertEqual(spans[0]["phase_anchor_body_frames"], [0, 20, 40, 60])

    def test_single_generated_frame_is_bridged(self):
        args = fixture({0, 2}, count=3)
        poses, _, spans = self.refit(args)
        self.assertAlmostEqual(poses[1, 0, 0, 0], .45)
        self.assertEqual(spans[0]["phase_anchor_body_frames"], [0, 2])

    def test_leading_and_trailing_spans_preserve_clip_edges(self):
        args = fixture({30})
        poses, lifts, spans = self.refit(args)
        for index in (0, 30, 60):
            np.testing.assert_array_equal(poses[index], args[0][index])
            np.testing.assert_array_equal(lifts[index], args[1][index])
        self.assertEqual([s["phase_anchor_body_frames"] for s in spans], [[0, 30], [30, 60]])

    def test_generated_only_retains_authored_endpoints(self):
        args = fixture(set())
        poses, lifts, spans = self.refit(args)
        np.testing.assert_array_equal(poses[[0, -1]], args[0][[0, -1]])
        np.testing.assert_array_equal(lifts[[0, -1]], args[1][[0, -1]])
        self.assertEqual(spans[0]["phase_anchor_body_frames"], [0, 60])

    def test_source_only_and_supplied_mocap_unchanged(self):
        for args in (fixture(range(61)), fixture(set(), mocap=True)):
            poses, lifts, spans = self.refit(args)
            np.testing.assert_array_equal(poses, args[0])
            np.testing.assert_array_equal(lifts, args[1])
            self.assertEqual(spans, [])

    def test_paired_inverted_aerial_anchor_to_landing(self):
        args = fixture({0, 60}, events=(30,), seats=2)
        # Explicit authored inverted pose, not captured performer motion or collision evidence.
        for seat, angle in enumerate((170, -170)):
            q = args[0][30, seat]
            root = q[0].copy()
            q[:] = Rotation.from_euler("z", angle, degrees=True).apply(q - root) + root
            q[:, 1] += 1.2
        poses, _, spans = self.refit(args)
        np.testing.assert_array_equal(poses[30], args[0][30])
        np.testing.assert_array_equal(poses[60], args[0][60])
        for seat, rig in enumerate(args[4]):
            lengths = np.stack([np.linalg.norm(poses[:, seat, b] - poses[:, seat, a], axis=-1)
                                for a, b in motion.BONES], axis=-1)
            np.testing.assert_allclose(lengths, np.broadcast_to(rig["bone_lengths_m"], lengths.shape), atol=1e-10)
            self.assertGreaterEqual(float((poses[:, seat, :, 1] - np.array(rig["joint_radii_m"])).min()), -1e-10)
        self.assertLess(float(np.linalg.norm(np.diff(poses[-4:, :, 0], axis=0), axis=-1).max()), .03)
        self.assertEqual(spans[0]["phase_anchor_body_frames"], [0, 30, 60])


if __name__ == "__main__":
    unittest.main()
