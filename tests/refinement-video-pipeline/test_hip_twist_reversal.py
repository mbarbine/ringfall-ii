# tests/refinement-video-pipeline/test_hip_twist_reversal.py — Verify paired generated hip turns are time-reversible.
import unittest

import numpy as np
from scipy.spatial.transform import Rotation

from test_synthetic_transition_anchors import motion, rig_fixture


def sample(degrees, seats=2, height=3.):
    pose, rig = rig_fixture()
    start = np.tile(pose - pose[0], (seats, 1, 1))
    start += np.array([[seat * 3., height, 0.] for seat in range(seats)])[:, None, :]
    end = start.copy()
    for seat in range(seats):
        root = start[seat, 0]
        turn = Rotation.from_euler('y', degrees * (-1 if seat else 1), degrees=True)
        end[seat, 9:] = turn.apply(start[seat, 9:] - root) + root
    forward, lifts = motion._transition(start, end, 60, [rig] * seats, True)
    reverse, reverse_lifts = motion._transition(end, start, 60, [rig] * seats, True)
    return forward, reverse, lifts, reverse_lifts, rig


class HipTwistReversal(unittest.TestCase):
    def assert_reversible(self, degrees, height=3.):
        forward, reverse, lifts, reverse_lifts, rig = sample(degrees, height=height)
        np.testing.assert_allclose(forward[1:], reverse[:0:-1], atol=1e-10)
        np.testing.assert_allclose(lifts[1:], reverse_lifts[:0:-1], atol=1e-10)
        lengths = np.stack([np.linalg.norm(forward[..., b, :] - forward[..., a, :], axis=-1)
                            for a, b in motion.BONES], axis=-1)
        np.testing.assert_allclose(lengths, np.broadcast_to(rig['bone_lengths_m'], lengths.shape), atol=1e-10)
        self.assertGreaterEqual(float((forward[..., 1] - np.array(rig['joint_radii_m'])).min()), -1e-10)

    def test_exact_half_turn_both_seats(self):
        self.assert_reversible(180.)

    def test_near_half_turn_both_directions(self):
        for angle in (179.999, -179.999):
            with self.subTest(angle=angle):
                self.assert_reversible(angle)

    def test_exact_half_turn_with_floor_projection(self):
        self.assert_reversible(180., height=.2)

    def test_small_twist_keeps_existing_short_arc(self):
        self.assert_reversible(35.)


if __name__ == '__main__':
    unittest.main()
