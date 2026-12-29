"""Independent image-space, clock and identity tests. No footage or model download."""
import unittest

import numpy as np

from test_packet import packet
from evidence import trials, phase_at
from tracking import raster, predict


class GapTrials(unittest.TestCase):
    def test_uneven_clock_and_unique_translation(self):
        rng=np.random.default_rng(14)
        image=rng.integers(0,256,size=(120,160),dtype=np.uint8)
        run=(image,np.roll(image,2,axis=1),np.roll(image,6,axis=1))
        result=predict(run,[52.,61.],[58.,61.],[5.,5.02,5.06])
        self.assertEqual(result['status'],'proposal')
        np.testing.assert_allclose(result['prediction'],[54,61],atol=.08)
        self.assertLess(result['roundtrip_px'],.25)
        for times in ([5,5,5.03],[5.06,5.03,5],[1,1.02,1.11]):
            self.assertEqual(predict(run,[52,61],[58,61],times)['status'],'timing')
        self.assertEqual(predict(run,[52,61],[104,61],[1,1.02,1.04])['status'],'fast')

    def test_low_texture_repetition_and_occlusion(self):
        rng=np.random.default_rng(44)
        unique=rng.integers(0,256,(96,128),dtype=np.uint8)
        flat=np.full_like(unique,80)
        tiled=np.tile(rng.integers(0,256,(4,4),dtype=np.uint8),(24,32))
        for images in [(flat,)*3,(tiled,)*3,(unique,flat,unique)]:
            self.assertNotEqual(predict(images,[50,49],[50,49],[6,6.03,6.06])['status'],'proposal')

    def test_actor_crossing_boundary_and_support(self):
        pts=[i*.025 for i in range(40)]
        names=['A','B']
        anchors={'Approach':0,'Tie-up':12,'Lift':15,'Impact':18,'Both ready':39}
        self.assertEqual(phase_at(17,anchors),'Lift')
        self.assertEqual(phase_at(19,anchors),'Recovery')
        self.assertEqual(phase_at(40,anchors),'outside_after')
        visible={(i,a,j):[50+200*s,100] for i in range(len(pts))
                 for s,a in enumerate(names) for j in packet.JOINTS}
        def collect():
            return trials(pts,anchors,{5},visible,set(),names,False,[320,180])[0]
        schedule=collect()
        self.assertTrue(schedule)
        self.assertFalse(set(schedule).intersection({0,4,5,6,10,12,16,20,39}))
        # Remove a real observation. It must not become a test with known truth.
        for t in range(40):
            del visible[t,'A','head']
        self.assertFalse(any(r['actor']=='A' and r['joint']=='head' for group in collect().values() for r in group))
        for t in range(40):
            for joint in packet.JOINTS:
                visible[t,'B',joint]=[52,100]
        self.assertFalse(collect())

    def test_swept_crossings_abstain_without_reading_withheld_target(self):
        p,q=[110,80],[113,80]
        far=[([200,80],[200,80]) for _ in range(8)]
        self.assertFalse(packet.crossing(p,q,far,400))
        self.assertTrue(packet.crossing(p,q,far[:-1],400))
        self.assertTrue(packet.crossing(p,q,far+[([90,80],[135,80])],400))
        pts=[i/30 for i in range(8)]
        visible={(i,a,j):[110+1.5*i+100*s,80] for i in range(8)
                 for s,a in enumerate(['A','B']) for j in packet.JOINTS}
        def keep():
            schedule=trials(pts,{'Approach':0,'Tie-up':7},set(),visible,set(),['A','B'],True,[320,180])[0]
            return any(r['actor']=='A' and r['joint']=='head' for r in schedule.get(2,[]))
        self.assertTrue(keep())
        visible[2,'A','head']=[211,79]  # withheld truth cannot influence its own test
        self.assertTrue(keep())
        visible[2,'B','pelvis']=[113,83]
        self.assertFalse(keep())
        visible[2,'B','pelvis']=[213,80]
        visible[0,'A','head']=[120,80]
        self.assertFalse(keep())

    def test_skipped_source_edge_and_contact_clock(self):
        pts=[0,.025,.055,.10]
        p={(n,a,j):(50+200*s,100,'manual','E') for n in range(4)
           for s,a in enumerate(['A','B']) for j in packet.JOINTS}
        def hold(): return packet.edge_hold(p,'A','head','B',0,3,'E',pts,400,set(),.05)
        self.assertIsNone(hold())
        self.assertEqual(packet.edge_hold(p,'A','head','B',2,3,'E',pts,400,set(),.04),'timing or shot')
        p[1,'B','head']=(23,100,'manual','E')
        self.assertEqual(hold(),'ambiguous crossing')
        del p[1,'A','head']
        self.assertEqual(hold(),'unsupported endpoint')

    def test_aspect_and_display_rotation(self):
        meta=dict(display_width=720,display_height=480,display_rotation_degrees=0,sample_aspect_ratio='8:9')
        shape,scale=raster(meta)
        self.assertEqual(shape,[640,480])
        np.testing.assert_allclose(scale,[8/9,1])
        shape,scale=raster(dict(meta,display_width=480,display_height=720,display_rotation_degrees=-90))
        self.assertEqual(shape,[480,640])
        np.testing.assert_allclose(scale,[1,8/9])
        self.assertEqual(max(raster(dict(meta,display_width=4320,display_height=7680))[0]),768)
        with self.assertRaises(ValueError):
            raster(dict(meta,sample_aspect_ratio='N/A'))

    def test_rapid_reversal_and_adjacent_pts(self):
        pts={(n,'A','head'):(x,1,'manual','E') for n,x in enumerate([8,13,9,7])}
        self.assertTrue(packet.abrupt(pts,'A','head',1,2,pts[1,'A','head'],pts[2,'A','head'],set(),'E'))
        self.assertFalse(packet.abrupt(pts,'A','head',1,2,pts[1,'A','head'],pts[2,'A','head'],{1},'E'))
        sample=packet.sample_point(pts,[1.5,1.53,1.57,1.63],1.25,'A','head',set(),.05)
        self.assertAlmostEqual(sample['correction_from_nearest_px'],1.)
        self.assertEqual(sample['endpoint_pts_s'],[1.53,1.57])
        self.assertIsNone(sample['confidence'])
        self.assertIsNone(sample['upstream_interpolation_span_s'])

class CellReview(unittest.TestCase):
    def test_motion_noise_and_boundaries(self):
        from grid import stream, restore
        x=np.full((36,64),50,dtype=np.uint8)
        x[:,32:]=200
        self.assertLess(abs(restore(x).mean()-125),.01)
        self.assertGreater(restore(x)[0,32]-restore(x)[0,31],145)
        a=list(stream([x,x+1,x+40,x,x],[0,.03,.06,.09,.3],{3}))
        self.assertLess(a[1][1],a[1][0])
        self.assertGreater(a[2][1],35)
        self.assertEqual(a[3:],[None,None])
        with self.assertRaises(ValueError):
            list(stream([x],[0,.03],set()))
