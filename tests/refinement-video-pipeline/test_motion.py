# tests/refinement-video-pipeline/test_motion.py — Validate scale, provenance and cyclic continuity independently.
import copy
from datetime import datetime, timezone
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

import numpy as np

MODULE=Path(__file__).resolve().parents[2]/"tools"/"refinement-video"/"motion.py"
if not MODULE.is_file():
    MODULE=Path(__file__).resolve().parents[1]/"motion.py"
spec=importlib.util.spec_from_file_location("motion",MODULE)
motion=importlib.util.module_from_spec(spec);spec.loader.exec_module(motion)


def profile(name="chad",height=1.91):
    return {"id":name,"physics":{"standingHeightM":height,"shoulderWidthM":.57,"hipWidthM":.39,"reachM":2.02}}


def fixture():
    rig=motion.rest_rig(profile())
    frames=[]
    for i in range(13):
        q=np.array(rig["rest_xyz"])
        q[:,0]+=.05*np.sin(i/12*np.pi)
        q[4,2]=.1*np.sin(i/12*np.pi)
        q[5,2]=.15*np.sin(i/12*np.pi)
        frames.append({"frame":i,"time_s":i/30,"source_frame":300+i,
                       "actors":[{"actor":"A","xyz":q.tolist(),
                                  "image_status":["estimated_occluded" if j==14 else "manual_visible" for j in range(15)]}],
                       "telemetry":{"phase":"example_action"}})
    return {"schema":"frwf2.motion-reference.clip.v1","id":"TEST","label":"Example",
            "fps":30,"joint_order":motion.JOINTS,"frames":frames,"training_eligible":False}


def rotating_fixture():
    """Generic authored motion exposes changing floor supports, without private source data."""
    rig=motion.rest_rig(profile());rest=np.asarray(rig["rest_xyz"])
    random=np.random.default_rng(0);frames=[]
    for i in range(13):
        u=i/12;angle=.3+2.6*u;c,s=np.cos(angle),np.sin(angle)
        rotation=np.array([[c,-s,0],[s,c,0],[0,0,1.]])
        q=rest-rest[:1]+random.normal(0,.035,rest.shape);q[0]=0
        q=q@rotation.T+np.array([.25*u,1.2+.2*np.sin(u*3),.12*u])
        frames.append({"frame":i,"time_s":i/30,"source_frame":100+i,
                       "actors":[{"actor":"A","xyz":q.tolist(),"image_status":["manual_visible"]*15}],
                       "telemetry":{"phase":"authored_rotation_fixture"}})
    return {"schema":"frwf2.motion-reference.clip.v1","id":"ROTATION_TEST","label":"Authored test rig",
            "fps":30,"joint_order":motion.JOINTS,"frames":frames,"training_eligible":False}


class MotionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source=fixture()
        cls.clip,cls.evaluation=motion.fit_clip(cls.source,{"A":profile()},"2099-01-01T00:00:00Z")
        cls.poses=np.array([[a["xyz"] for a in f["actors"]] for f in cls.clip["frames"]])
        cls.rotation,cls.rotation_evaluation=motion.fit_clip(rotating_fixture(),{"A":profile()},"2099-01-01T00:00:00Z",
            support_hints={"basis":"authored_visual_review_assumption","grounded_actors":["A"]})

    def test_exact_rest_envelope_and_widths(self):
        for height in [1.69,1.91,1.9304,2.04]:
            r=motion.rest_rig(profile(height=height));q=np.array(r["rest_xyz"])
            self.assertAlmostEqual(q[2,1]+r["head_radius_m"],height,places=12)
            self.assertAlmostEqual(q[11,1]-r["joint_radii_m"][11],0,places=12)
            self.assertAlmostEqual(np.linalg.norm(q[3]-q[6]),.57,places=12)
            self.assertAlmostEqual(np.linalg.norm(q[9]-q[12]),.39,places=12)
            self.assertAlmostEqual(np.linalg.norm(q[5]-q[8])+2*r["joint_radii_m"][5],2.02,places=12)

    def test_fixed_bones_including_generated_transitions(self):
        r=self.clip["rigs"]["A"]
        for index,(a,b) in enumerate(motion.BONES):
            length=np.linalg.norm(self.poses[:,0,b]-self.poses[:,0,a],axis=-1)
            self.assertLess(np.max(np.abs(length-r["bone_lengths_m"][index])),2e-7)

    def test_joint_envelope_not_only_feet_clears_floor(self):
        radii=np.array(self.clip["rigs"]["A"]["joint_radii_m"])
        self.assertGreaterEqual(float((self.poses[:,0,:,1]-radii).min()),-1e-7)
        q=np.array(self.clip["rigs"]["A"]["rest_xyz"])
        q[:,1]-=2
        projected,_=motion.project_fixed(q,self.clip["rigs"]["A"])
        self.assertGreaterEqual(float((projected[:,1]-radii).min()),-1e-12)

    def test_exact_60hz_monotonic_ticks(self):
        times=[f["time_s"] for f in self.clip["frames"]]
        self.assertTrue(np.allclose(np.diff(times),1/60,atol=1e-12,rtol=0))
        self.assertEqual(self.clip["frame_count"],len(times))

    def test_source_observations_do_not_become_3d_measurements(self):
        observed=[f for f in self.clip["frames"] if f["source_frame"] is not None]
        self.assertGreater(len(observed),0)
        for f in observed:
            a=f["actors"][0]
            self.assertFalse(a["observed_2d_mask"][14])
            self.assertFalse(any(a["observed_3d_mask"]))
            self.assertIn("occluded",a["joint_fill_reason"][14])
        self.assertTrue(all(b["source_frame"]>=a["source_frame"] for a,b in zip(observed,observed[1:])))

    def test_generated_entry_and_exit_do_not_claim_source_frames(self):
        for f in self.clip["frames"]:
            if f["pose_basis"] in {"synthetic_entry","synthetic_loop_reset"}:
                self.assertIsNone(f["source_frame"]);self.assertIsNone(f["source_time_s"])
                self.assertFalse(any(f["actors"][0]["observed_2d_mask"]))
        completeness=self.clip["sequence_completeness"]
        self.assertTrue(completeness["timeline_complete"])
        self.assertFalse(completeness["observed_complete_movement"])

    def test_loop_gate_includes_adjacent_velocity_not_duplicate_endpoint(self):
        m=self.evaluation["loop"]
        self.assertFalse(m["closing_frame_duplicated"])
        self.assertLess(m["position_gap_max_m"],.0001)
        self.assertLess(m["boundary_velocity_difference_max_m_s"],.02)
        self.assertGreater(m["last_adjacent_step_max_m"],0)
        self.assertIn("boundary_acceleration_max_m_s2",m)

    def test_antipodal_direction_has_continuous_nonzero_interpolation(self):
        start=np.array([1.,0.,0.]);end=-start
        points=np.array([motion._slerp_vector(start,end,t) for t in np.linspace(0,1,101)])
        self.assertTrue(np.allclose(np.linalg.norm(points,axis=-1),1,atol=1e-12))
        self.assertTrue(np.allclose(points[0],start));self.assertTrue(np.allclose(points[-1],end))
        self.assertLess(np.linalg.norm(np.diff(points,axis=0),axis=-1).max(),.04)

    def test_no_support_hint_preserves_airborne_height(self):
        rig=motion.rest_rig(profile());q=np.array(rig["rest_xyz"])[None,None,...]
        q[:,:,:,1]+=1.5
        result,records=motion.apply_support_hints(q,np.array([0.]),30,["A"],[rig],None)
        self.assertTrue(np.array_equal(result,q));self.assertFalse(records[0][0]["assumed"])

    def test_supplied_airborne_body_keeps_root_height_and_supplied_provenance_without_hints(self):
        source=copy.deepcopy(self.source);source["schema"]="frwf2.mocap.joint-tracks.v1"
        source["coordinate_system"]={"units":"m","up":"+Y","handedness":"right"}
        for i,frame in enumerate(source["frames"]):
            frame["source_frame"]=None;frame["source_motion_frame"]=i
            frame["source_motion_time_s"]=i/30
            actor=frame["actors"][0];actor["xyz"]=(np.asarray(actor["xyz"])+[0,2,0]).tolist()
            actor["observed_mask"]=[True]*15
        result,evaluation=motion.fit_clip(source,{"A":profile()},"2099-01-01T00:00:00Z")
        body=result["frames"][result["action_start_frame"]:result["action_end_frame_exclusive"]]
        radii=np.asarray(result["rigs"]["A"]["joint_radii_m"])
        for frame in body:
            actor=frame["actors"][0]
            self.assertGreater(float((np.asarray(actor["xyz"])[:,1]-radii).min()),1.5)
            self.assertFalse(actor["support_assumption"]["assumed"])
            self.assertTrue(all(actor["supplied_3d_mask"]))
            self.assertFalse(any(actor["observed_3d_mask"]))
            self.assertIsNotNone(frame["source_motion_frame"])
        self.assertIsNone(evaluation["support_hints_applied"])

    def test_grounding_is_opt_in_and_keeps_bone_lengths(self):
        rig=motion.rest_rig(profile());q=np.array(rig["rest_xyz"])[None,None,...]
        q[:,:,:,1]+=.4
        hint={"basis":"authored_visual_review_assumption","grounded_actors":["A"]}
        result,records=motion.apply_support_hints(q,np.array([0.]),30,["A"],[rig],hint)
        self.assertAlmostEqual(records[0][0]["root_adjustment_m"],-.4,places=12)
        self.assertAlmostEqual(float((result[0,0,:,1]-rig["joint_radii_m"]).min()),0.,places=12)
        for (a,b),length in zip(motion.BONES,rig["bone_lengths_m"]):
            self.assertAlmostEqual(float(np.linalg.norm(result[0,0,b]-result[0,0,a])),length,places=12)

    def test_authored_low_support_has_grounded_hands_and_knee_without_contact_claim(self):
        rig=motion.rest_rig(profile());q=np.array(rig["rest_xyz"])[None,None,...]
        hint={"basis":"authored_visual_review_assumption","grounded_actors":["A"],"postures":[
            {"actor":"A","mode":"low_hands_and_knee","start_input_frame":0,"hold_until_input_frame":18,"end_input_frame":30,"forward":[0,0,1]}]}
        result,records=motion.apply_support_hints(q,np.array([.2]),30,["A"],[rig],hint)
        for j in [5,8,10]:
            self.assertAlmostEqual(float(result[0,0,j,1]-rig["joint_radii_m"][j]),0,places=10)
        for (a,b),length in zip(motion.BONES,rig["bone_lengths_m"]):
            self.assertAlmostEqual(float(np.linalg.norm(result[0,0,b]-result[0,0,a])),length,places=10)
        self.assertTrue(records[0][0]["assumed"]);self.assertFalse(records[0][0]["contact_verified"])

    def test_selection_scores_final_support_instead_of_preferring_pre_support_winner(self):
        e=self.rotation_evaluation;selected=e["selected_smoothing"]
        eligible=[t for t in e["smoothing_trials"] if t["eligible"]]
        pre_support=min(eligible,key=lambda t:t["body_jerk_before_support_rms_m_s3"])
        self.assertNotEqual((pre_support["sigma_input_frames"],pre_support["interpolation"]),
                            (selected["sigma_input_frames"],selected["interpolation"]))
        self.assertLess(selected["body_jerk_rms_m_s3"],pre_support["body_jerk_rms_m_s3"])
        self.assertEqual(selected["selection_objective_value"],min(t["selection_objective_value"] for t in eligible))
        body=self.rotation["frames"][self.rotation["action_start_frame"]:self.rotation["action_end_frame_exclusive"]]
        poses=np.asarray([[a["xyz"] for a in f["actors"]] for f in body])
        measured=motion.kinematic_metrics(poses,[self.rotation["rigs"]["A"]])["joint_jerk_rms_m_s3"]
        self.assertAlmostEqual(measured,selected["body_jerk_rms_m_s3"],delta=.02)

    def test_source_change_limit_rejects_a_smoother_but_excessively_changed_candidate(self):
        e=self.rotation_evaluation;selected=e["selected_smoothing"]
        rejected=[t for t in e["smoothing_trials"] if not t["eligible"]]
        self.assertTrue(any(t["selection_objective_value"]<selected["selection_objective_value"] for t in rejected))
        for trial in rejected:
            self.assertFalse(trial["source_change"]["A"]["within_additional_change_limits"])
            self.assertTrue(trial["rejection_reasons"])
        change=selected["source_change"]["A"]
        self.assertLessEqual(change["additional_joint_displacement_rms_m"],change["additional_joint_displacement_rms_limit_m"])
        self.assertLessEqual(change["additional_joint_displacement_max_m"],change["additional_joint_displacement_max_limit_m"])
        self.assertGreater(change["total_proxy_joint_displacement_rms_m"],change["additional_joint_displacement_rms_m"])

    def test_generated_padding_and_gap_boundaries_cannot_dilute_source_window_jerk(self):
        t=np.arange(12,dtype=float)
        poses=(t**3)[:,None,None,None]*np.ones((12,1,15,3))*.0001
        mask=np.array([True]*5+[False]*2+[True]*5)
        before=motion._window_kinematics(poses,mask)
        self.assertEqual(before["jerk_window_count"],4)
        poses[~mask]+=1000
        padded=np.concatenate([poses,np.zeros((600,1,15,3))])
        after=motion._window_kinematics(padded,np.r_[mask,np.zeros(600,dtype=bool)])
        self.assertEqual(before,after)
        self.assertEqual(after["frame_count"],10)

    def test_shape_preserving_interpolation_is_bounded_and_exact_at_input_samples(self):
        samples=np.array([0.,.1,.8,.81,.9,1.])[:,None,None,None]*np.ones((6,1,15,3))
        times=np.arange(51)/300
        values=motion._resample(samples,times,30,"pchip")
        self.assertTrue(np.allclose(values[::10],samples,atol=1e-12))
        self.assertGreaterEqual(values.min(),samples.min())
        self.assertLessEqual(values.max(),samples.max())
        self.assertGreaterEqual(np.diff(values[:,0,0,0]).min(),-1e-12)

    def test_generated_only_clip_is_not_reported_as_source_window_optimization(self):
        source=copy.deepcopy(self.source)
        for frame in source["frames"]:
            frame["source_frame"]=None
        _,e=motion.fit_clip(source,{"A":profile()},"2099-01-01T00:00:00Z")
        self.assertEqual(e["selection_scope"]["basis"],"authored_body_without_source_linkage")
        self.assertEqual(e["source_window_metrics"]["selected_supported"]["frame_count"],0)
        self.assertIsNone(e["source_window_metrics"]["selected_supported"]["joint_jerk_rms_m_s3"])

    def test_supplied_3d_units_are_explicit(self):
        clip=copy.deepcopy(self.source);clip["schema"]="frwf2.mocap.joint-tracks.v1"
        with self.assertRaises(ValueError):motion.load_clip(clip)
        clip["coordinate_system"]={"units":"cm","up":"+Y","handedness":"right"}
        for f in clip["frames"]:
            f["actors"][0]["xyz"]=(np.array(f["actors"][0]["xyz"])*100).tolist()
        meters,_,_=motion.load_clip(clip)
        original,_,_=motion.load_clip(self.source)
        self.assertTrue(np.allclose(meters,original,atol=1e-12))

    def test_bad_values_and_changing_actor_identity_are_rejected(self):
        bad=copy.deepcopy(self.source);bad["frames"][3]["actors"][0]["xyz"][1][1]=float("nan")
        with self.assertRaises(ValueError):motion.load_clip(bad)
        bad=copy.deepcopy(self.source);bad["frames"][3]["actors"][0]["actor"]="B"
        with self.assertRaises(ValueError):motion.load_clip(bad)
        bad=copy.deepcopy(self.source);bad["id"]="../escape"
        with self.assertRaises(ValueError):motion.load_clip(bad)

    def test_expiry_cannot_be_renewed_by_run_time(self):
        with self.assertRaises(ValueError):
            motion.assert_unexpired("2026-12-29T13:08:23Z",datetime(2026,12,29,13,8,23,tzinfo=timezone.utc))
        motion.assert_unexpired("2026-12-29T13:08:23Z",datetime(2026,12,29,13,8,22,tzinfo=timezone.utc))

    def test_gltf_closure_and_accessor_bounds(self):
        import base64
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"test.gltf";motion.export_gltf(self.clip,path)
            d=json.loads(path.read_text());raw=base64.b64decode(d["buffers"][0]["uri"].split(",",1)[1])
            self.assertEqual(len(raw),d["buffers"][0]["byteLength"])
            for v in d["bufferViews"]:
                self.assertLessEqual(v["byteOffset"]+v["byteLength"],len(raw))
            for channel in d["animations"][0]["channels"]:
                sampler=d["animations"][0]["samplers"][channel["sampler"]]
                self.assertEqual(d["accessors"][sampler["input"]]["count"],self.clip["frame_count"]+1)
                self.assertEqual(d["accessors"][sampler["output"]]["count"],self.clip["frame_count"]+1)
            self.assertFalse(d["extras"]["native_game_validated"])


if __name__=="__main__":unittest.main()
