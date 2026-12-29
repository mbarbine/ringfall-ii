// tests/refinement-video-pipeline/native-review.test.mjs — Exercise actual skin reconstruction, saved-byte identity and the review clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,copyFile,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';

const here=dirname(fileURLToPath(import.meta.url));
let tools=resolve(here,'../../tools/refinement-video');
try{await access(resolve(tools,'native-review.mjs'));}catch{tools=resolve(here,'..');}
const api=await import(pathToFileURL(resolve(tools,'native-review.mjs')).href);
const builder=await import(pathToFileURL(resolve(tools,'native-review-build.mjs')).href);
const copy=value=>JSON.parse(JSON.stringify(value));
const sha=data=>createHash('sha256').update(data).digest('hex');
const identity=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const transform=(scale=1,x=0,y=0,z=0)=>[scale,0,0,0,0,scale,0,0,0,0,scale,0,x,y,z,1];
const attribute=(size,values)=>({item_size:size,count:values.length/size,values});
let T,GLTFExporter,GLTFLoader;
const three=process.env.FRWF2_NATIVE_REVIEW_THREE;
if(three){
  T=await import(pathToFileURL(resolve(three,'build/three.module.js')).href);
  ({GLTFExporter}=await import(pathToFileURL(resolve(three,'examples/jsm/exporters/GLTFExporter.js')).href));
  ({GLTFLoader}=await import(pathToFileURL(resolve(three,'examples/jsm/loaders/GLTFLoader.js')).href));
}else{
  try{T=await import('three');({GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js'));({GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js'));}catch{/* Geometry cases explicitly skip without Three; never count that as native evidence. */}
}

function fixture(){
  const source_identity={revision:'a'.repeat(40),asset:{sha256:'b'.repeat(64)}};
  const local=(translation)=>({translation,rotation_xyzw:[0,0,0,1],scale:[1,1,1]});
  const rig={schema:'frwf2.native-fitted-rig.v1',profile_id:'fixture',coordinate_system:{units:'m',up:'+Y',forward:'+Z',handedness:'right',matrix_layout:'column-major'},replacement_eligible:false,source_identity,
    native_joint_count:2,catalog_physics:{standingHeightM:2},joints:[
      {index:0,name:'pelvis',parent_joint_index:null,parent_bridge_matrix:transform(2,1,.5),rest_local:local([0,1,0]),rest_world_matrix:transform(2,1,2.5),rest_world_xyz_m:[1,2.5,0]},
      {index:1,name:'tip',parent_joint_index:0,parent_bridge_matrix:transform(1,.1),rest_local:local([0,.5,0]),rest_world_matrix:transform(2,1.2,3.5),rest_world_xyz_m:[1.2,3.5,0]}]};
  const material={name:'fixture',type:'MeshStandardMaterial',color:[1,1,1],opacity:1,transparent:false,side:0,roughness:.8,metalness:0,texture_loaded:false};
  const mesh=(index,skinned)=>({index,name:skinned?'skin':'attachment',is_skinned:skinned,parent_joint_index:skinned?null:1,parent_bridge_matrix:skinned?transform(2,1,.5):transform(1,0,0,.1),
    transform:{translation:skinned?[0,0,0]:[0,.1,0],rotation_xyzw:[0,0,0,1],scale:[1,1,1],matrix:skinned?identity():transform(1,0,.1),world_matrix:skinned?transform(2,1,.5):transform(2,1.2,3.7,.2)},
    positions:attribute(3,skinned?[0,0,0,.1,0,0,0,.1,0]:[0,0,0,.05,0,0,0,.05,0]),normals:attribute(3,[0,1,0,0,1,0,0,1,0]),colors:attribute(3,[1,0,0,0,1,0,0,0,1]),indices:[0,1,2],groups:[],materials:[material],
    morph_targets_relative:skinned,morph_positions:skinned?[attribute(3,[0,.05,0,0,.05,0,0,.05,0])]:[],morph_target_influences:skinned?[.5]:[],
    rest_world_bounds_m:skinned?{min:[1.4,2.55,0],max:[1.8,3.55,0]}:{min:[1.2,3.7,.2],max:[1.3,3.8,.2]},
    ...(skinned?{skin:{indices:attribute(4,[0,0,0,0,1,0,0,0,0,1,0,0]),weights:attribute(4,[1,0,0,0,1,0,0,0,.5,.5,0,0]),joint_indices:[0,1],inverse_bind_matrices:[identity(),identity()],bind_mode:'attached',bind_matrix:transform(1,.2),bind_matrix_inverse:transform(.5,-.5,-.25)}}:{})});
  const capsule={schema:'frwf2.native-fitted-meshes.v1',profile_id:'fixture',coordinate_system:rig.coordinate_system,source_identity,rig_sha256:'c'.repeat(64),replacement_eligible:false,meshes:[mesh(0,true),mesh(1,false)]};
  const candidate={schema:'frwf2.native-retarget-candidate.v1',id:'FIXTURE',fps:60,frame_count:3,loop:true,expires_at:'2099-01-01T00:00:00Z',coordinate_system:rig.coordinate_system,source_candidate_sha256:'d'.repeat(64),fitted_rig_receipt_sha256:{fixture:'c'.repeat(64)},training_eligible:false,replacement_eligible:false,runtime_promoted:false,native_contact_validated:false,source_fidelity_validated:false,
    action_start_frame:1,action_end_frame_exclusive:2,rigs:{A:{profile_id:'fixture',native_joint_order:['pelvis','tip'],fitted_rig_receipt:rig}},
    frames:Array.from({length:3},(_,frame)=>({frame,time_s:frame/60,source_frame:null,source_time_s:null,synthetic:true,pose_basis:'authored_fixture',phase:'fixture',actors:[{
      actor:'A',profile_id:'fixture',root_joint_index:0,root_local_translation_m:[0,frame===1?1.5:1,0],local_rotations_xyzw:[[0,0,frame===1?Math.SQRT1_2:0,frame===1?Math.SQRT1_2:1],[0,0,0,1]],
      world_xyz_m:frame===1?[[1,3.5,0],[0,3.7,0]]:[[1,2.5,0],[1.2,3.5,0]],canonical_target_xyz_m:Array.from({length:15},()=>[0,0,0]),joint_provenance:[{native_position_measured:false,native_rotation_measured:false},{native_position_measured:false,native_rotation_measured:false}]}]}))};
  return {rig,capsule,candidate};
}

