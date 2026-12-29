// tools/refinement-video/native-skin-audit.mjs — Measure every native CPU-skinned vertex without inventing contact.
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,relative,isAbsolute,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {loadFittedRuntime,buildFittedActor,exportFittedRig} from './native-fit.mjs';

const sha256=value=>createHash('sha256').update(value).digest('hex');
const fail=message=>{throw new Error(message);};
const finiteVector=(value,length)=>Array.isArray(value)&&value.length===length&&value.every(Number.isFinite);
const stringify=value=>JSON.stringify(value,(_key,item)=>{
  if(typeof item==='number'&&!Number.isFinite(item))fail('Nonfinite native skin audit result');
  return item;
},2)+'\n';

export function requireUnexpired(candidate,now=Date.now()){
  const expiry=candidate.expires_at;
  if(typeof expiry!=='string'||!/(?:Z|[+-]\d{2}:\d{2})$/.test(expiry)||!Number.isFinite(Date.parse(expiry))||Date.parse(expiry)<=now)
    fail('Native candidate is expired or has no valid nonrenewing expiry');
}

export function validateCandidate(candidate){
  requireUnexpired(candidate);
  if(candidate.schema!=='frwf2.native-retarget-candidate.v1'||candidate.fps!==60||
    !Array.isArray(candidate.frames)||!Number.isInteger(candidate.frame_count)||candidate.frame_count<1||candidate.frame_count>36000||
    candidate.frames.length!==candidate.frame_count||!Number.isFinite(candidate.duration_s)||Math.abs(candidate.duration_s-candidate.frame_count/60)>1e-7||
    candidate.training_eligible!==false||candidate.runtime_promoted!==false||
    candidate.replacement_eligible!==false||!candidate.rigs||typeof candidate.rigs!=='object')fail('Invalid bounded, unpromoted native retarget candidate');
  const actorIds=Object.keys(candidate.rigs);
  if(actorIds.length<1||actorIds.length>8||actorIds.some(id=>!/^[A-Za-z][A-Za-z0-9_-]*$/.test(id)))fail('Invalid candidate actor identifiers');
  for(const id of actorIds){
    const config=candidate.rigs[id],receipt=config.fitted_rig_receipt;
    if(!receipt||receipt.schema!=='frwf2.native-fitted-rig.v1'||receipt.profile_id!==config.profile_id||
      !Array.isArray(config.native_joint_order)||config.native_joint_order.length!==receipt.joints?.length||
      config.native_joint_order.some((name,index)=>name!==receipt.joints[index]?.name)||
      sha256(stringify(receipt))!==candidate.fitted_rig_receipt_sha256?.[config.profile_id])fail('Candidate fitted rig receipt or joint order is inconsistent');
  }
  for(let index=0;index<candidate.frames.length;index++){
    const frame=candidate.frames[index];
    if(frame.frame!==index||!Number.isFinite(frame.time_s)||Math.abs(frame.time_s-index/60)>1e-7||
      !Array.isArray(frame.actors)||frame.actors.length!==actorIds.length)fail('Native candidate frame coverage or clock is incomplete');
    const seen=new Set();
    for(const actor of frame.actors){
      const config=candidate.rigs[actor.actor],receipt=config?.fitted_rig_receipt;
      if(!config||seen.has(actor.actor)||actor.profile_id!==config.profile_id||
        !Number.isInteger(actor.root_joint_index)||receipt.joints[actor.root_joint_index]?.parent_joint_index!==null||
        !finiteVector(actor.root_local_translation_m,3)||!Array.isArray(actor.local_rotations_xyzw)||
        actor.local_rotations_xyzw.length!==receipt.joints.length||
        actor.local_rotations_xyzw.some(q=>!finiteVector(q,4)||Math.abs(Math.hypot(...q)-1)>1e-6)||
        !Array.isArray(actor.world_xyz_m)||actor.world_xyz_m.length!==receipt.joints.length||
        actor.world_xyz_m.some(point=>!finiteVector(point,3)))fail('Invalid or incomplete native local pose');
      seen.add(actor.actor);
    }
  }
  return actorIds;
}

