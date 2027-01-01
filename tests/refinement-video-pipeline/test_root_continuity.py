# tests/refinement-video-pipeline/test_root_continuity.py — Verify bounded source-edge root continuity.
import unittest

import numpy as np

from test_synthetic_transition_anchors import fixture, motion


def linear_gap(velocity, count=21, events=()):
    velocity = np.asarray(velocity, dtype=float)
    args = fixture({0, 1, count-2, count-1}, count=count, seats=len(velocity), events=events)
    poses = args[0]
    origin = poses[0].copy()
    origin[..., 1] += 2.
    expected = origin[None, ...] + np.arange(count)[:, None, None, None] * velocity[None, :, None, :]
    poses[:] = origin
    poses[[0, 1, count-2, count-1]] = expected[[0, 1, count-2, count-1]]
    return args, expected


class RootContinuity(unittest.TestCase):
    def test_paired_constant_velocity_crosses_generated_gap(self):
        args, expected = linear_gap([[.035, .005, -.02], [-.025, -.004, .03]])
        poses, _, _ = motion._refit_synthetic_phases(*args)
        np.testing.assert_allclose(poses[..., 0, :], expected[..., 0, :], atol=1e-10)

    def test_incoming_and_outgoing_tick_displacements_match(self):
        args, _ = linear_gap([[.04, 0, .015]])
        poses, _, _ = motion._refit_synthetic_phases(*args)
        steps = np.diff(poses[:, 0, 0], axis=0)
        np.testing.assert_allclose(steps[1], steps[0], atol=1e-10)
        np.testing.assert_allclose(steps[-2], steps[-1], atol=1e-10)

    def test_one_sided_source_velocity_is_retained_without_overshoot(self):
        args, _ = linear_gap([[.03, 0, 0]], count=61)
        args[3]['frames'][-1]['source_frame'] = None
        args[3]['frames'][-2]['source_frame'] = None
        args[0][-1, 0, :, 0] = args[0][1, 0, :, 0] + 1.8
        poses, _, _ = motion._refit_synthetic_phases(*args)
        roots = poses[:, 0, 0, 0]
        self.assertAlmostEqual(roots[2]-roots[1], .03, delta=.0001)
        self.assertTrue(np.all(np.diff(roots) >= -1e-12))
        self.assertLessEqual(float(roots.max()), float(roots[-1])+1e-12)

    def test_opposed_velocities_do_not_reverse_or_overshoot_gap(self):
        args, _ = linear_gap([[.05, 0, 0]])
        args[0][0, 0, :, 0] += .2
        args[0][-1, 0, :, 0] -= .2
        poses, _, _ = motion._refit_synthetic_phases(*args)
        roots = poses[1:-1, 0, 0, 0]
        u = np.linspace(0, 1, len(roots))
        expected = roots[0] + (roots[-1]-roots[0])*(6*u**5-15*u**4+10*u**3)
        np.testing.assert_allclose(roots, expected, atol=1e-10)

    def test_extreme_source_velocities_are_bounded(self):
        args, _ = linear_gap([[.02, 0, 0]])
        args[0][0, 0, :, 0] -= 10.
        args[0][-1, 0, :, 0] += 10.
        poses, _, _ = motion._refit_synthetic_phases(*args)
        roots = poses[1:-1, 0, 0, 0]
        self.assertTrue(np.all(np.diff(roots) >= -1e-12))
        self.assertAlmostEqual(float(roots.min()), float(roots[0]))
        self.assertAlmostEqual(float(roots.max()), float(roots[-1]))
        # Retain a bounded nonzero entrance instead of stopping artificially.
        self.assertGreater(float(roots[1]-roots[0]), .01)

    def test_authored_event_and_source_receipts_are_immutable(self):
        args, _ = linear_gap([[.03, 0, .02]], events=(10,))
        args[0][10, 0, :, 0] += .21
        args[0][10, 0, :, 2] += .12
        poses, lifts, spans = motion._refit_synthetic_phases(*args)
        anchors = [0, 1, 10, 19, 20]
        np.testing.assert_array_equal(poses[anchors], args[0][anchors])
        np.testing.assert_array_equal(lifts[anchors], args[1][anchors])
        self.assertEqual(spans[0]['phase_anchor_body_frames'], [1, 10, 19])

    def test_seeded_reverse_seat_root_continuity_sweep(self):
        rng = np.random.default_rng(20261231)
        for index in range(32):
            count = 7 + index % 19
            velocity = rng.uniform(-.04, .04, (2, 3))
            with self.subTest(index=index, count=count):
                args, expected = linear_gap(velocity, count=count)
                poses, lifts, _ = motion._refit_synthetic_phases(*args)
                np.testing.assert_allclose(poses[..., 0, :], expected[..., 0, :], atol=1e-10)
                np.testing.assert_array_equal(poses[[0, 1, -2, -1]], args[0][[0, 1, -2, -1]])
                np.testing.assert_array_equal(lifts[[0, 1, -2, -1]], args[1][[0, 1, -2, -1]])
                lengths = np.stack([np.linalg.norm(poses[..., b, :] - poses[..., a, :], axis=-1)
                                    for a, b in motion.BONES], axis=-1)
                np.testing.assert_allclose(lengths, np.broadcast_to(args[4][0]['bone_lengths_m'], lengths.shape), atol=1e-10)
                self.assertGreaterEqual(float((poses[..., 1] - np.array(args[4][0]['joint_radii_m'])).min()), -1e-10)


if __name__ == '__main__':
    unittest.main()
