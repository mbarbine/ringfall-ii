# tests/refinement-video-pipeline/test_paired_torso_half_turn.py — Preserve exact reverse arcs with simultaneous root and hip motion.
import unittest

import numpy as np
from scipy.spatial.transform import Rotation

from test_synthetic_transition_anchors import motion, rig_fixture


class PairedTorsoHalfTurn(unittest.TestCase):
    def assert_reversible(self, axis, angle):
        pose, rig = rig_fixture()
        start = np.tile(pose - pose[0], (2, 1, 1)) + np.array([[0., 3., 0.], [3., 3., 0.]])[:, None, :]
        delta = np.array([[.8, .2, -.4], [-.6, -.1, .9]])
        end = start.copy()
        axis = np.asarray(axis, dtype=float)
        axis /= np.linalg.norm(axis)
        count = 60
        for seat in range(2):
            direction = -1 if seat else 1
            turn = Rotation.from_rotvec(axis * np.deg2rad(angle) * direction)
            end[seat] = turn.apply(start[seat] - start[seat, 0]) + start[seat, 0] + delta[seat]
            hip = Rotation.from_rotvec(turn.apply([0, 1, 0]) * np.pi * direction)
            end[seat, 9:] = hip.apply(end[seat, 9:] - end[seat, 0]) + end[seat, 0]
        velocity = delta / count
        forward, lifts = motion._transition(start, end, count, [rig] * 2, True, (velocity, velocity))
        backward, reverse_lifts = motion._transition(end, start, count, [rig] * 2, True, (-velocity, -velocity))
        np.testing.assert_allclose(forward[1:], backward[:0:-1], atol=1e-10)
        np.testing.assert_allclose(lifts[1:], reverse_lifts[:0:-1], atol=1e-10)
        np.testing.assert_allclose(forward[..., 0, :], start[None, :, 0, :] + np.arange(count)[:, None, None] * velocity, atol=1e-10)
        lengths = np.stack([np.linalg.norm(forward[..., b, :] - forward[..., a, :], axis=-1)
                            for a, b in motion.BONES], axis=-1)
        np.testing.assert_allclose(lengths, np.broadcast_to(rig['bone_lengths_m'], lengths.shape), atol=1e-10)

    def test_exact_yaw_half_turn(self):
        self.assert_reversible([0, 1, 0], 180.)

    def test_exact_roll_half_turn(self):
        self.assert_reversible([0, 0, 1], 180.)

    def test_exact_pitch_and_oblique_half_turns(self):
        for axis in ([1, 0, 0], [1, 2, 3], [3, -1, 2]):
            with self.subTest(axis=axis):
                self.assert_reversible(axis, 180.)

    def test_near_half_turns_preserve_short_arc_reversal(self):
        for axis in ([1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 2, 3], [3, -1, 2]):
            for angle in (179.999, 180.001):
                with self.subTest(axis=axis, angle=angle):
                    self.assert_reversible(axis, angle)


if __name__ == '__main__':
    unittest.main()
