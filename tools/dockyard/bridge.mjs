// Interoperability with the AI Training native-fitted-rig and CPU skin audit.
// Game poses split the pelvis transform over root -> pivot -> fitted body.
// The portable candidate has one root joint. Fold the outside transform
// exactly into its local frame and reindex by name, never by array position.
import {createHash} from 'node:crypto';
import {Matrix4,Vector3,Quaternion} from 'three';
import {auditNativeSkin,validateCandidate} from '../refinement-video/native-skin-audit.mjs';

import {validateCandidate as validateReview} from '../refinement-video/native-review.mjs';
import {mapping} from './guide.js';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=receipt=>sha(JSON.stringify(receipt,null,2)+'\n');
const slots=['A','B'];

function conversion(rig,receipt){
  const {joints}=receipt;
  if(receipt.profile_id!==rig.id||receipt.native_joint_count!==46||
     joints.length!==rig.order.length||joints.filter(j=>j.parent_joint_index===null).length!==1)
    throw Error('Fitted rig or root inventory mismatch');
  const order=joints.map(({name,rest_local:rest,parent_joint_index:parent})=>{
    const index=rig.order.indexOf(name),b=rig.bind[index];
    if(!b || (parent!==null&&b.parent!==joints[parent].name)||
       b.position.some((v,j)=>Math.abs(v-rest.translation[j])>1e-9))throw Error('Fitted hierarchy or offsets changed');
    return index;
  });
  if(new Set(order).size!==order.length)throw Error('Duplicate fitted joint');
  const root=joints.findIndex(j=>j.parent_joint_index===null);
  const bridge=new Matrix4().fromArray(joints[root].parent_bridge_matrix);
  const q=new Quaternion(),scale=new Vector3();
  bridge.decompose(new Vector3(),q,scale);
  if(!(scale.x>0)||Math.abs(scale.x-scale.y)+Math.abs(scale.x-scale.z)>1e-8||joints[root].name!=='pelvis')
    throw Error('Requalify non-uniform or different root bridge');
  const inverse=bridge.invert(),rotation=q.invert();
  return {pose(local,world,actor,prior){
    const xyz=order.map(index=>world[index].slice(0,3));
    const position=new Vector3(...xyz[root]).applyMatrix4(inverse);
    const orient=new Quaternion().fromArray(world[order[root]],3).premultiply(rotation).normalize();
    if(prior&&orient.dot(new Quaternion(...prior.local_rotations_xyzw[root]))<0)
      orient.set(-orient.x,-orient.y,-orient.z,-orient.w);
    return {actor,profile_id:rig.id,root_joint_index:root,root_local_translation_m:position.toArray(),
      local_rotations_xyzw:order.map((index,k)=>k===root?orient.toArray():local.bones[index]),
      world_xyz_m:xyz};
  }};
}

