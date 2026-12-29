"""An artificial two-person guide plus a silent FFmpeg test pattern, no performer data."""
import copy
import datetime
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools/dockyard'))
import packet
import motion
import run
import baseline
import video
from integrity import write_json


def fixture(folder, native_manifest=None, frame_count=120):
    # The native comparison driver requires an E01 slot. This is always a test pattern.
    clip_id='E01' if native_manifest else 'TEST'
    source=folder/'bars.mp4'
    subprocess.run(['ffmpeg','-nostdin','-v','error','-n','-f','lavfi','-i',
                    'testsrc2=size=320x180:rate=30:duration=4','-an','-c:v','libx264',
                    '-g','5','-pix_fmt','yuv420p',str(source)],check=True)
    revision=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    base=baseline.from_catalog(ROOT/'src/data/catalog.json',revision)
    write_json(folder/'baseline.json',base)
    rigs=[motion.rest_rig(next(r for r in base['roster'] if r['id']==key)) for key in ['chad','dale']]
    frames=[]
    for i in range(frame_count):
        actors=[]
        for n,rig in enumerate(rigs):
            q=copy.deepcopy(rig['rest_xyz'])
            for xyz in q:
                xyz[0]+=n-.5
            q[5][1]+=.05*min(i,frame_count-i)/(frame_count/2)
            xy=[[160+60*x,160-60*y] for x,y,z in q]
            mask=['interpolated_visible']*15
            if i==12:
                mask[4]='estimated_occluded'
                xy[4]=None
            actors.append({'actor':'AB'[n],'xyz':q,'image_xy_455x256':xy,'image_status':mask})
        frames.append({'frame':i,'time_s':i/30,'source_frame':i,'actors':actors,
                       'telemetry':{'phase':'synthetic_fixture'}})
    clip={'schema':'frwf2.motion-reference.clip.v1','id':clip_id,'label':'Synthetic clock test',
          'kind':'source_guided','fps':30,'joint_order':motion.JOINTS,'frames':frames,
          'source_start_frame':0,'source_end_frame_exclusive':frame_count,'training_eligible':False}
    expires=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(hours=1)).isoformat()
    manifest={'schema':'frwf2.motion-reference.bundle.v1','source':{'sha256':video.sha256(source),
              'resolution':[320,180],'annotation_resolution':[320,180]},
              'private_raw_reference_delete_no_later_than_utc':expires,
              'clips':[{'id':clip_id,'kind':'source_guided','clip_path':f'clips/{clip_id}.json'}]}
    write_json(folder/'ref/manifest.json',manifest)
    write_json(folder/f'ref/clips/{clip_id}.json',clip)
    run.pipeline(source,folder/'ref',folder/'baseline.json',folder/'job',render_media=bool(native_manifest),
                 native_repo=ROOT if native_manifest else None,native_manifest=native_manifest)
    job=folder/'job'
    candidate=json.loads((job/f'motion/clips/{clip_id}.json').read_text())
    anchor=min((f for f in candidate['frames'] if f['source_frame'] is not None),
               key=lambda f:abs(f['source_frame']-60))['frame']
    return packet.build(job,clip_id,anchor,'slam',0,['A','B'],['unknown','unknown'],'synthetic-fixture')


class PacketTests(unittest.TestCase):
    def test_real_pipeline(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            p=fixture(root)
            self.assertFalse(p['training_eligible'])
            self.assertLess(abs(p['frames'][p['anchor']]['time']-2),.03)
            self.assertIsNone(p['frames'][0]['time'])
            self.assertEqual(p['frames'][0]['actors'][0]['points'],[None]*15)
            self.assertTrue(p['phase_joint_counts'])
            self.assertTrue(p['quality']['selection_scope']['entry_and_reset_excluded'])
            self.assertIn('selected_supported',p['quality']['source_window_metrics'])
            self.assertFalse(any(pt and pt['kind']=='manual' for f in p['frames']
                                 for actor in f['actors'] for pt in actor['points']))
            clip=json.loads((root/'job/motion/clips/TEST.json').read_text())
            clip['id']='G02'
            clip['evaluation'].pop('source_window_metrics')
            _,review=packet.inspect_candidate(clip)
            self.assertIsNone(review['source_window_metrics'])
            self.assertEqual(review['status'],'hold for jerk review')
            self.assertEqual(len(p['source_coverage']),30)
            for row in p['source_coverage'].values():
                self.assertEqual(sum(row['counts'].values()),120)
                self.assertAlmostEqual(sum(row['seconds_to_last_pts'].values()),119/30,places=5)
            self.assertEqual(p['source_coverage']['A/near_elbow']['counts']['missing'],1)
            (root/'job/video/keypoints.csv').write_text('tampered')
            with self.assertRaisesRegex(ValueError,'verification'):
                packet.read_job(root/'job')

    def test_interpolation_policy(self):
        points={(i,'A','head'):(x,10,'manual','TEST') for i,x in enumerate([2,5,8])}
        def sample(frame,times=(2,2.033,2.067),guards=()):
            return packet.sample_point(points,times,frame,'A','head',guards,.05)
        self.assertEqual(sample(0)['kind'],'manual')
        self.assertEqual(sample(.5)['kind'],'inferred')
        self.assertAlmostEqual(sample(.5)['x'],3.5)
        self.assertIsNone(sample(.5,guards={1}))
        self.assertIsNone(sample(.5,(1,1.2,1.24)))
        self.assertIsNone(sample(None))
        points[(1,'A','head')]=None
        self.assertIsNone(sample(1.5))

    def test_invalid_coverage(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'points.csv'
            header='source_frame,actor,joint,source_pts_s,image_status,x_source_px,y_source_px,clip_id\n'
            row='0,A,head,1,manual_visible,5,10,X\n'
            for malformed in [row*2,row.replace('5,10','nan,10'),row.replace('0,A','-1,A')]:
                path.write_text(header+malformed)
                with self.assertRaises(ValueError):
                    packet.point_index(path,[10,10],[1.])
            path.write_text(header+row.replace('5,10',','))
            self.assertIsNone(packet.point_index(path,[10,10],[1.])[(0,'A','head')])


if __name__=='__main__':
    unittest.main()
