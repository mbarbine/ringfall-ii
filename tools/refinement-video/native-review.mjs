// tools/refinement-video/native-review.mjs — Reconstruct exact fitted native skins for private offline review.
const fail=message=>{throw new Error(message);};
const finite=Number.isFinite;
const hash256=/^[a-f0-9]{64}$/;
const safeId=/^[A-Za-z0-9_-]{1,80}$/;
const clone=value=>JSON.parse(JSON.stringify(value));
const vector=(value,size,label)=>{
  if(!Array.isArray(value)||value.length!==size||value.some(x=>!finite(x)))fail(`Invalid ${label}.`);
  return value;
};
const integer=(value,low,high,label)=>{
  if(!Number.isSafeInteger(value)||value<low||value>high)fail(`Invalid ${label}.`);
  return value;
};
const quaternion=(value,label)=>{
  vector(value,4,label);
  if(Math.abs(Math.hypot(...value)-1)>2e-5)fail(`Non-unit ${label}.`);
};
const matrix=(value,label)=>{
  vector(value,16,label);
  if([3,7,11].some(i=>Math.abs(value[i])>1e-7)||Math.abs(value[15]-1)>1e-7)fail(`Non-affine ${label}.`);
};
const sourceCoordinates=value=>{
  if(value?.units!=='m'||value.up!=='+Y'||value.forward!=='+Z'||value.handedness!=='right')fail('Expected right-handed +Y-up, +Z-forward native metres.');
};

export function requireLive(expiresAt,now=Date.now()){
  const expiry=typeof expiresAt==='string'&&/(Z|[+-]\d\d:\d\d)$/.test(expiresAt)?Date.parse(expiresAt):NaN;
  if(!finite(expiry)||!finite(now)||expiry<=now)fail('Private candidate expired or has an invalid original deadline. Playback and export are held.');
  return expiry;
}

export function validateRig(rig){
  if(rig?.schema!=='frwf2.native-fitted-rig.v1'||!safeId.test(rig.profile_id??'')||rig.replacement_eligible!==false)fail('Invalid fitted native rig receipt.');
  sourceCoordinates(rig.coordinate_system);
  if(rig.coordinate_system.matrix_layout!=='column-major')fail('Unknown native matrix layout.');
  const count=integer(rig.native_joint_count,1,512,'native joint count');
  if(!Array.isArray(rig.joints)||rig.joints.length!==count)fail('Incomplete native joint inventory.');
  const names=new Set();
  for(const [i,joint] of rig.joints.entries()){
    if(joint.index!==i||typeof joint.name!=='string'||!joint.name||names.has(joint.name))fail('Native joint identity changed.');
    names.add(joint.name);
    if(joint.parent_joint_index!==null)integer(joint.parent_joint_index,0,count-1,'native parent index');
    matrix(joint.parent_bridge_matrix,'native parent bridge');
    matrix(joint.rest_world_matrix,'native rest world matrix');
    vector(joint.rest_world_xyz_m,3,'native rest position');
    vector(joint.rest_local?.translation,3,'native local translation');
    quaternion(joint.rest_local?.rotation_xyzw,'native local rotation');
    vector(joint.rest_local?.scale,3,'native local scale');
    if(joint.rest_local.scale.some(x=>x<=0))fail('Nonpositive native joint scale.');
  }
  for(let i=0;i<count;i++){
    const seen=new Set();let index=i;
    while(index!==null){
      if(seen.has(index))fail('Cyclic native hierarchy.');
      seen.add(index);index=rig.joints[index].parent_joint_index;
    }
  }
  return rig;
}

function validateAttribute(attribute,size,count,label,{integers=false,maximum=Infinity}={}){
  if(attribute?.item_size!==size||attribute.count!==count||!Array.isArray(attribute.values)||attribute.values.length!==size*count)fail(`Incomplete ${label}.`);
  if(attribute.values.some(x=>!finite(x)||(integers&&(!Number.isSafeInteger(x)||x<0||x>maximum))))fail(`Invalid ${label} values.`);
}

