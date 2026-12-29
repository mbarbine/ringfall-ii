"""Unannotated image review stays independent of any performer or simulator."""
import copy
import csv
from datetime import datetime, timezone, timedelta
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'tools/dockyard'))
import pipeline
import intake
from integrity import digest, load_json


def sample_spec(source,expiry):
    return {'schema':intake.SOURCE,'source_sha256':digest(source),'size':[320,180],
            'expires_at':expiry,'windows':[
                {'id':'attempt','start':0,'marker':27,'end':56,'uncertainty':2},
                {'id':'second','start':60,'marker':88,'end':120,'uncertainty':4}]}


class TestIntake(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.deadline=(datetime.now(timezone.utc)+timedelta(hours=1)).isoformat()

    def test_unannotated_v2_decode_identity_and_hold(self):
        media=self.root/'silent.mp4'
        subprocess.run(['ffmpeg','-nostdin','-v','error','-n','-f','lavfi','-i',
                        'testsrc2=size=320x180:rate=30:duration=4','-an','-c:v','libx264',
                        '-pix_fmt','yuv420p',str(media)],check=True)
        spec=sample_spec(media,self.deadline)
        out=pipeline.new_folder(self.root/'job',[media])
        result=intake.measure(out,media,spec,pipeline.write,pipeline.git('rev-parse','HEAD'))
        self.assertEqual(result['frames'],120)
        self.assertEqual(result['pose_frames'],0)
        self.assertFalse(result['training_eligible'])
        self.assertEqual(result,intake.verify_intake(out))
        self.assertFalse((out/'video/keypoints.csv').stat().st_size)
        self.assertFalse(list(out.rglob('*.mp4')))
        packet=load_json(out/'intake.json')
        self.assertIsNone(packet['rig_binding'])
        self.assertEqual(packet['windows'],spec['windows'])
        self.assertFalse(packet['rights_verified'])
        packet['pose_frames']=1
        (out/'intake.json').write_text(json.dumps(packet))
        with self.assertRaises(ValueError):
            intake.verify_intake(out)
        with self.assertRaises(ValueError):
            intake.measure(pipeline.new_folder(self.root/'other',[media]),media,
                           dict(spec,source_sha256='a'*64),pipeline.write,'unknown')

    def test_windows_fail_closed(self):
        spec=sample_spec(Path(__file__),self.deadline)
        intake.validate_spec(spec,120)
        for field,value in [('start',17),('end',121),('marker',-1),('uncertainty',0),('id','attempt'),
                            ('marker',True),('uncertainty',40),('end',89),('id','/private'),('poses',1)]:
            bad=copy.deepcopy(spec)
            bad['windows'][1][field]=value
            with self.subTest(field=field,value=value),self.assertRaises(ValueError):
                intake.validate_spec(bad,120)
        for bad in [dict(spec,expires_at='2020-01-01T00:00:00Z'),dict(spec,training_eligible=True)]:
            with self.assertRaises(ValueError):
                intake.validate_spec(bad,120)

    def test_flash_return_and_similarly_lit_cuts_are_independent_guards(self):
        # Artificial sequence. Preserve both sides of a one-frame flare even
        # when the v2 peak finder collapsed them. Check a new angle too.
        path=self.root/'frames.csv'
        pts=[round(4+n*.03,3) for n in range(24)]
        pts[-1]+=1
        meta=dict(pts_s=pts,gap_candidate_frames=[23])
        shots=dict(cuts=[dict(frame=6)])
        with path.open('w',newline='') as stream:
            table=csv.writer(stream)
            table.writerow(['source_frame','pts_s','cut_candidate','mean_gray_0_255',
                            'mean_abs_frame_delta_0_255','histogram_bhattacharyya_distance'])
            for n,t in enumerate(pts):
                flash=n in (6,7)
                table.writerow([n,t,flash,120 if n==6 else 40,80 if flash else 26 if n in (3,16) else 5,
                                .51 if flash else .15 if n==16 else .02])
        flags={f['frame']:f['reasons'] for f in intake.boundary_flags(meta,shots,path)}
        self.assertEqual(list(flags),[6,7,16,23])
        self.assertIn('v2-peak',flags[6])
        self.assertIn('possible-flash',flags[6])
        self.assertIn('possible-flash-return',flags[7])
        self.assertEqual(flags[16],['local-image-change'])
        self.assertEqual(flags[23],['timestamp-gap'])
        pts[6]+=.001
        with self.assertRaises(ValueError):
            intake.boundary_flags(meta,shots,path)
