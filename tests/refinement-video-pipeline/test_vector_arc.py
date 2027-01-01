# tests/refinement-video-pipeline/test_vector_arc.py — Near-antipodal direction and reverse-route continuity.
import math
import unittest

import numpy as np
from test_synthetic_transition_anchors import motion, rig_fixture


class VectorArc(unittest.TestCase):
    def test_near_antipodal_direction_follows_actual_endpoint_plane(self):
        start = np.array([1., 0., 0.])
        epsilon = 1e-5
        for sign in (-1, 1):
            end = np.array([-math.cos(epsilon), sign * math.sin(epsilon), 0.])
            for u in (.25, .5, .75, 1.):
                angle = u * (math.pi - epsilon)
                expected = np.array([math.cos(angle), sign * math.sin(angle), 0.])
                np.testing.assert_allclose(motion._slerp_vector(start, end, u), expected, atol=1e-10)

    def test_near_antipodal_direction_is_reversible(self):
        start = np.array([1., 0., 0.])
        end = np.array([-1., 1e-5, 2e-5])
        for u in (.1, .25, .5, .9):
            np.testing.assert_allclose(motion._slerp_vector(start, end, u),
                                       motion._slerp_vector(end, start, 1-u), atol=1e-10)

    def test_exact_antipodal_direction_is_reversible_and_unit_length(self):
        for start in (np.array([1., 0., 0.]), np.array([1., 2., 3.])):
            for u in (.1, .25, .5, .9):
                a = motion._slerp_vector(start, -start, u)
                b = motion._slerp_vector(-start, start, 1-u)
                np.testing.assert_allclose(a, b, atol=1e-10)
                self.assertAlmostEqual(float(np.linalg.norm(a)), 1.)

    def test_paired_forearms_follow_authored_bend_plane(self):
        q, rig = rig_fixture()
        start = np.tile(q, (2, 1, 1)) + np.array([[0., 2., 0.], [3., 2., 0.]])[:, None, :]
        end = start.copy()
        epsilon = 1e-5
        for seat, sign in enumerate((-1, 1)):
            end[seat, 5] = end[seat, 4] + .25 * np.array([math.cos(epsilon), 0., sign * math.sin(epsilon)])
        poses, _ = motion._transition(start, end, 60, [rig, rig], True)
        angle = .5 * (math.pi - epsilon)
        for seat, sign in enumerate((-1, 1)):
            expected = .25 * np.array([-math.cos(angle), 0., sign * math.sin(angle)])
            np.testing.assert_allclose(poses[30, seat, 5]-poses[30, seat, 4], expected, atol=1e-10)

    def test_parallel_and_oblique_interpolation_remain_normalized(self):
        start = np.array([2., 0., 0.])
        for end in (np.array([3., 0., 0.]), np.array([1., 1., 0.])):
            for u in (0., .25, .5, 1.):
                self.assertAlmostEqual(float(np.linalg.norm(motion._slerp_vector(start, end, u))), 1.)
            np.testing.assert_allclose(motion._slerp_vector(start, end, 1.), end / np.linalg.norm(end), atol=1e-10)


if __name__ == "__main__":
    unittest.main()