export function applyRetargetFrame(built,receipt,pose){
  for(let index=0;index<receipt.joints.length;index++){
    const joint=receipt.joints[index],bone=built.actor.bones[joint.name];
    bone.position.fromArray(index===pose.root_joint_index?pose.root_local_translation_m:joint.rest_local.translation);
    bone.scale.fromArray(joint.rest_local.scale);
    bone.quaternion.fromArray(pose.local_rotations_xyzw[index]);
  }
  built.actor.root.updateMatrixWorld(true);
}

export async function auditNativeSkin(runtime,candidate,{candidateSha256=null,floorM=0,penetrationToleranceM=1e-5,maxVertexEvaluations=100_000_000,onProgress=null}={}){
  const actorIds=validateCandidate(candidate);
  if(!Number.isFinite(floorM)||Math.abs(floorM)>100||!Number.isFinite(penetrationToleranceM)||penetrationToleranceM<0||penetrationToleranceM>.01||
    !Number.isSafeInteger(maxVertexEvaluations)||maxVertexEvaluations<1||maxVertexEvaluations>500_000_000)fail('Invalid bounded native skin audit options');
  const {T}=runtime,states=new Map(),rows=[],point=new T.Vector3();
  let plannedVertices=0;
  try{
    for(const id of actorIds){
      const config=candidate.rigs[id],built=await buildFittedActor(runtime,config.profile_id);
      const state={built};states.set(id,state);
      const receipt=exportFittedRig(runtime,built,{nearSide:config.fitted_rig_receipt.near_side});
      if(sha256(stringify(receipt))!==candidate.fitted_rig_receipt_sha256[config.profile_id])fail('Candidate receipt does not match the actual current pinned native build');
      const meshes=[];built.actor.root.traverse(mesh=>{if(mesh.isMesh)meshes.push(mesh);});
      const vertexCount=meshes.reduce((count,mesh)=>count+mesh.geometry.attributes.position.count,0);
      plannedVertices+=vertexCount*candidate.frames.length;
      Object.assign(state,{receipt,meshes,vertexCount,firstMeshPositions:[],summary:{actor:id,profile_id:config.profile_id,
        mesh_count:meshes.length,skinned_mesh_count:meshes.filter(mesh=>mesh.isSkinnedMesh).length,vertices_per_frame:vertexCount,
        evaluated_frames:0,evaluated_vertices:0,below_floor_vertices:0,frames_with_floor_penetration:0,
        minimum_mesh_y_m:Infinity,worst_frame:null,worst_mesh:null,worst_vertex:null,
        maximum_native_fk_difference_m:0,maximum_native_segment_length_error_m:0,loop_max_vertex_gap_m:candidate.loop?0:null}});
    }
    if(plannedVertices>maxVertexEvaluations)fail('Requested native skin audit exceeds the explicit all-vertex work bound; no frames were sampled or silently omitted');
    for(let frameIndex=0;frameIndex<candidate.frames.length;frameIndex++){
      if(frameIndex%30===0)requireUnexpired(candidate);
      const frame=candidate.frames[frameIndex];
      for(const pose of frame.actors){
        const state=states.get(pose.actor),{built,receipt,meshes,summary}=state;
        applyRetargetFrame(built,receipt,pose);
        let fkGap=0,segmentError=0,minJointY=Infinity;
        for(let jointIndex=0;jointIndex<receipt.joints.length;jointIndex++){
          const joint=receipt.joints[jointIndex],bone=built.actor.bones[joint.name];
          bone.getWorldPosition(point);minJointY=Math.min(minJointY,point.y);
          fkGap=Math.max(fkGap,point.distanceTo(new T.Vector3().fromArray(pose.world_xyz_m[jointIndex])));
          if(joint.parent_joint_index!==null){
            const parent=receipt.joints[joint.parent_joint_index],parentBone=built.actor.bones[parent.name];
            const rest=Math.hypot(...joint.rest_world_xyz_m.map((value,index)=>value-parent.rest_world_xyz_m[index]));
            segmentError=Math.max(segmentError,Math.abs(point.distanceTo(parentBone.getWorldPosition(new T.Vector3()))-rest));
          }
        }
        let minimum=Infinity,maximum=-Infinity,below=0,worstMesh=null,worstVertex=null;
        const meshRows=[];
        for(let meshIndex=0;meshIndex<meshes.length;meshIndex++){
          const mesh=meshes[meshIndex],count=mesh.geometry.attributes.position.count;
          if(frameIndex===0)state.firstMeshPositions[meshIndex]=new Float64Array(count*3);
          let meshMinimum=Infinity,meshMaximum=-Infinity,meshBelow=0;
          for(let index=0;index<count;index++){
            mesh.getVertexPosition(index,point).applyMatrix4(mesh.matrixWorld);
            if(!Number.isFinite(point.x)||!Number.isFinite(point.y)||!Number.isFinite(point.z))fail('Native skin produced a nonfinite vertex');
            if(point.y<minimum){minimum=point.y;worstMesh=mesh.name||'mesh_'+meshIndex;worstVertex=index;}
            maximum=Math.max(maximum,point.y);meshMinimum=Math.min(meshMinimum,point.y);meshMaximum=Math.max(meshMaximum,point.y);
            if(point.y<floorM-penetrationToleranceM){below++;meshBelow++;}
            const first=state.firstMeshPositions[meshIndex];
            if(frameIndex===0){first[index*3]=point.x;first[index*3+1]=point.y;first[index*3+2]=point.z;}
            if(candidate.loop&&frameIndex===candidate.frames.length-1)summary.loop_max_vertex_gap_m=Math.max(summary.loop_max_vertex_gap_m,
              Math.hypot(point.x-first[index*3],point.y-first[index*3+1],point.z-first[index*3+2]));
          }
          meshRows.push({mesh_index:meshIndex,name:mesh.name||'mesh_'+meshIndex,is_skinned:!!mesh.isSkinnedMesh,vertex_count:count,
            minimum_y_m:meshMinimum,maximum_y_m:meshMaximum,below_floor_vertices:meshBelow});
        }
        summary.evaluated_frames++;summary.evaluated_vertices+=state.vertexCount;summary.below_floor_vertices+=below;
        if(below)summary.frames_with_floor_penetration++;
        if(minimum<summary.minimum_mesh_y_m){summary.minimum_mesh_y_m=minimum;summary.worst_frame=frameIndex;summary.worst_mesh=worstMesh;summary.worst_vertex=worstVertex;}
        summary.maximum_native_fk_difference_m=Math.max(summary.maximum_native_fk_difference_m,fkGap);
        summary.maximum_native_segment_length_error_m=Math.max(summary.maximum_native_segment_length_error_m,segmentError);
        rows.push({schema:'frwf2.native-skin-audit-frame.v1',frame:frameIndex,time_s:frame.time_s,phase:frame.phase??null,
          source_frame:frame.source_frame??null,source_time_s:frame.source_time_s??null,synthetic:frame.synthetic===true,
          actor:pose.actor,profile_id:pose.profile_id,minimum_mesh_y_m:minimum,maximum_mesh_y_m:maximum,
          maximum_floor_penetration_m:Math.max(0,floorM-minimum),below_floor_vertices:below,evaluated_vertices:state.vertexCount,
          worst_mesh:worstMesh,worst_vertex:worstVertex,minimum_joint_center_y_m:minJointY,
          maximum_native_fk_difference_m:fkGap,maximum_native_segment_length_error_m:segmentError,
          meshes:meshRows,native_contact_validated:false,training_eligible:false,expires_at:candidate.expires_at});
      }
      if(onProgress&&(frameIndex%60===0||frameIndex===candidate.frames.length-1))onProgress(frameIndex+1,candidate.frames.length);
    }
    requireUnexpired(candidate);
    const actors=[...states.values()].map(state=>state.summary);
    const summary={schema:'frwf2.native-skin-audit.v1',candidate_id:candidate.id,candidate_sha256:candidateSha256,
      source_revision:runtime.identity.revision,source_tree:runtime.identity.tree,three_version:runtime.identity.three.version,
      fitted_rig_receipt_sha256:candidate.fitted_rig_receipt_sha256,source_candidate_sha256:candidate.source_candidate_sha256,
      fps:60,evaluated_frames:candidate.frames.length,actor_frame_samples:rows.length,evaluated_vertices:plannedVertices,
      sampling:'every supplied frame and every fitted mesh vertex; no temporal or vertex sampling',
      skinning_method:'actual Three SkinnedMesh.getVertexPosition plus matrixWorld on actual buildActor output',
      floor:{y_m:floorM,penetration_tolerance_m:penetrationToleranceM,basis:'explicit authored horizontal review plane, not recovered venue geometry'},actors,
      native_fitted_skin_cpu_evaluated:true,native_fk_agreement_pass:actors.every(actor=>actor.maximum_native_fk_difference_m<1e-6),
      fitted_segment_invariance_pass:actors.every(actor=>actor.maximum_native_segment_length_error_m<1e-6),
      native_cpu_floor_clearance_pass:actors.every(actor=>actor.frames_with_floor_penetration===0),
      native_skin_animation_validated:false,native_contact_validated:false,source_fidelity_validated:false,replacement_eligible:false,
      runtime_promoted:false,training_eligible:false,expires_at:candidate.expires_at,
      limitations:['CPU native skin geometry is evaluated. GPU shader displacement, textures, dynamic cloth and strand fibres are not.',
        'A horizontal review plane and vertex-envelope clearance do not establish support, grasp, pair contact, or collision-free motion.',
        'The candidate remains derived/authored motion. Rest orientations, source gaps, and retarget residuals remain part of its evidence.',
        'This audit measures the supplied candidate without changing rotations, root motion, timing, or native authority.']};
    stringify(summary);return {summary,rows};
  }finally{for(const state of states.values())state.built?.actor.release();}
}