test('60 Hz playback uses the complete frame inventory and keeps pause/loop boundaries explicit',()=>{
  const state=api.createPlaybackState(120);state.playing=true;
  assert.equal(api.advancePlayback(state,.5),30);state.speed=.5;assert.equal(api.advancePlayback(state,1),60);
  state.playing=false;assert.equal(api.advancePlayback(state,20),60);state.playing=true;state.speed=1;
  assert.equal(api.advancePlayback(state,1),0);state.loop=false;assert.equal(api.advancePlayback(state,3),119);assert.equal(state.playing,false);
  assert.throws(()=>api.advancePlayback(state,-1),/clock/);assert.throws(()=>api.requireLive('2099-01-01T00:00:00'),/deadline/);
  assert.throws(()=>api.requireLive('2000-01-01T00:00:00Z'),/expired/);
});

test('native hierarchy and frame provenance reject cyclic, incomplete and falsely observed data',()=>{
  const {rig,capsule,candidate}=fixture();api.validateCandidate(candidate);api.validateMeshes(capsule,rig);
  const cycle=copy(rig);cycle.joints[0].parent_joint_index=1;assert.throws(()=>api.validateRig(cycle),/Cyclic/);
  const missing=copy(candidate);missing.frames[1].actors[0].local_rotations_xyzw.pop();assert.throws(()=>api.validateCandidate(missing),/Incomplete/);
  const claim=copy(candidate);claim.frames[1].source_frame=2;assert.throws(()=>api.validateCandidate(claim),/claims observed/);
  const loop=copy(candidate);delete loop.loop;assert.throws(()=>api.validateCandidate(loop),/loop policy/);
  const wrong=copy(capsule);wrong.meshes[0].skin.indices.values[0]=3;assert.throws(()=>api.validateMeshes(wrong,rig),/skin indices/);
  const weights=copy(capsule);weights.meshes[0].skin.weights.values[0]=.4;assert.throws(()=>api.validateMeshes(weights,rig),/normalized/);
});

