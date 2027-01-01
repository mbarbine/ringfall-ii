# tests/refinement-video-pipeline/test_angular_continuity.py — Bound source-adjacent torso rotation through generated gaps.
import unittest

import numpy as np
from scipy.spatial.transform import Rotation

from test_synthetic_transition_anchors import fixture, motion, rig_fixture


def rotation_gap(axes, rates, count=31, seats=2):
    q, rig = rig_fixture()
    args = fixture({0, 1, count-2, count-1}, count=count, seats=seats)
    expected = np.empty_like(args[0])
    for seat, (axis, rate) in enumerate(zip(axes, rates)):
        axis = np.asarray(axis, dtype=float)
        axis /= np.linalg.norm(axis)
        root = np.array([seat*3., 3., 0.])
        for tick in range(count):
            expected[tick, seat] = Rotation.from_rotvec(axis*rate*tick).apply(q-q[0])+root
    args[0][:] = expected[0]
    args[0][[0, 1, -2, -1]] = expected[[0, 1, -2, -1]]
    return args, expected


def angular_steps(poses, seat):
    frames = np.asarray([motion._rig_frame(q[seat]) for q in poses])
    return Rotation.from_matrix(np.swapaxes(frames[:-1], -1, -2)@frames[1:]).as_rotvec()


class AngularContinuity(unittest.TestCase):
    def test_paired_oblique_rotation_matches_known_constant_speed(self):
        args, expected = rotation_gap([[1, 2, -3], [-3, 1, 2]], [.052, -.044])
        poses, _, _ = motion._refit_synthetic_phases(*args)
        np.testing.assert_allclose(poses, expected, atol=1e-10)

    def test_adjacent_angular_steps_match_at_both_source_edges(self):
        args, _ = rotation_gap([[1, 2, 3]], [.065], count=21, seats=1)
        poses, _, _ = motion._refit_synthetic_phases(*args)
        steps = angular_steps(poses, 0)
        np.testing.assert_allclose(steps[1], steps[0], atol=1e-10)
        np.testing.assert_allclose(steps[-2], steps[-1], atol=1e-10)

    def test_opposing_source_rotation_uses_original_ease(self):
        args, _ = rotation_gap([[0, 1, 0]], [.05], count=21, seats=1)
        for anchor, neighbor in [(1, 0), (-2, -1)]:
            q = args[0][anchor, 0]
            root = q[0]
            args[0][neighbor, 0] = Rotation.from_rotvec([0., .1 if neighbor==0 else -.1, 0.]).apply(q-root)+root
        poses, _, _ = motion._refit_synthetic_phases(*args)
        expected, _ = motion._transition(args[0][1], args[0][-2], len(poses)-3, args[4], False)
        np.testing.assert_allclose(poses[2:-2], expected, atol=1e-10)

    def test_extreme_angular_velocity_is_bounded_to_short_arc(self):
        args, _ = rotation_gap([[0, 1, 0]], [.02], count=21, seats=1)
        for anchor, neighbor in [(1, 0), (-2, -1)]:
            q = args[0][anchor, 0]
            root = q[0]
            args[0][neighbor, 0] = Rotation.from_rotvec([0., -2. if neighbor==0 else 2., 0.]).apply(q-root)+root
        poses, _, _ = motion._refit_synthetic_phases(*args)
        steps = angular_steps(poses[1:-1], 0)
        self.assertTrue(np.all(steps[:, 1]>=-1e-10))
        self.assertAlmostEqual(float(steps[:, 1].sum()), .36, places=10)
        self.assertGreater(float(steps[0, 1]), .01)

    def test_zero_rotation_and_authored_anchors_stay_unchanged(self):
        args, expected = rotation_gap([[0, 1, 0], [1, 0, 0]], [0., 0.])
        args[3]['events']=[{'frame':15}]
        poses, lifts, spans = motion._refit_synthetic_phases(*args)
        np.testing.assert_allclose(poses, expected, atol=1e-10)
        np.testing.assert_array_equal(lifts[[0, 1, 15, -2, -1]], args[1][[0, 1, 15, -2, -1]])
        self.assertEqual(spans[0]['phase_anchor_body_frames'], [1, 15, 29])

    def test_seeded_reverse_seat_angular_sweep(self):
        rng=np.random.default_rng(7139)
        for i in range(24):
            count=9+i%22
            axes=rng.normal(size=(2,3))
            rates=rng.uniform(.008,.07,size=2)*np.array([1.,-1.])
            with self.subTest(i=i, count=count):
                args, expected=rotation_gap(axes,rates,count=count)
                poses, lifts, _=motion._refit_synthetic_phases(*args)
                np.testing.assert_allclose(poses,expected,atol=1e-10)
                np.testing.assert_array_equal(poses[[0,1,-2,-1]],args[0][[0,1,-2,-1]])
                np.testing.assert_array_equal(lifts[[0,1,-2,-1]],args[1][[0,1,-2,-1]])
                lengths=np.stack([np.linalg.norm(poses[...,b,:]-poses[...,a,:],axis=-1) for a,b in motion.BONES],axis=-1)
                np.testing.assert_allclose(lengths,np.broadcast_to(args[4][0]['bone_lengths_m'],lengths.shape),atol=1e-10)
                self.assertGreaterEqual(float((poses[...,1]-np.array(args[4][0]['joint_radii_m'])).min()),-1e-10)


if __name__ == '__main__':
    unittest.main()
