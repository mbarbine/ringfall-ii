"""Regenerate the retained derivative without a source file or a new evidence deadline."""
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools/dockyard'))
sys.path.insert(0,str(ROOT/'tools/refinement-video'))
import movement

FIXTURES = Path(__file__).parent/'fixtures'
NOTES = FIXTURES/'inverted-lift.asc'


class MovementReview(unittest.TestCase):
    def test_derived_clock_and_evidence(self):
        track = movement.compile_track(None,NOTES)
        self.assertEqual(track,movement.compile_track(None,NOTES))
        self.assertFalse(track['training_eligible'])
        self.assertFalse(track['runtime_promoted'])
        self.assertEqual(track['depth'],'authored')
        self.assertNotIn('intake',track)
        self.assertNotIn('expires_at',track)
        rows = track['samples']
        self.assertEqual((track['marker'],track['cut'],len(rows)),(54,50,125))
        self.assertEqual([rows[j]['actors'][1]['pelvis']['basis'] for j in (0,1,100)],
                         ['image-proxy','interpolated','authored'])
        for t,row in enumerate(rows):
            self.assertEqual(row['frame'],t//2)
            self.assertAlmostEqual(row['pts'],t/60)
            for actor in row['actors']:
                self.assertEqual(set(actor),set(movement.POINTS))
                for point in actor.values():
                    self.assertTrue(all(math.isfinite(x) for x in point['xyz']))
                    if row['frame']>=track['cut']:
                        self.assertEqual(point['basis'],'authored')
        peak = rows[88]['actors'][1]
        self.assertTrue(all(peak[k]['xyz'][1]>peak['pelvis']['xyz'][1]
                            for k in ('leftFoot','rightFoot')))
        used = {f for role in track['raw'].values() for seq in role.values() for f,*_ in seq}
        holdout = json.loads((FIXTURES/'holdout.json').read_text())
        self.assertTrue(set(map(int,holdout)).isdisjoint(used))

    def test_refuse_bad_claims(self):
        notes = NOTES.read_text()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/'invalid.asc'
            for before,after in [('54,A','54,O'),('DERIVED','f'*64),('6,O','0,O'),
                                 ('101 150','nan 150'),('B pelvis','B missing')]:
                with self.subTest(before=before):
                    self.assertIn(before,notes)
                    path.write_text(notes.replace(before,after,1))
                    with self.assertRaises(ValueError):
                        movement.compile_track(None,path)

    def test_live_timestamp_gap_and_mismatched_hash(self):
        digest = 'c'*64
        data = dict(source_sha256=digest, windows=[dict(id='Late-slam',start=0,end=63,marker=54)],
                    pts_s=[j/30 for j in range(63)],flags=[dict(frame=2,reasons=['timestamp-gap'])])
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/'live.asc'
            path.write_text(NOTES.read_text().replace('DERIVED',digest))
            with self.assertRaisesRegex(ValueError,'timestamp'):
                movement.compile_track(data,path)
            with self.assertRaisesRegex(ValueError,'source'):
                movement.compile_track(data,NOTES)

    def test_portable_matches_scientific_backend_when_present(self):
        try:
            import scipy
        except ModuleNotFoundError:
            self.skipTest('SciPy unavailable')
        times = [0,.03,.12,.15,.3]
        xyz = [(z,2-z,1.) for z in (0.,.1,.1,-1.,2.)]
        clock = [n/60 for n in range(19)]
        for a,b in zip(movement._resample(times,xyz,clock,True),movement._resample(times,xyz,clock,False)):
            for v,w in zip(a,b):
                self.assertAlmostEqual(v,w,places=11)