test('actual Three skin reconstruction preserves bridges, morphs, bind state and non-bone attachments',{skip:!T&&'exact Three dependency unavailable'},()=>{
  const {candidate,capsule}=fixture(),scene=api.reconstructScene(T,candidate,{fixture:capsule}),model=scene.actors.A,p=new T.Vector3();
  assert.equal(model.meshes.length,2);assert.equal(model.bones.length,2);
  model.meshes[0].getVertexPosition(0,p).applyMatrix4(model.meshes[0].matrixWorld);
  assert.ok(p.distanceTo(new T.Vector3(1.4,2.55,0))<1e-7);
  model.meshes[1].getVertexPosition(0,p).applyMatrix4(model.meshes[1].matrixWorld);
  assert.ok(p.distanceTo(new T.Vector3(1.2,3.7,.2))<1e-7);
  api.applyFrame(scene,1);
  model.meshes[0].getVertexPosition(0,p).applyMatrix4(model.meshes[0].matrixWorld);
  assert.ok(p.distanceTo(new T.Vector3(.95,3.9,0))<1e-7);
  model.meshes[1].getVertexPosition(0,p).applyMatrix4(model.meshes[1].matrixWorld);
  assert.ok(p.distanceTo(new T.Vector3(-.2,3.7,.2))<1e-7);
  assert.deepEqual(model.bones[1].position.toArray(),[0,.5,0]);
  assert.deepEqual(Array.from(model.meshes[0].geometry.attributes.skinIndex.array),capsule.meshes[0].skin.indices.values);
  assert.deepEqual(Array.from(model.meshes[0].geometry.index.array),[0,1,2]);api.disposeScene(scene);
  const changed=copy(capsule);changed.meshes[0].skin.bind_matrix_inverse[0]=1;
  assert.throws(()=>api.reconstructActor(T,candidate.rigs.A.fitted_rig_receipt,changed),/inverse bind differs/);
});

test('animated native GLB round-trips through exact Three loader at real pose samples',{skip:!T&&'exact Three dependency unavailable'},async()=>{
  const {candidate,capsule}=fixture(),scene=api.reconstructScene(T,candidate,{fixture:capsule});
  const previous=globalThis.FileReader;
  globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.();});}};
  try{
    const glb=await api.exportAnimatedGLB(T,GLTFExporter,scene),result=await builder.verifyGLBRoundtrip(T,GLTFLoader,glb,scene);
    assert.equal(result.passed,true);assert.equal(result.animation_duration_s,.05000000074505806);assert.ok(result.maximum_world_vertex_difference_m<2e-5);
    const animation=api.animationClip(T,scene);assert.equal(animation.tracks.length,3);assert.equal(animation.userData.exported_key_count,4);
    assert.match(animation.userData.closing_key,/no new source observation/);
  }finally{if(previous===undefined)delete globalThis.FileReader;else globalThis.FileReader=previous;api.disposeScene(scene);}
});

test('non-looping native GLB preserves every pose key and declares its final tick hold',{skip:!T&&'exact Three dependency unavailable'},async()=>{
  const {candidate,capsule}=fixture();candidate.loop=false;candidate.frames[2].actors=copy(candidate.frames[1].actors);
  const scene=api.reconstructScene(T,candidate,{fixture:capsule}),animation=api.animationClip(T,scene);
  assert.equal(animation.duration,3/60);assert.equal(animation.userData.exported_key_count,3);
  assert.equal(animation.userData.closing_key,null);assert.equal(animation.userData.final_pose_hold_s,1/60);
  for(const track of animation.tracks)assert.equal(track.times.length,3);
  assert.deepEqual(Array.from(animation.tracks.at(-1).values.slice(-3)),[0,1.5,0]);
  const previous=globalThis.FileReader;
  globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.();});}};
  try{
    const glb=await api.exportAnimatedGLB(T,GLTFExporter,scene),gltf=await new GLTFLoader().parseAsync(glb,''),result=await builder.verifyGLBRoundtrip(T,GLTFLoader,glb,scene);
    assert.equal(result.passed,true);assert.equal(result.loop,false);assert.equal(result.complete_take_duration_s,3/60);
    assert.ok(Math.abs(result.animation_duration_s-2/60)<1e-8);
    assert.equal(gltf.animations[0].userData.duration_s,3/60);assert.equal(gltf.animations[0].userData.closing_key,null);
    for(const track of gltf.animations[0].tracks)assert.equal(track.times.length,3);
    const mixer=new T.AnimationMixer(gltf.scene),action=mixer.clipAction(gltf.animations[0]);action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();mixer.setTime(3/60);
    assert.deepEqual(gltf.scene.getObjectByName('fixture_pelvis').position.toArray(),[0,1.5,0]);
    mixer.stopAllAction();mixer.uncacheRoot(gltf.scene);
  }finally{if(previous===undefined)delete globalThis.FileReader;else globalThis.FileReader=previous;api.disposeScene(scene);}
});

