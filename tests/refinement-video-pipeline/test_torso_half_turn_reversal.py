# tests/refinement-video-pipeline/test_torso_half_turn_reversal.py — Qualify reversible ambiguous torso arcs.
import unittest

import numpy as np
from scipy.spatial.transform import Rotation

from test_synthetic_transition_anchors import motion, rig_fixture


def paired_pose(axis, angle, height=3., initial=None):
    q, rig = rig_fixture()
    q = q - q[0]
    initial = Rotation.identity() if initial is None else initial
    start = np.stack([initial.apply(q), initial.apply(q)])
    roots = np.array([[0., height, 0.], [3., height, 0.]])
    start += roots[:, None, :]
    axis = np.asarray(axis, dtype=float)
    axis /= np.linalg.norm(axis)
    turns = Rotation.from_rotvec(np.stack([axis, -axis]) * np.deg2rad(angle))
    end = np.stack([turns[i].apply(start[i] - roots[i]) + roots[i] for i in range(2)])
    end += np.array([[.3, 0., .1], [-.2, 0., -.1]])[:, None, :]
    return start, end, [rig, rig], turns


class TorsoHalfTurnReversal(unittest.TestCase):
    def assert_reversible(self, axis, angle, height=3., initial=None):
        start, end, rigs, _ = paired_pose(axis, angle, height, initial)
        forward, lifts = motion._transition(start, end, 60, rigs, True)
        reverse, reverse_lifts = motion._transition(end, start, 60, rigs, True)
        np.testing.assert_allclose(forward[1:], reverse[:0:-1], atol=1e-10)
        np.testing.assert_allclose(lifts[1:], reverse_lifts[:0:-1], atol=1e-10)
        lengths = np.stack([np.linalg.norm(forward[..., b, :] - forward[..., a, :], axis=-1)
                            for a, b in motion.BONES], axis=-1)
        np.testing.assert_allclose(lengths, np.broadcast_to(rigs[0]['bone_lengths_m'], lengths.shape), atol=1e-10)
        self.assertGreaterEqual(float((forward[..., 1] - np.array(rigs[0]['joint_radii_m'])).min()), -1e-10)

    def test_oblique_exact_half_turn_both_seats(self):
        self.assert_reversible([1, 2, 3], 180.)

    def test_oblique_exact_half_turn_with_floor_projection(self):
        self.assert_reversible([1, 2, 3], 180., height=.2)

    def test_seeded_half_turn_reverse_sweep(self):
        rng = np.random.default_rng(20270101)
        for index in range(12):
            axis = rng.normal(size=3)
            initial = Rotation.from_rotvec(rng.uniform(-1., 1., 3))
            with self.subTest(index=index):
                self.assert_reversible(axis, 180., initial=initial)

    def test_near_half_turn_preserves_shortest_rigid_path(self):
        for angle in (179.999, -179.999, 65.):
            with self.subTest(angle=angle):
                start, end, rigs, turns = paired_pose([1, 2, 3], angle)
                poses, lifts = motion._transition(start, end, 60, rigs, True)
                for tick in (0, 15, 30, 45, 59):
                    u = tick / 60
                    eased = 6*u**5 - 15*u**4 + 10*u**3
                    for seat in range(2):
                        expected = Rotation.from_rotvec(turns[seat].as_rotvec() * eased).apply(start[seat] - start[seat, 0])
                        np.testing.assert_allclose(poses[tick, seat] - poses[tick, seat, 0], expected, atol=1e-10)
                np.testing.assert_array_equal(lifts, np.zeros_like(lifts))


if __name__ == '__main__':
    unittest.main()
