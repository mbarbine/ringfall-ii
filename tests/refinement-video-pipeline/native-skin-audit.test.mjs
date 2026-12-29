// tests/refinement-video-pipeline/native-skin-audit.test.mjs — Separate native skin measurements from contact and promotion.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {stat} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const here=dirname(fileURLToPath(import.meta.url));
let source=process.env.FRWF2_NATIVE_FIT_ADAPTER??resolve(here,'../../tools/refinement-video/native-fit.mjs');
try{await stat(source);}catch{source=resolve(here,'native-fit.mjs');}
const fit=await import(pathToFileURL(source));
const audit=await import(pathToFileURL(resolve(dirname(source),'native-skin-audit.mjs')));
const hash=value=>createHash('sha256').update(JSON.stringify(value,null,2)+'\n').digest('hex');
const clone=value=>JSON.parse(JSON.stringify(value));
const fixture=!!(process.env.FRWF2_NATIVE_FIT_REPO&&process.env.FRWF2_NATIVE_FIT_SOURCE_MANIFEST&&process.env.FRWF2_NATIVE_FIT_THREE_MANIFEST);
const actualOptions={skip:fixture?false:'Exact native source and Three manifests absent; actual skin audit not run.'};
let runtimePromise;
const runtime=()=>runtimePromise??=fit.loadFittedRuntime(process.env.FRWF2_NATIVE_FIT_REPO,process.env.FRWF2_NATIVE_FIT_SOURCE_MANIFEST,process.env.FRWF2_NATIVE_FIT_THREE_MANIFEST);

function candidate(rig,dropLocal=0){
  const root=rig.joints.find(joint=>joint.parent_joint_index===null),translation=[...root.rest_local.translation];
  translation[1]-=dropLocal;
  const bridge=root.parent_bridge_matrix,delta=[bridge[4]*-dropLocal,bridge[5]*-dropLocal,bridge[6]*-dropLocal];
  return {schema:'frwf2.native-retarget-candidate.v1',id:'authored-native-rest-fixture',fps:60,frame_count:1,duration_s:1/60,
    loop:false,expires_at:'2099-01-01T00:00:00Z',training_eligible:false,runtime_promoted:false,replacement_eligible:false,
    source_candidate_sha256:null,fitted_rig_receipt_sha256:{[rig.profile_id]:hash(rig)},
    rigs:{A:{profile_id:rig.profile_id,native_joint_order:rig.joints.map(joint=>joint.name),fitted_rig_receipt:rig}},
    frames:[{frame:0,time_s:0,source_frame:null,source_time_s:null,synthetic:true,phase:'authored-parser-fixture',actors:[{
      actor:'A',profile_id:rig.profile_id,root_joint_index:root.index,root_local_translation_m:translation,
      local_rotations_xyzw:rig.joints.map(joint=>[...joint.rest_local.rotation_xyzw]),
      world_xyz_m:rig.joints.map(joint=>joint.rest_world_xyz_m.map((value,axis)=>value+delta[axis]))}]}]};
}

function tinyRig(){
  return {schema:'frwf2.native-fitted-rig.v1',profile_id:'fixture',joints:[{index:0,name:'pelvis',parent_joint_index:null,
    parent_bridge_matrix:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],rest_local:{translation:[0,1,0],rotation_xyzw:[0,0,0,1],scale:[1,1,1]},
    rest_world_xyz_m:[0,1,0]}]};
}

test('expiry is explicit, valid and nonrenewing',()=>{
  const now=Date.parse('2026-12-29T00:00:00Z');
  for(const expiry of [null,'invalid','2026-12-29T02:00:00','2026-12-28T23:59:59Z']){
    assert.throws(()=>audit.requireUnexpired({expires_at:expiry},now),/expiry|expired/);
  }
  audit.requireUnexpired({expires_at:'2026-12-29T01:00:00Z'},now);
});

test('missing frames, altered rig receipts and invalid native local rotations fail closed',()=>{
  const good=candidate(tinyRig());assert.deepEqual(audit.validateCandidate(good),['A']);
  for(const change of [
    value=>value.frame_count=2,
    value=>value.duration_s=7.5,
    value=>value.frames[0].time_s=.2,
    value=>value.rigs.A.fitted_rig_receipt.joints[0].name='changed',
    value=>value.frames[0].actors[0].local_rotations_xyzw[0]=[0,0,0,0],
    value=>value.frames[0].actors[0].world_xyz_m[0]=[NaN,0,0],
    value=>value.runtime_promoted=true,
  ]){
    const altered=clone(good);change(altered);assert.throws(()=>audit.validateCandidate(altered));
  }
});

test('actual native rest skin clears the plane while an authored root drop is measured',actualOptions,async()=>{
  const r=await runtime(),built=await fit.buildFittedActor(r,'chad');
  let rig;try{rig=fit.exportFittedRig(r,built,{nearSide:'left'});}finally{built.actor.release();}
  const clear=await audit.auditNativeSkin(r,candidate(rig));
  assert.equal(clear.summary.native_cpu_floor_clearance_pass,true);
  assert.equal(clear.summary.native_fk_agreement_pass,true);
  assert.equal(clear.summary.actors[0].evaluated_frames,1);
  assert.ok(clear.summary.evaluated_vertices>40000);
  const lowered=await audit.auditNativeSkin(r,candidate(rig,.2));
  assert.equal(lowered.summary.native_cpu_floor_clearance_pass,false);
  assert.equal(lowered.summary.actors[0].frames_with_floor_penetration,1);
  assert.ok(Math.abs(lowered.summary.actors[0].minimum_mesh_y_m+.2*rig.transforms.body.scale[1])<1e-10);
  assert.equal(lowered.summary.native_skin_animation_validated,false);
  assert.equal(lowered.summary.native_contact_validated,false);
  assert.equal(lowered.summary.replacement_eligible,false);
  assert.equal(lowered.summary.training_eligible,false);
  assert.equal(lowered.summary.expires_at,'2099-01-01T00:00:00Z');
});

test('an oversized audit request stops instead of silently sampling vertices',actualOptions,async()=>{
  const r=await runtime(),built=await fit.buildFittedActor(r,'chad');
  let rig;try{rig=fit.exportFittedRig(r,built,{nearSide:'left'});}finally{built.actor.release();}
  await assert.rejects(audit.auditNativeSkin(r,candidate(rig),{maxVertexEvaluations:1000}),/no frames were sampled/);
});
