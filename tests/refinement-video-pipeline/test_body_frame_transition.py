# tests/refinement-video-pipeline/test_body_frame_transition.py — Qualify torso-relative authored rotation.
import unittest

import numpy as np
from scipy.spatial.transform import Rotation

from test_synthetic_transition_anchors import motion, rig_fixture


class BodyFrameTransition(unittest.TestCase):
    def sample(self, axis, degrees, seats=1, height=3., articulate=False):
        pose, rig = rig_fixture()
        axis = np.array(axis, dtype=float)
        axis /= np.linalg.norm(axis)
        start = np.tile(pose - pose[0], (seats, 1, 1))
        start += np.array([[seat * 3., height, 0.] for seat in range(seats)])[:, None, :]
        end = start.copy()
        vectors = []
        for seat in range(seats):
            vector = axis * np.deg2rad(degrees) * (-1 if seat else 1)
            vectors.append(vector)
            if articulate:
                # Change one forearm direction by 90 degrees in the initial torso frame.
                end[seat, 5] = end[seat, 4] + np.array([0., 0., -.25])
            root = end[seat, 0].copy()
            end[seat] = Rotation.from_rotvec(vector).apply(end[seat] - root) + root
        poses, lifts = motion._transition(start, end, 60, [rig] * seats, True)
        return start, end, poses, lifts, vectors, rig

    def assert_rigid(self, axis, degrees, seats=1):
        start, end, poses, lifts, vectors, _ = self.sample(axis, degrees, seats)
        for tick in range(60):
            u = tick / 60
            eased = 6*u**5 - 15*u**4 + 10*u**3
            for seat, vector in enumerate(vectors):
                expected = Rotation.from_rotvec(vector * eased).apply(start[seat] - start[seat, 0])
                np.testing.assert_allclose(poses[tick, seat] - poses[tick, seat, 0], expected, atol=1e-10)
        np.testing.assert_array_equal(lifts, np.zeros_like(lifts))

    def test_oblique_aerial_roll_preserves_local_pose(self):
        self.assert_rigid([1, 2, 3], 160)

    def test_reverse_seat_oblique_rotation_preserves_local_pose(self):
        self.assert_rigid([3, -1, 2], 175, seats=2)

    def test_partial_twist_preserves_local_pose(self):
        self.assert_rigid([1, 1, 0], 65)

    def test_articulated_forearm_is_blended_in_rotating_torso_frame(self):
        _, _, poses, _, vectors, _ = self.sample([1, 2, 3], 150, articulate=True)
        local = Rotation.from_rotvec(-vectors[0] * .5).apply(poses[30, 0, 5] - poses[30, 0, 4])
        expected = np.array([-1., 0., -1.]) * .25 / np.sqrt(2.)
        np.testing.assert_allclose(local, expected, atol=1e-10)

    def test_stationary_torso_retains_articulated_forearm_blend(self):
        _, _, poses, _, _, _ = self.sample([1, 2, 3], 0, articulate=True)
        expected = np.array([-1., 0., -1.]) * .25 / np.sqrt(2.)
        np.testing.assert_allclose(poses[30, 0, 5] - poses[30, 0, 4], expected, atol=1e-10)

    def test_floor_projection_and_fixed_lengths_remain_valid(self):
        _, _, poses, lifts, _, rig = self.sample([1, 2, 3], 160, seats=2, height=.2)
        self.assertGreater(float(lifts.max()), 0.)
        self.assertGreaterEqual(float((poses[..., 1] - np.array(rig["joint_radii_m"])).min()), -1e-10)
        lengths = np.stack([np.linalg.norm(poses[..., b, :] - poses[..., a, :], axis=-1)
                            for a, b in motion.BONES], axis=-1)
        np.testing.assert_allclose(lengths, np.broadcast_to(rig["bone_lengths_m"], lengths.shape), atol=1e-10)


if __name__ == "__main__":
    unittest.main()