export function validateMeshes(capsule,rig){
  if(capsule?.schema!=='frwf2.native-fitted-meshes.v1'||capsule.profile_id!==rig.profile_id||!hash256.test(capsule.rig_sha256??'')||capsule.replacement_eligible!==false)fail('Native mesh capsule does not identify the fitted rig.');
  sourceCoordinates(capsule.coordinate_system);
  if(capsule.source_identity?.revision!==rig.source_identity?.revision||capsule.source_identity?.asset?.sha256!==rig.source_identity?.asset?.sha256)fail('Native mesh source identity changed.');
  if(!Array.isArray(capsule.meshes)||!capsule.meshes.length||capsule.meshes.length>128)fail('Invalid native mesh inventory.');
  let total=0;
  for(const [index,record] of capsule.meshes.entries()){
    if(record.index!==index||typeof record.is_skinned!=='boolean')fail('Invalid native mesh identity.');
    const count=integer(record.positions?.count,1,1000000,'mesh vertex count');total+=count;
    if(total>2000000)fail('Native geometry exceeds the offline review budget.');
    validateAttribute(record.positions,3,count,'mesh positions');
    for(const [key,size] of [['normals',3],['colors',3]])if(record[key]!==null&&record[key]!==undefined)validateAttribute(record[key],size,count,key);
    if(record.indices!==null&&(!Array.isArray(record.indices)||record.indices.length%3||record.indices.some(x=>!Number.isSafeInteger(x)||x<0||x>=count)))fail('Invalid native triangle indices.');
    matrix(record.parent_bridge_matrix,'mesh parent bridge');
    if(record.parent_joint_index!==null)integer(record.parent_joint_index,0,rig.native_joint_count-1,'mesh parent joint');
    const transform=record.transform;
    vector(transform?.translation,3,'mesh translation');quaternion(transform?.rotation_xyzw,'mesh rotation');vector(transform?.scale,3,'mesh scale');
    matrix(transform?.matrix,'mesh matrix');matrix(transform?.world_matrix,'mesh world matrix');
    if(!Array.isArray(record.materials)||!record.materials.length||record.materials.length>64||!Array.isArray(record.groups))fail('Invalid native material inventory.');
    const drawCount=record.indices?.length??count;
    for(const group of record.groups){
      integer(group.start,0,drawCount,'material group start');integer(group.count,0,drawCount-group.start,'material group count');
      integer(group.materialIndex,0,record.materials.length-1,'material group index');
    }
    for(const material of record.materials){
      if(material.color!==null)vector(material.color,3,'material colour');
      if(!finite(material.opacity)||material.opacity<0||material.opacity>1||typeof material.transparent!=='boolean'||![0,1,2].includes(material.side))fail('Invalid native material values.');
      for(const key of ['roughness','metalness'])if(material[key]!==null&&(!finite(material[key])||material[key]<0||material[key]>1))fail('Invalid native surface value.');
      if(material.texture_loaded===true)fail('The mesh capsule omits a loaded texture; reconstruct a complete texture-capable capsule first.');
    }
    if(!Array.isArray(record.morph_positions)||!Array.isArray(record.morph_target_influences)||record.morph_positions.length!==record.morph_target_influences.length||record.morph_positions.length>64||record.morph_target_influences.some(x=>!finite(x)))fail('Invalid native morph inventory.');
    record.morph_positions.forEach(value=>validateAttribute(value,3,count,'morph positions'));
    if(record.is_skinned){
      const skin=record.skin;
      if(!skin||!['attached','detached'].includes(skin.bind_mode)||!Array.isArray(skin.joint_indices)||!skin.joint_indices.length||new Set(skin.joint_indices).size!==skin.joint_indices.length||!Array.isArray(skin.inverse_bind_matrices)||skin.inverse_bind_matrices.length!==skin.joint_indices.length)fail('Incomplete native skin inventory.');
      skin.joint_indices.forEach(i=>integer(i,0,rig.native_joint_count-1,'skin joint index'));
      skin.inverse_bind_matrices.forEach(value=>matrix(value,'native inverse bind'));
      matrix(skin.bind_matrix,'native bind matrix');matrix(skin.bind_matrix_inverse,'native inverse bind matrix');
      validateAttribute(skin.indices,4,count,'skin indices',{integers:true,maximum:skin.joint_indices.length-1});
      validateAttribute(skin.weights,4,count,'skin weights');
      for(let i=0;i<count;i++){
        const values=skin.weights.values.slice(i*4,i*4+4);
        if(values.some(x=>x<0)||Math.abs(values.reduce((a,b)=>a+b,0)-1)>2e-4)fail('Native skin weights are not normalized.');
      }
    }
  }
  return capsule;
}

export function validateCandidate(candidate,now=Date.now()){
  if(candidate?.schema!=='frwf2.native-retarget-candidate.v1'||!safeId.test(candidate.id??'')||candidate.fps!==60||candidate.training_eligible!==false||candidate.replacement_eligible!==false||candidate.runtime_promoted!==false||candidate.native_contact_validated!==false||candidate.source_fidelity_validated!==false)fail('Expected a private, unqualified native retarget candidate.');
  if(typeof candidate.loop!=='boolean')fail('Native candidate loop policy must be explicit.');
  requireLive(candidate.expires_at,now);sourceCoordinates(candidate.coordinate_system);
  integer(candidate.frame_count,1,20000,'candidate frame count');
  if(!Array.isArray(candidate.frames)||candidate.frames.length!==candidate.frame_count||!hash256.test(candidate.source_candidate_sha256??''))fail('Incomplete native retarget frames or source digest.');
  const actors=Object.keys(candidate.rigs??{});
  if(!actors.length||actors.length>4||actors.some(id=>!safeId.test(id)))fail('Invalid native retarget actor inventory.');
  for(const id of actors){
    const entry=candidate.rigs[id],rig=validateRig(entry.fitted_rig_receipt);
    if(entry.profile_id!==rig.profile_id||!Array.isArray(entry.native_joint_order)||entry.native_joint_order.length!==rig.native_joint_count||entry.native_joint_order.some((name,i)=>name!==rig.joints[i].name)||!hash256.test(candidate.fitted_rig_receipt_sha256?.[rig.profile_id]??''))fail('Retarget joint order or fitted receipt identity changed.');
  }
  for(const [index,frame] of candidate.frames.entries()){
    if(frame.frame!==index||!finite(frame.time_s)||Math.abs(frame.time_s-index/60)>1e-8||typeof frame.synthetic!=='boolean'||!Array.isArray(frame.actors)||frame.actors.length!==actors.length||frame.actors.some((a,i)=>a.actor!==actors[i]))fail('Native retarget clock or actor identity changed.');
    if(frame.source_frame!==null&&(!finite(frame.source_frame)||frame.source_frame<0)||frame.synthetic&&frame.source_frame!==null)fail('Generated native frame claims observed video.');
    if(frame.source_time_s!==null&&!finite(frame.source_time_s))fail('Invalid source timestamp.');
    for(const a of frame.actors){
      const rig=candidate.rigs[a.actor].fitted_rig_receipt,count=rig.native_joint_count;
      if(a.profile_id!==rig.profile_id||!Array.isArray(a.local_rotations_xyzw)||a.local_rotations_xyzw.length!==count||!Array.isArray(a.world_xyz_m)||a.world_xyz_m.length!==count||!Array.isArray(a.joint_provenance)||a.joint_provenance.length!==count)fail('Incomplete native local joint tracks.');
      integer(a.root_joint_index,0,count-1,'native motion root');
      if(rig.joints[a.root_joint_index].parent_joint_index!==null)fail('Native motion root is not a root joint.');
      vector(a.root_local_translation_m,3,'native root translation');
      a.local_rotations_xyzw.forEach(q=>quaternion(q,'retarget local rotation'));
      a.world_xyz_m.forEach(p=>vector(p,3,'retarget world position'));
      if(!Array.isArray(a.canonical_target_xyz_m)||a.canonical_target_xyz_m.length!==15)fail('Incomplete canonical target inventory.');
      a.canonical_target_xyz_m.forEach(p=>vector(p,3,'canonical target position'));
      if(a.joint_provenance.some(p=>p.native_position_measured!==false||p.native_rotation_measured!==false))fail('Authored retarget claims measured native joint data.');
    }
  }
  return actors;
}