test('self-contained HTML blocks network loads and its bootstrap parses as a module',async()=>{
  const template=await readFile(resolve(tools,'native-review.html'),'utf8');
  assert.match(template,/connect-src 'none'/);assert.doesNotMatch(template,/<script[^>]+src=/i);assert.doesNotMatch(template,/<link\s/i);
  assert.equal(template.split('__NATIVE_REVIEW_BUNDLE__').length,2);
  const script=template.match(/<script type="module">([\s\S]+?)<\/script>/)[1],temp=await mkdtemp(resolve(tmpdir(),'native-review-script-'));
  try{await writeFile(resolve(temp,'bootstrap.mjs'),script);const run=spawnSync(process.execPath,['--check',resolve(temp,'bootstrap.mjs')],{encoding:'utf8'});assert.equal(run.status,0,run.stderr);}finally{await rm(temp,{recursive:true,force:true});}
});

const reviewPackage=process.env.FRWF2_NATIVE_REVIEW_PACKAGE;
let bundle,loaded;
if(reviewPackage){
  const html=await readFile(resolve(reviewPackage,'native-review.html'),'utf8');
  bundle=JSON.parse(html.match(/<script id="native-review-bundle" type="application\/json">([\s\S]+?)<\/script>/)[1]);
  loaded=await api.unpackReviewBundle(bundle,async record=>gunzipSync(Buffer.from(record.data,'base64')));
}

test('actual saved review verifies all embedded bytes and rejects tampered bytes or audit identity',{skip:!loaded&&'actual private review package unavailable'},async()=>{
  assert.equal(loaded.candidate.id,'E01');assert.equal(loaded.candidate.frames.length,450);assert.equal(loaded.audit.evaluated_vertices,41958900);
  assert.equal(loaded.meshesByProfile.chad.meshes.length,6);assert.equal(loaded.meshesByProfile.dale.meshes.length,6);
  const broken={...bundle,resources:bundle.resources.map((record,i)=>i===0?{...record,sha256:'0'.repeat(64)}:record)};
  await assert.rejects(()=>api.unpackReviewBundle(broken,async record=>gunzipSync(Buffer.from(record.data,'base64'))),/byte check/);
  assert.throws(()=>api.validateAudit({...loaded.audit,candidate_sha256:'0'.repeat(64)},loaded.auditRows,loaded.candidate,bundle.candidate_sha256,loaded.meshesByProfile),/exact candidate/);
  const expired={...bundle,expires_at:'2000-01-01T00:00:00Z'};await assert.rejects(()=>api.unpackReviewBundle(expired,async()=>new Uint8Array()),/expired/);
});