async function cli(){
  const {values}=parseArgs({options:{repo:{type:'string'},'source-manifest':{type:'string'},'dependency-manifest':{type:'string'},'three-manifest':{type:'string'},
    candidate:{type:'string'},out:{type:'string'},'floor-m':{type:'string'}},strict:true});
  const dependencyManifest=values['dependency-manifest']??values['three-manifest'];
  if(values['dependency-manifest']&&values['three-manifest']&&resolve(values['dependency-manifest'])!==resolve(values['three-manifest']))fail('Conflicting Three dependency manifests');
  if(!values.repo||!values['source-manifest']||!dependencyManifest||!values.candidate||!values.out)
    fail('Required: --repo --source-manifest --three-manifest --candidate --out');
  const candidatePath=resolve(values.candidate),size=(await stat(candidatePath)).size;
  if(size>256*1024*1024)fail('Candidate file exceeds bounded audit input size');
  const bytes=await readFile(candidatePath),candidate=JSON.parse(bytes);
  validateCandidate(candidate);
  const runtime=await loadFittedRuntime(values.repo,values['source-manifest'],dependencyManifest);
  const directory=resolve(values.out),inside=relative(runtime.repo,directory);
  if(!inside.startsWith('..')&&!isAbsolute(inside))fail('Audit output must be outside the source checkout');
  await mkdir(dirname(directory),{recursive:true});await mkdir(directory,{recursive:false,mode:0o700});
  const audit=await auditNativeSkin(runtime,candidate,{candidateSha256:sha256(bytes),floorM:Number(values['floor-m']??0),
    onProgress:(frame,total)=>console.error(`Native skin audit: ${frame}/${total} frames`)});
  const files={'native-skin-audit.json':stringify(audit.summary),'native-skin-frames.jsonl':audit.rows.map(row=>JSON.stringify(row)).join('\n')+'\n'};
  for(const [name,content] of Object.entries(files))await writeFile(resolve(directory,name),content,{flag:'wx',mode:0o600});
  await writeFile(resolve(directory,'SHA256SUMS'),Object.entries(files).map(([name,content])=>`${sha256(content)}  ${name}`).join('\n')+'\n',{flag:'wx',mode:0o600});
  console.log(stringify(audit.summary));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))cli().catch(error=>{console.error(error.stack);process.exitCode=1;});