function staticBridge(T,values,name){
  const group=new T.Group();group.name=name;group.matrix.fromArray(values);
  if(Math.abs(group.matrix.determinant())<1e-12)fail('Singular native parent bridge.');
  group.matrix.decompose(group.position,group.quaternion,group.scale);
  group.matrixAutoUpdate=false;
  return group;
}

export function reconstructActor(T,rig,capsule){
  validateRig(rig);validateMeshes(capsule,rig);
  if(T.REVISION!=='188')fail('Native reconstruction requires the pinned Three188 implementation.');
  const root=new T.Group();root.name=`native_${rig.profile_id}`;
  const bones=rig.joints.map(j=>{
    const bone=new T.Bone();bone.name=`${rig.profile_id}_${j.name}`;
    bone.position.fromArray(j.rest_local.translation);bone.quaternion.fromArray(j.rest_local.rotation_xyzw);bone.scale.fromArray(j.rest_local.scale);
    bone.userData.nativeJointIndex=j.index;return bone;
  });
  for(const joint of rig.joints){
    const bridge=staticBridge(T,joint.parent_bridge_matrix,`${rig.profile_id}_bridge_${joint.index}`);
    (joint.parent_joint_index===null?root:bones[joint.parent_joint_index]).add(bridge);bridge.add(bones[joint.index]);
  }
  const meshes=capsule.meshes.map(record=>{
    const geometry=new T.BufferGeometry();
    for(const [source,name] of [['positions','position'],['normals','normal'],['colors','color']]){
      const value=record[source];if(value)geometry.setAttribute(name,new T.Float32BufferAttribute(value.values,value.item_size));
    }
    if(record.indices)geometry.setIndex(record.indices);
    geometry.morphTargetsRelative=record.morph_targets_relative;
    if(record.morph_positions.length)geometry.morphAttributes.position=record.morph_positions.map(a=>new T.Float32BufferAttribute(a.values,a.item_size));
    for(const group of record.groups)geometry.addGroup(group.start,group.count,group.materialIndex);
    const materials=record.materials.map(value=>{
      const material=new T.MeshStandardMaterial({color:new T.Color().fromArray(value.color??[1,1,1]),
        vertexColors:!!record.colors,roughness:value.roughness??.8,metalness:value.metalness??0,
        side:value.side,transparent:value.transparent,opacity:value.opacity});
      material.name=value.name??'';return material;
    });
    const material=materials.length===1?materials[0]:materials;
    let mesh;
    if(record.is_skinned){
      geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(record.skin.indices.values,4));
      geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(record.skin.weights.values,4));
      mesh=new T.SkinnedMesh(geometry,material);mesh.bindMode=record.skin.bind_mode;
    }else mesh=new T.Mesh(geometry,material);
    mesh.name=record.name;mesh.frustumCulled=false;
    mesh.position.fromArray(record.transform.translation);mesh.quaternion.fromArray(record.transform.rotation_xyzw);mesh.scale.fromArray(record.transform.scale);
    if(record.morph_positions.length)mesh.morphTargetInfluences=[...record.morph_target_influences];
    const bridge=staticBridge(T,record.parent_bridge_matrix,`${rig.profile_id}_mesh_bridge_${record.index}`);
    (record.parent_joint_index===null?root:bones[record.parent_joint_index]).add(bridge);bridge.add(mesh);
    mesh.userData.nativeMeshIndex=record.index;
    return mesh;
  });
  root.updateMatrixWorld(true);
  for(const [index,mesh] of meshes.entries()){
    const record=capsule.meshes[index];
    if(record.is_skinned){
      const skin=record.skin,skeleton=new T.Skeleton(skin.joint_indices.map(i=>bones[i]),skin.inverse_bind_matrices.map(m=>new T.Matrix4().fromArray(m)));
      mesh.bind(skeleton,new T.Matrix4().fromArray(skin.bind_matrix));
      mesh.bindMatrixInverse.fromArray(skin.bind_matrix_inverse);
    }
  }
  root.updateMatrixWorld(true);
  for(const [index,mesh] of meshes.entries()){
    const record=capsule.meshes[index];
    if(mesh.matrixWorld.elements.some((value,i)=>Math.abs(value-record.transform.world_matrix[i])>2e-6))fail('Reconstructed native mesh transform differs from its receipt.');
    if(mesh.isSkinnedMesh){
      if(mesh.bindMatrixInverse.elements.some((value,i)=>Math.abs(value-record.skin.bind_matrix_inverse[i])>2e-6))fail('Reconstructed native inverse bind differs from its receipt.');
      mesh.skeleton.update();
    }
  }
  return {root,bones,meshes,meshRecords:capsule.meshes,profileId:rig.profile_id,rig};
}

export function applyActorFrame(model,actorFrame){
  if(actorFrame.profile_id!==model.profileId||actorFrame.local_rotations_xyzw.length!==model.bones.length)fail('Frame does not identify this native actor.');
  for(const [i,bone] of model.bones.entries())bone.quaternion.fromArray(actorFrame.local_rotations_xyzw[i]);
  model.bones[actorFrame.root_joint_index].position.fromArray(actorFrame.root_local_translation_m);
  model.root.updateMatrixWorld(true);
  for(const mesh of model.meshes)if(mesh.isSkinnedMesh)mesh.skeleton.update();
  return model;
}

export function reconstructScene(T,candidate,meshesByProfile){
  const identities=validateCandidate(candidate),root=new T.Group(),actors={};root.name='Private_native_retarget_review';
  for(const id of identities){
    const entry=candidate.rigs[id],model=reconstructActor(T,entry.fitted_rig_receipt,meshesByProfile[entry.profile_id]);
    model.root.name=`${id}_${entry.profile_id}`;actors[id]=model;root.add(model.root);
  }
  root.updateMatrixWorld(true);
  return {root,actors,candidate};
}