test('actual viewer controls keep 60 Hz poses independent of zoom and hold playback at expiry',{skip:!(loaded&&T)&&'actual private review and Three dependencies unavailable'},()=>{
  class Element{
    constructor(tag='DIV'){this.tagName=tag;this.listeners={};this.children=[];this.checked=false;this.clientWidth=960;this.clientHeight=560;this.value='';this.disabled=false;}
    addEventListener(name,fn){this.listeners[name]=fn;}append(child){this.children.push(child);}setPointerCapture(){}click(){if(!this.disabled)this.listeners.click?.({target:this});}
  }
  const buttons=['play','back','next','entry','action','recovery','reset-camera','download-glb','download-json'],inputs=['scrub','loop','mesh','skeleton','proxy','floor'];
  const nodes=new Map(),doc={hidden:false,listeners:{},getElementById(id){if(!nodes.has(id))nodes.set(id,new Element(buttons.includes(id)?'BUTTON':inputs.includes(id)?'INPUT':id==='speed'?'SELECT':'DIV'));return nodes.get(id);},createElement(tag){return new Element(tag.toUpperCase());},addEventListener(name,fn){this.listeners[name]=fn;},querySelectorAll(){return [...nodes.values()].filter(n=>['BUTTON','INPUT','SELECT'].includes(n.tagName));}};
  for(const id of ['mesh','loop','floor'])doc.getElementById(id).checked=true;
  const saved={document:globalThis.document,ResizeObserver:globalThis.ResizeObserver,requestAnimationFrame:globalThis.requestAnimationFrame,performance:globalThis.performance},queue=[];let now=0;
  globalThis.document=doc;globalThis.ResizeObserver=class{constructor(fn){this.fn=fn;}observe(){this.fn();}};globalThis.requestAnimationFrame=fn=>queue.push(fn);globalThis.performance={now:()=>now};
  const originalNow=Date.now;
  try{
    const rendererless={...T,WebGLRenderer:class{constructor(){throw new Error('authored no-GPU fixture');}}};
    const viewer=api.launchViewer(rendererless,GLTFExporter,loaded);queue.shift()(now);
    assert.equal(viewer.clock.position,90);assert.match(doc.getElementById('status').textContent,/WebGL2 could not start/);
    const roots=Object.values(viewer.nativeScene.actors).map(a=>a.bones[0].matrixWorld.toArray());
    doc.getElementById('view').listeners.wheel({deltaY:-200,preventDefault(){}});
    assert.deepEqual(Object.values(viewer.nativeScene.actors).map(a=>a.bones[0].matrixWorld.toArray()),roots);
    doc.getElementById('speed').listeners.change({target:{value:'.5'}});doc.getElementById('play').click();now=1000;queue.shift()(now);
    assert.equal(viewer.clock.position,120);assert.match(doc.getElementById('frame').textContent,/121 \/ 450/);
    Date.now=()=>Date.parse(loaded.candidate.expires_at);now+=16;queue.shift()(now);
    assert.equal(viewer.clock.playing,false);assert.equal(doc.getElementById('download-glb').disabled,true);assert.equal(viewer.nativeScene.root.children.length,0);
  }finally{
    Date.now=originalNow;for(const [key,value] of Object.entries(saved)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
  }
});

const fitPath=process.env.FRWF2_NATIVE_REVIEW_FIT,retargetPath=process.env.FRWF2_NATIVE_REVIEW_RETARGET,auditPath=process.env.FRWF2_NATIVE_REVIEW_AUDIT,dependencyPath=process.env.FRWF2_NATIVE_REVIEW_DEPENDENCY;
test('builder rejects changed fitted rig bytes before pairing native meshes',{skip:!(fitPath&&retargetPath&&auditPath&&dependencyPath&&three)&&'actual pinned fit inputs unavailable'},async()=>{
  const temp=await mkdtemp(resolve(tmpdir(),'native-review-fit-'));
  try{
    const summary=JSON.parse(await readFile(resolve(fitPath,'native-fitting-summary.json'),'utf8'));
    await copyFile(resolve(fitPath,'native-fitting-source-verification.json'),resolve(temp,'native-fitting-source-verification.json'));
    const name=summary.rigs[0].rig.path;await copyFile(resolve(fitPath,name),resolve(temp,name));
    summary.files.find(file=>file.path===name).sha256='0'.repeat(64);
    await writeFile(resolve(temp,'native-fitting-summary.json'),JSON.stringify(summary));
    await assert.rejects(()=>builder.loadPinnedInputs({retarget:retargetPath,fit:temp,audit:auditPath,three,dependencyManifest:dependencyPath}),/Fitted native artifact changed/);
  }finally{await rm(temp,{recursive:true,force:true});}
});
