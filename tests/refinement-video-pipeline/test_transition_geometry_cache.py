# tests/refinement-video-pipeline/test_transition_geometry_cache.py — Keep invariant rig reads per actor, not per frame.
import collections
import unittest

import numpy as np
from scipy.spatial.transform import Rotation

from test_synthetic_transition_anchors import motion, rig_fixture


class CountingRig(dict):
    def __init__(self, rig):
        super().__init__(rig)
        self.reads = collections.Counter()

    def __getitem__(self, key):
        self.reads[key] += 1
        return super().__getitem__(key)


class TransitionGeometryCache(unittest.TestCase):
    def test_paired_rigs_read_invariant_geometry_once(self):
        q, rig = rig_fixture()
        for count in (12, 60):
            with self.subTest(count=count):
                rigs = [CountingRig(rig), CountingRig(rig)]
                start = np.stack((q, q + [3., 0., 0.]))
                end = start + np.array([[.2, 0., .1], [-.3, 0., .2]])[:, None, :]
                poses, lifts = motion._transition(start, end, count, rigs, True)
                self.assertEqual(poses.shape, (count, 2, 15, 3))
                self.assertEqual(lifts.shape, (count, 2))
                for observed in rigs:
                    self.assertEqual(observed.reads, collections.Counter({key: 1 for key in rig}))

    def test_reversible_twist_and_root_tangents_with_fixed_rigs(self):
        q, rig = rig_fixture()
        q = q - q[0] + [0., 3., 0.]
        start = np.stack((q, q + [3., 0., 0.]))
        end = start.copy()
        for seat, angle in enumerate((160., -160.)):
            root = end[seat, 0].copy()
            end[seat, 9:] = Rotation.from_euler('y', angle, degrees=True).apply(end[seat, 9:] - root) + root
        delta = np.array([[.6, 0., .2], [-.4, 0., -.3]])
        end += delta[:, None, :]
        velocity = delta / 60
        a, lifts_a = motion._transition(start, end, 60, [rig, rig], True, (velocity, velocity))
        b, lifts_b = motion._transition(end, start, 60, [rig, rig], True, (-velocity, -velocity))
        np.testing.assert_allclose(a[1:], b[:0:-1], atol=1e-10)
        np.testing.assert_allclose(lifts_a[1:], lifts_b[:0:-1], atol=1e-10)
        np.testing.assert_allclose(a[..., 0, :], start[None, :, 0, :] + np.arange(60)[:, None, None] * velocity[None], atol=1e-10)


if __name__ == '__main__':
    unittest.main()