export function applyFrame(nativeScene,frameIndex,now=Date.now()){
  requireLive(nativeScene.candidate.expires_at,now);integer(frameIndex,0,nativeScene.candidate.frames.length-1,'playback frame');
  const frame=nativeScene.candidate.frames[frameIndex];
  for(const actorFrame of frame.actors)applyActorFrame(nativeScene.actors[actorFrame.actor],actorFrame);
  nativeScene.root.updateMatrixWorld(true);return frame;
}

export function disposeScene(nativeScene){
  for(const model of Object.values(nativeScene.actors))for(const mesh of model.meshes){
    mesh.geometry.dispose();for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])material.dispose();
    if(mesh.isSkinnedMesh)mesh.skeleton.dispose();
  }
  nativeScene.root.clear();
}

export function createPlaybackState(frameCount){
  integer(frameCount,1,20000,'playback frame count');
  return {frameCount,position:0,playing:false,speed:1,loop:true};
}

export function advancePlayback(state,elapsedSeconds){
  if(!finite(elapsedSeconds)||elapsedSeconds<0||!finite(state.speed)||state.speed<=0||state.speed>4)fail('Invalid playback clock.');
  if(state.playing){
    const next=state.position+elapsedSeconds*60*state.speed;
    if(state.loop)state.position=next%state.frameCount;
    else if(next>=state.frameCount){state.position=state.frameCount-1;state.playing=false;}
    else state.position=next;
  }
  return Math.min(state.frameCount-1,Math.floor(state.position+1e-9));
}

function restoreRest(model){
  for(const [i,bone] of model.bones.entries()){
    const local=model.rig.joints[i].rest_local;
    bone.position.fromArray(local.translation);bone.quaternion.fromArray(local.rotation_xyzw);bone.scale.fromArray(local.scale);
  }
  model.root.updateMatrixWorld(true);for(const mesh of model.meshes)if(mesh.isSkinnedMesh)mesh.skeleton.update();
}

function cpuBounds(T,mesh){
  const box=new T.Box3().makeEmpty(),point=new T.Vector3();
  for(let i=0;i<mesh.geometry.attributes.position.count;i++)box.expandByPoint(mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld));
  return {min:box.min.toArray(),max:box.max.toArray()};
}