// A game take has a different clock and different targets from the raw
// native source solve. Compare it with the untouched game pose at that same
// authority tick. Missing source points never turn into target measurements.
export function portable(ep,track,receipts,source,expires,episodeSha,original=false){
  const convert=track.rigs.map((r,i)=>conversion(r,receipts[i]));
  const frames=[];
  const targets=receipts.map(r=>mapping(r.near_side).map(name=>r.joints.findIndex(j=>j.name===name)));
  const basis=original?'game performance':track.variant==='guide'?'bounded guide directions on game performance':
    track.variant==='surface'?'review edits with experimental wrist offsets':'game performance with fitted review edits';
  for(const [t,f] of (original?ep.frames:track.frames).entries()){
    const link=original?null:source.frames[t];
    const actors=convert.map((c,i)=>c.pose(f.local[i],f.world[i],slots[i],frames.at(-1)?.actors[i]));
    const linked=source.kind==='verified-job-proxy'&&link?.source!=null&&link?.pts!=null&&
      link.points.some(p=>Object.keys(p).length>0);
    for(const [i,a] of actors.entries()){
      const rig=track.rigs[i],order=receipts[i].joints;
      const xyz=targets[i].map(j=>ep.frames[t].world[i][rig.order.indexOf(order[j].name)].slice(0,3));
      a.canonical_target_xyz_m=xyz;
      const squared=targets[i].reduce((s,j,k)=>s+new Vector3(...a.world_xyz_m[j]).distanceToSquared(new Vector3(...xyz[k])),0);
      a.telemetry={mapped_target_residual_rms_m:Math.sqrt(squared/targets[i].length),target:'same-tick unmodified game pose'};
      a.joint_provenance=order.map(({name},index)=>({
        native_position_measured:false,native_rotation_measured:false,position_basis:'fitted_fk',
        rotation_basis:index===a.root_joint_index?'inverse_parent_bridge':basis,
        synthetic_frame:!linked,guide_basis:link?.points[i][name]?.basis??null
      }));
    }
    frames.push({frame:t,time_s:t/60,phase:ep.frames[t].phase,pose_basis:basis,
      synthetic:!linked,source_frame:linked?link.source:null,source_time_s:linked?link.pts:null,
      candidate_tick:link?.index??null,actors});
  }
  const id=(ep.reversal?'reverse':'slam')+'-'+ep.seat+(ep.approach?'-approach':'-close')+(original?'-engine':'-'+track.variant);
  const result={schema:'frwf2.native-retarget-candidate.v1',id,fps:60,frame_count:frames.length,
    duration_s:frames.length/60,loop:false,expires_at:expires,training_eligible:false,runtime_promoted:false,
    native_skin_animation_validated:false,native_contact_validated:false,source_fidelity_validated:false,replacement_eligible:false,
    label:id,coordinate_system:receipts[0].coordinate_system,
    action_start_frame:ep.marks.find(m=>m.label==='Tie-up').tick,action_end_frame_exclusive:ep.beat+1,
    source_candidate_sha256:original?episodeSha:source.candidate??episodeSha,episode_sha256:episodeSha,
    source_schema:original||!source.candidate?'frwf2.dockyard.episode.v1':'frwf2.motion-candidate.clip.v2',
    evaluation:Object.fromEntries(slots.map((id,i)=>{
      const linked=frames.filter(f=>!f.synthetic);
      const residual=linked.length?Math.sqrt(linked.reduce((s,f)=>s+
        f.actors[i].telemetry.mapped_target_residual_rms_m**2,0)/linked.length):null;
      return [id,{source_linked_target_residual_rms_m:residual,
        assumptions:{target:'same-tick unmodified game pose, not measured movement',
          near_side:receipts[i].near_side,rotation:basis,distal:'native game pose and authored grip'}}];
    })),
    basis:original?'scripted native performance':source.kind,
    provenance:{root:'derived from native world pelvis and inverse fitted parent bridge',
      rotation:'native procedural plus explicitly logged review edits. No measured orientation.',
      source:'Link refers to a guide only. No fitted XYZ or contacts are observations.',
      morphs:'Portable v1 uses rest morphs. The Dockyard track retains dynamic morphs, root and pivot.'},
    fitted_rig_receipt_sha256:Object.fromEntries(receipts.map(r=>[r.profile_id,digest(r)])),
    rigs:Object.fromEntries(receipts.map((r,i)=>[slots[i],{profile_id:r.profile_id,
      native_joint_order:r.joints.map(j=>j.name),fitted_rig_receipt:r}])),frames};
  validateCandidate(result);
  validateReview(result);
  return result;
}

export async function skinProof(runtime,candidate){
  const candidateSha256=sha(JSON.stringify(candidate)+'\n');
  const audit=await auditNativeSkin(runtime,candidate,{candidateSha256});
  const {summary:s}=audit;
  if(!s.native_fk_agreement_pass||!s.fitted_segment_invariance_pass||
     s.evaluated_frames!==candidate.frames.length||s.actor_frame_samples!==2*candidate.frames.length)
    throw Error('Portable native playback differs from the fitted pair');
  return audit;
}

export async function auditPair(fitted,receipts,ep,track,raw,guide,expires,episodeSha){
  const before=portable(ep,track,receipts,guide,expires,episodeSha,true);
  const intermediate=portable(ep,raw,receipts,guide,expires,episodeSha);
  const intermediateSkin=await skinProof(fitted,intermediate);
  const after=portable(ep,track,receipts,guide,expires,episodeSha);
  const engine=await skinProof(fitted,before),transfer=await skinProof(fitted,after);
  const regressions=[];
  for(const [j,r] of transfer.rows.entries()){
    const b=engine.rows[j];
    if(b.actor!==r.actor||b.frame!==r.frame||b.evaluated_vertices!==r.evaluated_vertices)
      throw Error('Mismatched native skin windows');
    if(r.maximum_floor_penetration_m>b.maximum_floor_penetration_m+.001)
      regressions.push({actor:r.actor,tick:r.frame,excessM:r.maximum_floor_penetration_m-b.maximum_floor_penetration_m});
  }
  if(regressions.length)track.comparison.holds.push('all-vertex floor regression');
  const score={engine:engine.summary,guide:intermediateSkin.summary,transfer:transfer.summary,regressions};
  return {score,artifacts:{'engine-native':before,'transfer-native':after,
    'guide-native':intermediate,'guide-skin':intermediateSkin.rows,
    'engine-skin':engine.rows,'transfer-skin':transfer.rows}};
}
