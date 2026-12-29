"""End-to-end synthetic v2 -> fitted pair -> native CPU audit, including rejection tests."""
import copy
import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from test_packet import fixture, packet, ROOT
import pipeline
from evidence import build_ledger, identities, verify_ledger
from exchange import source_solve, ordered_profiles, attach, native_link
from integrity import inventory, load_json


def binding(data):
    return dict(schema='frwf2.dockyard.binding.v1', clip='TEST', event='slam', seat=0, approach=True,
                actors=['A', 'B'], near=['left', 'right'], source_kind='synthetic', yaw_degrees=0,
                source_sha256=data['source_sha256'], rights_ref='synthetic-fixture',
                source_frames={'Approach':0, 'Tie-up':12, 'Lift':24, 'Impact':48})


class FittedReview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.temp.cleanup)
        cls.folder = Path(cls.temp.name)
        cls.data = fixture(cls.folder)
        cls.spec = binding(cls.data)
        cls.job = cls.folder/'job'
        cls.resolved = pipeline.resolve_binding(cls.spec, cls.job)

    def test_actor_phase_and_evidence_guards(self):
        p = packet.native_packet(self.job, self.resolved)
        self.assertEqual(p['native']['targets'], ['chad','dale'])
        self.assertEqual(p['native']['anchors']['Impact'], p['anchor'])
        self.assertEqual(p['native']['sourceKind'], 'synthetic')
        self.assertFalse(p['training_eligible'])
        self.assertIsNone(p['frames'][p['native']['anchors']['Tie-up']]['actors'][0]['points'][4])
        self.assertEqual(p['frames'][p['native']['anchors']['Approach']]['source'], 0)
        for field,value in [('actors', ['B','A']),('near',['unknown','left']),('hold',[1]),
                            ('rights_ref',''),('candidate_sha256','a'*64),('approach',0),
                            ('yaw_degrees',float('nan')),('source_kind','observed'),('seat',True)]:
            with self.subTest(field=field),self.assertRaises(ValueError):
                packet.bind_native(p, {**self.resolved,field:value})
        for label,index in [('Impact',0),('Tie-up',True),('Lift',p['anchor']),('Approach',1)]:
            bad=copy.deepcopy(self.resolved)
            bad['anchors'][label]=index
            with self.subTest(label=label),self.assertRaises(ValueError):
                packet.bind_native(p,bad)
        with self.assertRaises(ValueError):
            packet.bind_native({**p,'clip_id':'G02'}, {**self.resolved,'clip':'G02'})
        with self.assertRaises(ValueError):
            packet.native_packet(self.job,{**self.resolved,'hold':[48]})
        for bad in [{**self.spec,'source_frames':{'Tie-up':120}},{**self.spec,'anchors':{}}]:
            with self.assertRaises(ValueError):
                pipeline.resolve_binding(bad,self.job)

    def test_private_outputs_fail_closed(self):
        for bad in [ROOT/'test-results/no-output',self.job/'nested']:
            with self.assertRaises(ValueError):
                pipeline.new_folder(bad,[self.job])
        with self.assertRaises(FileExistsError):
            pipeline.new_folder(self.folder,[])
        with self.assertRaises(ValueError):
            pipeline.execute(self.folder/'expiry',job=self.job,binding=self.spec,control_expiry='2099-01-01T00:00:00Z')
        with self.assertRaises(ValueError):
            pipeline.execute(self.folder/'unknown',source=self.folder/'bars.mp4')
        with self.assertRaisesRegex(ValueError,'digest'):
            pipeline.execute(self.folder/'wrong',job=self.job,binding=self.spec,source=self.folder/'baseline.json')
        self.assertFalse((self.folder/'wrong/package.json').exists())

    def test_ledger_notes_are_separate_and_have_no_training_or_motion_path(self):
        packet_data=packet.native_packet(self.job,self.resolved)
        original=copy.deepcopy(packet_data)
        dest=self.folder/'ledger'
        dest.mkdir(mode=0o700)
        note={**identities(packet_data),'schema':'frwf2.dockyard.annotations.v1','training_eligible':False,
              'source_kind':'synthetic','points':[{'source_frame':0,'pts':0.0,'actor':'A','joint':'head',
                                                   'xy':[143,60],'kind':'manual_visible'}]}
        notes=dest/'notes.json'
        notes.write_text(json.dumps(note))
        result=build_ledger(dest,self.job,packet_data,notes=notes)
        self.assertEqual(result['annotation_count'],1)
        self.assertEqual(packet_data,original)
        self.assertEqual(result['frames']*30,sum(result['original'].values()))
        self.assertNotIn('manual',result['with_notes'])
        self.assertEqual(result['original']['unknown'],2)
        pipeline.write(dest/'source-ledger.json',result)
        verify_ledger(dest,packet_data)
        for field,bad in [('source_sha256','1'*64),('training_eligible',True),('source_kind','authorized-video'),
                          ('points',note['points']*2),('points',[{**note['points'][0],'pts':.1}]),
                          ('points',[{**note['points'][0],'xy':[-1,60]}])]:
            notes.write_text(json.dumps({**note,field:bad}))
            with self.subTest(field=field),self.assertRaises(ValueError):
                build_ledger(dest,self.job,packet_data,notes=notes)

    def test_video_through_skin_and_corruption(self):
        out=self.folder/'full'
        completed=pipeline.execute(out,binding=self.spec,source=self.folder/'bars.mp4',
                                   reference=self.folder/'ref',render_media=False,export_glb=True,probe_gaps=True)
        self.assertEqual(pipeline.verify(out),completed)
        self.assertEqual(completed['samples'],281)
        header=load_json(out/'package.json')
        job=load_json(out/'job/job.json')
        self.assertRegex(completed['fingerprint'],r'^[a-f0-9]{64}$')
        upstream=load_json(out/'source-native/job.json')
        self.assertEqual(len(upstream['stages']),4)
        self.assertEqual(upstream['status'],'complete')
        self.assertTrue(load_json(out/'0-native-glb-roundtrip.json')['passed'])
        ledger=load_json(out/'source-ledger.json')
        self.assertFalse(ledger['image_trials']['affects_motion'])
        self.assertEqual(ledger['original'],{'synthetic':3598,'unknown':2})
        reference=load_json(out/'reference.json')
        candidate,receipt=native_link(out/'source-native',reference,included=True)
        self.assertEqual(reference['nativeSource'],receipt)
        a=reference['frames'][reference['anchor']]['actors'][0]
        self.assertEqual(len(a['fittedXYZ']),15)
        self.assertNotEqual(a['fittedXYZ'],a['xyz'])
        a['fittedXYZ'][0][0]+=.05
        with self.assertRaisesRegex(ValueError,'Derived guide'):
            attach(reference,candidate,receipt,verify=True)
        with self.assertRaisesRegex(ValueError,'different candidate'):
            native_link(out/'source-native',{**reference,'candidate_sha256':'0'*64},included=True)
        raw=load_json(out/'job/motion/clips/TEST.json')
        p,s=ordered_profiles(raw,reference)
        # Reusing the verified exact job succeeds, flipping a side or opting
        # into a different support treatment requires a distinct solve.
        reused=source_solve(out/'job',reference,out,p,s,None,existing=out/'source-native')
        self.assertFalse(reused['included'])
        self.assertEqual(reused['motion_sha256'],receipt['motion_sha256'])
        with self.assertRaisesRegex(ValueError,'assumptions'):
            source_solve(out/'job',reference,out,p,s,None,existing=out/'source-native',support=True)
        self.assertEqual(set(job['stages']),{'video','motion','native','comparison','review'})
        self.assertEqual(job['inputs']['comparison']['reference_clip_id'],'TEST')
        self.assertEqual(header['expires_at'],self.data['expires_at'])
        self.assertEqual(header['upstream']['inventory'][0]['clip'],'TEST')
        result=load_json(out/'0-report.json')
        self.assertEqual(result['proof']['stateSamplesMatched'],281)
        self.assertEqual(result['source']['counts']['manual2d'],0)
        self.assertGreater(result['source']['counts']['synthetic2d'],0)
        self.assertEqual(sum(result['source']['counts'].values()),281*30)
        self.assertEqual(result['source']['binding']['sourceKind'],'synthetic')
        self.assertEqual(result['skin']['regressions'],[])
        self.assertEqual(result['guided']['playback']['testedTicks'],281)
        self.assertEqual(result['guided']['metrics']['ticks'],281)
        self.assertEqual(result['guided']['source']['counts'],result['source']['counts'])
        for label in ['engine','guide','transfer']:
            audit=result['skin'][label]
            self.assertTrue(audit['native_fk_agreement_pass'])
            self.assertTrue(audit['fitted_segment_invariance_pass'])
            self.assertFalse(audit['native_contact_validated'])
            self.assertFalse(audit['training_eligible'])
            native=out/f'0-{label}-native.json'
            self.assertEqual(hashlib.sha256(native.read_bytes()).hexdigest(),audit['candidate_sha256'])
            self.assertEqual(audit['evaluated_vertices'],(43638+49604)*281)
            self.assertEqual(len(load_json(out/f'0-{label}-skin.json')),562)
            portable=load_json(native)
            self.assertFalse(portable['loop'])
            self.assertTrue(all(f['synthetic'] and f['source_frame'] is None and f['source_time_s'] is None
                                for f in portable['frames']))
            self.assertEqual(portable['episode_sha256'],result['episode_sha256'])
        self.assertFalse(result['replacement_eligible'])
        self.assertEqual(result['motion_sha256'],hashlib.sha256((out/'0-motion.json').read_bytes()).hexdigest())
        self.assertEqual(result['authorityEvents'][-1]['move'],'dockyard_powerslam')
        # Integrity is not a signature. Re-seal fixtures too, to exercise
        # cross-file consistency checks rather than just content hashes.
        def reseal():
            payload={**header,'artifacts':inventory(out,exclude={'package.json'})}
            payload.pop('fingerprint')
            (out/'package.json').write_text(json.dumps({**payload,'fingerprint':pipeline.fingerprint(payload)}))
        for name,field,value in [('0-report','training_eligible',True),('0-episode','reversal',True),
                                  ('0-motion','replacement_eligible',True),('0-transfer-native','frame_count',0),
                                  ('source-ledger','training_eligible',True),('0-export','frame_count',44),
                                  ('reference','source_sha256','0'*64),('binding','seat',1)]:
            path=out/(name+'.json')
            saved=path.read_bytes()
            path.write_text(json.dumps({**load_json(path),field:value}))
            with self.assertRaises(ValueError):
                pipeline.verify(out)
            reseal()
            with self.subTest(name=name),self.assertRaises(ValueError):
                pipeline.verify(out)
            path.write_bytes(saved)
            reseal()
        self.assertEqual(pipeline.verify(out),completed)
        (out/'0-transfer-skin.json').rename(out/'untracked.json')
        reseal()
        with self.assertRaises(ValueError):
            pipeline.verify(out)


if __name__=='__main__':
    unittest.main()