export function auditReconstruction(T,nativeScene,{auditRows=[],sampleFrames=null}={}){
  const candidate=nativeScene.candidate,position=new T.Vector3(),target=new T.Vector3(),actors={};
  for(const [id,model] of Object.entries(nativeScene.actors)){
    restoreRest(model);let maxRestWorldError=0,maxRestBoundsError=0;
    for(const [i,bone] of model.bones.entries())maxRestWorldError=Math.max(maxRestWorldError,...bone.matrixWorld.elements.map((x,j)=>Math.abs(x-model.rig.joints[i].rest_world_matrix[j])));
    const meshes=model.meshes.map((mesh,i)=>{
      const bounds=cpuBounds(T,mesh),expected=model.meshRecords[i].rest_world_bounds_m;
      for(const kind of ['min','max'])for(let j=0;j<3;j++)maxRestBoundsError=Math.max(maxRestBoundsError,Math.abs(bounds[kind][j]-expected[kind][j]));
      return {name:mesh.name,vertices:mesh.geometry.attributes.position.count,triangles:(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3,
        skinned:mesh.isSkinnedMesh===true,parent_joint_index:model.meshRecords[i].parent_joint_index,rest_bounds_m:bounds};
    });
    actors[id]={profile_id:model.profileId,joint_count:model.bones.length,meshes,
      rest_world_matrix_max_absolute_error:maxRestWorldError,rest_mesh_bounds_max_error_m:maxRestBoundsError,
      every_frame_world_joint_max_error_m:0,sampled_skin_minima:[]};
  }
  for(const frame of candidate.frames){
    applyFrame(nativeScene,frame.frame);
    for(const actor of frame.actors)for(const [index,bone] of nativeScene.actors[actor.actor].bones.entries()){
      const error=position.setFromMatrixPosition(bone.matrixWorld).distanceTo(target.fromArray(actor.world_xyz_m[index]));
      actors[actor.actor].every_frame_world_joint_max_error_m=Math.max(actors[actor.actor].every_frame_world_joint_max_error_m,error);
    }
  }
  const samples=[...new Set(sampleFrames??[0,candidate.action_start_frame??0,Math.min(candidate.frame_count-1,(candidate.action_start_frame??0)+36),candidate.action_end_frame_exclusive??candidate.frame_count-1,candidate.frame_count-1])].sort((a,b)=>a-b);
  const auditIndex=new Map(auditRows.map(row=>[`${row.frame}:${row.actor}`,row]));let maximumAuditDifference=null;
  for(const index of samples){
    applyFrame(nativeScene,index);
    for(const [id,model] of Object.entries(nativeScene.actors)){
      const boxes=model.meshes.map(mesh=>cpuBounds(T,mesh)),minimum=Math.min(...boxes.map(b=>b.min[1])),maximum=Math.max(...boxes.map(b=>b.max[1]));
      const actual=auditIndex.get(`${index}:${id}`),difference=actual?Math.max(Math.abs(minimum-actual.minimum_mesh_y_m),Math.abs(maximum-actual.maximum_mesh_y_m)):null;
      if(difference!==null)maximumAuditDifference=Math.max(maximumAuditDifference??0,difference);
      actors[id].sampled_skin_minima.push({frame:index,minimum_mesh_y_m:minimum,maximum_mesh_y_m:maximum,native_audit_extrema_max_difference_m:difference});
    }
  }
  const maxFK=Math.max(...Object.values(actors).map(a=>a.every_frame_world_joint_max_error_m)),maxRest=Math.max(...Object.values(actors).map(a=>a.rest_mesh_bounds_max_error_m));
  if(maxFK>2e-6||maxRest>2e-6||(maximumAuditDifference!==null&&maximumAuditDifference>2e-6))fail('Native reconstruction does not match the pinned hierarchy, bind state or skin audit.');
  applyFrame(nativeScene,0);
  return {schema:'frwf2.native-review-cpu-reconstruction.v1',candidate_id:candidate.id,frame_count:candidate.frame_count,
    every_frame_joint_samples:candidate.frame_count*Object.values(actors).reduce((sum,a)=>sum+a.joint_count,0),actors,
    skin_sampling:'Every vertex at the explicitly listed frames; native audit remains the separate every-frame skin result.',
    maximum_native_audit_extrema_difference_m:maximumAuditDifference,native_cpu_reconstruction_agreement:true,
    browser_playback:'not-run',gpu_rendering:'not-run',native_contact_validated:false,replacement_eligible:false,
    expires_at:candidate.expires_at};
}

export function animationClip(T,nativeScene){
  const candidate=nativeScene.candidate,loop=candidate.loop===true,keyCount=candidate.frame_count+Number(loop),times=Array.from({length:keyCount},(_,i)=>i/60),tracks=[];
  // Only an explicit loop gains an authored closing endpoint; a complete take holds its final pose.
  for(const [id,model] of Object.entries(nativeScene.actors)){
    const frames=candidate.frames.map(f=>f.actors.find(a=>a.actor===id));if(loop)frames.push(frames[0]);
    for(const [index,bone] of model.bones.entries())tracks.push(new T.QuaternionKeyframeTrack(`${bone.uuid}.quaternion`,times,frames.flatMap(a=>a.local_rotations_xyzw[index]),T.InterpolateLinear));
    const root=model.bones[frames[0].root_joint_index];
    tracks.push(new T.VectorKeyframeTrack(`${root.uuid}.position`,times,frames.flatMap(a=>a.root_local_translation_m),T.InterpolateLinear));
  }
  const clip=new T.AnimationClip(`${candidate.id}_native_review`,candidate.frame_count/60,tracks);
  clip.userData={timebase_hz:60,input_frame_count:candidate.frame_count,exported_key_count:keyCount,loop,
    duration_s:candidate.frame_count/60,final_pose_hold_s:loop?0:1/60,
    closing_key:loop?'authored loop boundary duplicate of first pose; no new source observation':null,source_frame:null};
  return clip;
}

export async function exportAnimatedGLB(T,GLTFExporter,nativeScene){
  const candidate=nativeScene.candidate,loop=candidate.loop===true;requireLive(candidate.expires_at);
  applyFrame(nativeScene,0);
  nativeScene.root.userData={schema:'frwf2.native-review-gltf.v1',candidate_id:candidate.id,expires_at:candidate.expires_at,
    source_candidate_sha256:candidate.source_candidate_sha256,fitted_rig_receipt_sha256:candidate.fitted_rig_receipt_sha256,
    fps:60,input_frame_count:candidate.frame_count,loop,duration_s:candidate.frame_count/60,
    loop_period_s:loop?candidate.frame_count/60:null,exported_keys:candidate.frame_count+Number(loop),final_pose_hold_s:loop?0:1/60,
    generated_closing_key:loop?'duplicate of first pose at one complete loop period; not a captured sample':null,
    nonloop_import_policy:loop?null:'Keep the last pose for the final 1/60 s tick. glTF core ends at the last key; duration_s and final_pose_hold_s extras preserve the complete take timing.',
    source_lineage:candidate.frames.map(f=>({frame:f.frame,source_frame:f.source_frame,source_time_s:f.source_time_s,synthetic:f.synthetic,pose_basis:f.pose_basis})),
    assumptions:Object.fromEntries(Object.entries(candidate.evaluation??{}).map(([id,e])=>[id,e.assumptions??null])),
    native_contact_validated:false,source_fidelity_validated:false,replacement_eligible:false,training_eligible:false,
    textures:'Not present in the fitted capsule; native geometry, vertex colours, skin and current morph state are preserved.',
    shader_effects:'Native GPU garment/strand/face shader effects are outside this review export.'};
  const result=await new GLTFExporter().parseAsync(nativeScene.root,{binary:true,trs:true,onlyVisible:false,animations:[animationClip(T,nativeScene)]});
  requireLive(candidate.expires_at);
  if(!(result instanceof ArrayBuffer))fail('Native GLB exporter did not return binary data.');
  return result;
}

export async function sha256Bytes(bytes){
  if(!globalThis.crypto?.subtle)fail('SubtleCrypto is required to verify the embedded private artifact bytes.');
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
}

export function validateAudit(audit,rows,candidate,candidateSha,meshesByProfile){
  if(audit?.schema!=='frwf2.native-skin-audit.v1'||audit.candidate_sha256!==candidateSha||audit.candidate_id!==candidate.id||audit.expires_at!==candidate.expires_at||audit.source_candidate_sha256!==candidate.source_candidate_sha256||audit.fps!==60||audit.evaluated_frames!==candidate.frame_count||audit.replacement_eligible!==false||audit.native_contact_validated!==false)fail('Native skin audit does not identify this exact candidate and deadline.');
  const identities=Object.keys(candidate.rigs),expected=candidate.frame_count*identities.length;
  if(!Array.isArray(rows)||rows.length!==expected||audit.actor_frame_samples!==expected)fail('Incomplete native skin audit sample inventory.');
  for(const id of identities){
    const rig=candidate.rigs[id].fitted_rig_receipt,profile=rig.profile_id;
    if(audit.source_revision!==rig.source_identity.revision||audit.fitted_rig_receipt_sha256?.[profile]!==candidate.fitted_rig_receipt_sha256[profile])fail('Native audit and fitted source disagree.');
  }
  const keys=new Set();
  for(const row of rows){
    if(row.schema!=='frwf2.native-skin-audit-frame.v1'||!identities.includes(row.actor)||row.expires_at!==candidate.expires_at||row.native_contact_validated!==false||row.training_eligible!==false)fail('Native audit sample identity changed.');
    integer(row.frame,0,candidate.frame_count-1,'audited frame');
    const key=`${row.frame}:${row.actor}`,frame=candidate.frames[row.frame],profile=candidate.rigs[row.actor].profile_id;
    if(keys.has(key)||row.profile_id!==profile||!finite(row.time_s)||Math.abs(row.time_s-frame.time_s)>1e-8||row.source_frame!==frame.source_frame||row.synthetic!==frame.synthetic||!finite(row.minimum_mesh_y_m)||!finite(row.maximum_mesh_y_m))fail('Native audit sample clock or geometry is inconsistent.');
    keys.add(key);
    const vertexCount=meshesByProfile[profile].meshes.reduce((sum,mesh)=>sum+mesh.positions.count,0);
    if(row.evaluated_vertices!==vertexCount)fail('Native audit vertex inventory differs from the fitted meshes.');
  }
  return audit;
}

export async function unpackReviewBundle(bundle,decode){
  if(bundle?.schema!=='frwf2.native-review.bundle.v1'||!Array.isArray(bundle.resources)||bundle.resources.length>40)fail('Unknown native review bundle.');
  requireLive(bundle.expires_at);
  const records=new Map(),objects=new Map(),modules={};let total=0;
  for(const record of bundle.resources){
    if(typeof record.key!=='string'||records.has(record.key)||!hash256.test(record.sha256??'')||record.encoding!=='gzip+base64'||!Number.isSafeInteger(record.bytes)||record.bytes<0||record.bytes>64*1024*1024)fail('Invalid embedded native resource receipt.');
    total+=record.bytes;if(total>256*1024*1024)fail('Embedded native review exceeds its byte budget.');
    const bytes=await decode(record);
    if(bytes.byteLength!==record.bytes||await sha256Bytes(bytes)!==record.sha256)fail(`Embedded native resource failed its byte check: ${record.key}`);
    const text=new TextDecoder().decode(bytes);records.set(record.key,record);
    if(record.kind==='json')objects.set(record.key,JSON.parse(text));
    else if(record.kind==='jsonl')objects.set(record.key,text.trim().split(/\r?\n/).map(line=>JSON.parse(line)));
    else modules[record.key]=text;
  }
  const candidate=objects.get('candidate');validateCandidate(candidate);
  if(candidate.id!==bundle.candidate_id||candidate.expires_at!==bundle.expires_at||records.get('candidate')?.sha256!==bundle.candidate_sha256)fail('Native review header and candidate identity disagree.');
  const fit=objects.get('fit_summary'),meshesByProfile={};
  if(fit?.schema!=='frwf2.native-fitted-bundle.v1')fail('Missing fitted native bundle.');
  for(const profile of [...new Set(Object.values(candidate.rigs).map(r=>r.profile_id))]){
    const entries=fit.rigs.filter(r=>r.profile_id===profile);if(entries.length!==1)fail('Embedded fitted actor identity is ambiguous.');
    const entry=entries[0],rigKey=`fit:${entry.rig.path}`,meshKey=`fit:${entry.meshes.path}`,rig=objects.get(rigKey),capsule=objects.get(meshKey);
    if(records.get(rigKey)?.sha256!==entry.rig.sha256||records.get(meshKey)?.sha256!==entry.meshes.sha256||candidate.fitted_rig_receipt_sha256[profile]!==entry.rig.sha256||capsule?.rig_sha256!==entry.rig.sha256)fail('Embedded fitted mesh and rig hashes disagree.');
    if(JSON.stringify(rig)!==JSON.stringify(Object.values(candidate.rigs).find(r=>r.profile_id===profile).fitted_rig_receipt))fail('Embedded native hierarchy changed.');
    validateMeshes(capsule,rig);meshesByProfile[profile]=capsule;
  }
  const audit=objects.get('audit:native-skin-audit.json'),auditRows=objects.get('audit:native-skin-frames.jsonl');
  validateAudit(audit,auditRows,candidate,bundle.candidate_sha256,meshesByProfile);
  for(const name of ['three_core','three_module','three_exporter','review_runtime','three_license'])if(typeof modules[name]!=='string')fail('Missing embedded review dependency.');
  requireLive(candidate.expires_at);
  return {candidate,meshesByProfile,audit,auditRows,modules,records,bundle};
}

export function launchViewer(T,GLTFExporter,loaded){
  const {candidate,audit,auditRows,bundle}=loaded,document=globalThis.document,$=id=>document.getElementById(id);
  const nativeScene=reconstructScene(T,candidate,loaded.meshesByProfile),clock=createPlaybackState(candidate.frame_count);
  clock.loop=candidate.loop;$('loop').checked=candidate.loop;
  const identities=Object.keys(nativeScene.actors),sourceFrames=candidate.frames.filter(f=>f.source_frame!==null).length;
  const meshes=Object.values(nativeScene.actors).flatMap(a=>a.meshes),vertices=meshes.reduce((sum,m)=>sum+m.geometry.attributes.position.count,0);
  $('title').textContent=`${candidate.id} · native motion review`;
  $('summary').textContent=`${candidate.frame_count} samples · 60 Hz · ${(candidate.frame_count/60).toFixed(2)} s · ${sourceFrames} source-linked samples`;
  $('geometry').textContent=`${vertices.toLocaleString()} native vertices · ${meshes.length} meshes · ${identities.map(id=>nativeScene.actors[id].bones.length+' joints/'+id).join(' · ')}`;
  $('expiry').textContent=new Date(candidate.expires_at).toLocaleString(undefined,{timeZoneName:'short'});
  $('license').textContent=loaded.modules.three_license;
  $('fingerprint').textContent=bundle.candidate_sha256;
  $('cpu').textContent=`CPU hierarchy/skin reconstruction matched. Animated GLB round-trip passed. Packaged browser/GPU qualification: ${bundle.gpu_rendering}.`;
  $('floor-state').textContent=audit.native_cpu_floor_clearance_pass?'All-frame CPU vertex envelope clears the authored floor.':'The uncorrected native mesh crosses the authored floor; inspect the reported penetration.';
  $('support-note').textContent=candidate.authored_floor_support?'Floor clearance uses explicit root lifts. Rotations and fixed native segments are unchanged; source-position discrepancy increases.':'Original retarget root motion is retained. Native mesh support and contact are unqualified.';
  $('export-policy').textContent=candidate.loop?'GLB carries all original pose samples plus one explicitly authored loop-closing key. JSON keeps source gaps, joint provenance, root adjustments and measurement telemetry.':'GLB carries all original pose samples without a closing key. Timing extras retain the final 1/60 s pose hold; importers must honor that hold for the complete take duration. JSON keeps source gaps, joint provenance, root adjustments and measurement telemetry.';
  const table=$('actor-summary');
  for(const id of identities){
    const model=nativeScene.actors[id],support=candidate.authored_floor_support?.actors?.[id],evaluation=candidate.evaluation?.[id],row=document.createElement('tr');
    const cells=[`${id} · ${model.profileId}`,`${model.rig.catalog_physics.standingHeightM.toFixed(4).replace(/0+$/,'').replace(/\.$/,'')} m`,
      support?`${(support.selected.maximum_world_root_lift_m*100).toFixed(2)} cm`:'none',
      support?`${(support.source_residual_rms_m.raw*100).toFixed(1)} → ${(support.source_residual_rms_m.supported*100).toFixed(1)} cm`:
        `${(evaluation.source_linked_target_residual_rms_m*100).toFixed(1)} cm`];
    for(const value of cells){const cell=document.createElement('td');cell.textContent=value;row.append(cell);}table.append(row);
  }
  $('assumptions').textContent='Abdomen orientation and axial twist are authored. Head, hands, feet and the 30 finger joints per wrestler keep fitted local rest orientation. A complete track is not complete measured motion. Near/far anatomy remains an explicit unverified assignment.';
  $('gap-ledger').textContent=JSON.stringify(candidate.gap_ledger??[],null,2);
  const scene=new T.Scene();scene.background=new T.Color(0x101820);scene.add(nativeScene.root);
  scene.add(new T.HemisphereLight(0xd6edff,0x38414a,2.5));
  const key=new T.DirectionalLight(0xfff3df,3.2);key.position.set(3,5,4);scene.add(key);
  const rim=new T.DirectionalLight(0x94c5ff,1.8);rim.position.set(-4,3,-2);scene.add(rim);
  const floor=new T.Mesh(new T.PlaneGeometry(12,12),new T.MeshStandardMaterial({color:0x222e38,roughness:1,metalness:0,side:T.DoubleSide,transparent:true,opacity:.82}));
  floor.rotation.x=-Math.PI/2;floor.position.y=-.002;scene.add(floor);
  const grid=new T.GridHelper(12,24,0x637581,0x344550);grid.position.y=-.001;scene.add(grid);
  const camera=new T.PerspectiveCamera(38,1,.02,80),orbit={yaw:.55,pitch:1.18,radius:5.7,target:new T.Vector3(0,.92,0)};
  const updateCamera=()=>{
    camera.position.set(orbit.target.x+orbit.radius*Math.sin(orbit.pitch)*Math.sin(orbit.yaw),orbit.target.y+orbit.radius*Math.cos(orbit.pitch),orbit.target.z+orbit.radius*Math.sin(orbit.pitch)*Math.cos(orbit.yaw));
    camera.lookAt(orbit.target);camera.updateMatrixWorld(true);
  };updateCamera();
  const overlay=new T.Group();scene.add(overlay);
  const sourceBones=[[0,1],[1,2],[1,3],[3,4],[4,5],[1,6],[6,7],[7,8],[0,9],[9,10],[10,11],[0,12],[12,13],[13,14]],lines={};
  for(const [i,id] of identities.entries()){
    const model=nativeScene.actors[id],edges=model.rig.joints.filter(j=>j.parent_joint_index!==null).map(j=>[j.parent_joint_index,j.index]);
    const line=(count,color)=>{
      const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(count*6),3));
      const result=new T.LineSegments(geometry,new T.LineBasicMaterial({color,depthTest:false,transparent:true,opacity:.85}));result.renderOrder=5;overlay.add(result);return result;
    };
    lines[id]={native:line(edges.length,i===0?0x86e3ff:0xffcd7f),proxy:line(sourceBones.length,0xacf285),edges};
  }
  const canvas=$('view'),stage=$('stage');let renderer=null,expired=false,previous=-1,last=performance.now();
  try{
    renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
    renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
    $('status').textContent='Native geometry ready. Drag to orbit, shift-drag to pan, scroll to zoom.';
  }catch(error){$('status').textContent=`WebGL2 could not start on this browser: ${error.message}. The verified pose data and GLB download remain available.`;}
  const auditIndex=new Map(auditRows.map(row=>[`${row.frame}:${row.actor}`,row]));
  function resize(){
    const width=Math.max(1,stage.clientWidth),height=Math.max(1,stage.clientHeight);camera.aspect=width/height;camera.updateProjectionMatrix();
    if(renderer)renderer.setSize(width,height,false);
  }
  const observer=new ResizeObserver(resize);observer.observe(stage);resize();
  function update(frameIndex){
    const frame=applyFrame(nativeScene,frameIndex);$('scrub').value=String(frameIndex);$('frame').textContent=`${frameIndex+1} / ${candidate.frame_count}`;
    $('clock').textContent=`${frame.time_s.toFixed(3)} s`;$('phase').textContent=String(frame.phase??frame.pose_basis);
    $('origin').textContent=frame.source_frame===null?'Generated interval · no corresponding source frame':`Source frame ${frame.source_frame.toFixed(3)} · source ${frame.source_time_s?.toFixed(3)??'unknown'} s`;
    $('origin').className=frame.source_frame===null?'pill generated':'pill supported';
    $('frame-detail').textContent=frame.actors.map(a=>{
      const row=auditIndex.get(`${frameIndex}:${a.actor}`),lift=a.authored_floor_support?.world_root_delta_m?.[1]??0;
      return `${a.actor} · skin min ${(row.minimum_mesh_y_m*1000).toFixed(2)} mm · root lift ${(lift*100).toFixed(2)} cm · target RMS ${(a.telemetry.mapped_target_residual_rms_m*100).toFixed(1)} cm`;
    }).join('\n');
    for(const actor of frame.actors){
      const model=nativeScene.actors[actor.actor],entry=lines[actor.actor];
      const native=entry.native.geometry.attributes.position.array,proxy=entry.proxy.geometry.attributes.position.array;
      for(const [i,edge] of entry.edges.entries())for(let side=0;side<2;side++)new T.Vector3().setFromMatrixPosition(model.bones[edge[side]].matrixWorld).toArray(native,i*6+side*3);
      for(const [i,edge] of sourceBones.entries())for(let side=0;side<2;side++)proxy.set(actor.canonical_target_xyz_m[edge[side]],i*6+side*3);
      entry.native.geometry.attributes.position.needsUpdate=true;entry.proxy.geometry.attributes.position.needsUpdate=true;
      entry.native.visible=$('skeleton').checked;entry.proxy.visible=$('proxy').checked;
    }
    meshes.forEach(mesh=>{mesh.visible=$('mesh').checked;});floor.visible=grid.visible=$('floor').checked;previous=frameIndex;
  }
  function pause(){clock.playing=false;$('play').textContent='Play';}
  function seek(index){pause();clock.position=Math.max(0,Math.min(candidate.frame_count-1,index));previous=-1;}
  $('scrub').max=String(candidate.frame_count-1);$('scrub').addEventListener('input',event=>seek(Number(event.target.value)));
  $('play').addEventListener('click',()=>{if(expired)return;clock.playing=!clock.playing;$('play').textContent=clock.playing?'Pause':'Play';last=performance.now();});
  $('back').addEventListener('click',()=>seek(Math.floor(clock.position)-1));$('next').addEventListener('click',()=>seek(Math.floor(clock.position)+1));
  $('speed').addEventListener('change',event=>{clock.speed=Number(event.target.value);});$('loop').addEventListener('change',event=>{clock.loop=event.target.checked;});
  for(const id of ['mesh','skeleton','proxy','floor'])$(id).addEventListener('change',()=>{previous=-1;});
  for(const [id,index] of [['entry',0],['action',candidate.action_start_frame??0],['recovery',candidate.action_end_frame_exclusive??candidate.frame_count-1]])$(id).addEventListener('click',()=>seek(index));
  $('reset-camera').addEventListener('click',()=>{orbit.yaw=.55;orbit.pitch=1.18;orbit.radius=5.7;orbit.target.set(0,.92,0);updateCamera();});
  let drag=null;
  canvas.addEventListener('pointerdown',event=>{drag={x:event.clientX,y:event.clientY,pan:event.shiftKey||event.button===2};canvas.setPointerCapture(event.pointerId);});
  canvas.addEventListener('pointermove',event=>{
    if(!drag)return;const dx=event.clientX-drag.x,dy=event.clientY-drag.y;drag.x=event.clientX;drag.y=event.clientY;
    if(drag.pan){orbit.target.addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0),-dx*orbit.radius*.0015);orbit.target.addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld,1),dy*orbit.radius*.0015);}
    else{orbit.yaw-=dx*.006;orbit.pitch=Math.max(.08,Math.min(Math.PI-.08,orbit.pitch+dy*.006));}updateCamera();
  });
  canvas.addEventListener('pointerup',()=>{drag=null;});canvas.addEventListener('pointercancel',()=>{drag=null;});canvas.addEventListener('contextmenu',event=>event.preventDefault());
  canvas.addEventListener('wheel',event=>{event.preventDefault();orbit.radius=Math.max(1.5,Math.min(22,orbit.radius*Math.exp(event.deltaY*.001)));updateCamera();},{passive:false});
  document.addEventListener('keydown',event=>{
    if(/INPUT|SELECT|TEXTAREA|BUTTON/.test(event.target.tagName))return;
    if(event.code==='Space'){event.preventDefault();$('play').click();}else if(event.code==='ArrowRight'){event.preventDefault();seek(Math.floor(clock.position)+1);}else if(event.code==='ArrowLeft'){event.preventDefault();seek(Math.floor(clock.position)-1);}else if(event.code==='Home'){event.preventDefault();seek(0);}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();last=performance.now();});
  async function download(kind){
    requireLive(candidate.expires_at);pause();const button=$(kind);button.disabled=true;
    try{
      const data=kind==='download-glb'?await exportAnimatedGLB(T,GLTFExporter,nativeScene):JSON.stringify(candidate);
      requireLive(candidate.expires_at);const blob=new Blob([data],{type:kind==='download-glb'?'model/gltf-binary':'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');
      link.href=url;link.download=`${candidate.id}-native-${kind==='download-glb'?'skinned.glb':'retarget.json'}`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);previous=-1;
    }catch(error){$('status').textContent=error.message;}finally{if(!expired)button.disabled=false;}
  }
  $('download-glb').addEventListener('click',()=>download('download-glb'));$('download-json').addEventListener('click',()=>download('download-json'));
  function expire(error){
    expired=true;pause();disposeScene(nativeScene);overlay.visible=false;if(renderer){renderer.clear();renderer.dispose();}
    $('status').textContent=error.message;document.querySelectorAll('button,input,select').forEach(control=>{control.disabled=true;});
  }
  clock.position=candidate.action_start_frame??0;
  function tick(now){
    if(expired)return;
    try{
      requireLive(candidate.expires_at);const frame=advancePlayback(clock,Math.max(0,(now-last)/1000));last=now;
      if(frame!==previous)update(frame);if(!clock.playing)$('play').textContent='Play';if(renderer)renderer.render(scene,camera);
    }catch(error){expire(error);return;}requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);$('loading').hidden=true;
  return {nativeScene,clock,camera,renderer,pause,seek};
}
