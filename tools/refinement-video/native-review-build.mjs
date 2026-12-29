// tools/refinement-video/native-review-build.mjs — Build a verified private native-skin review without network access.
import {readFile,writeFile,mkdir,realpath,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {resolve,dirname,relative,isAbsolute,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {validateCandidate,validateMeshes,validateAudit,requireLive,reconstructScene,auditReconstruction,exportAnimatedGLB,applyFrame,disposeScene} from './native-review.mjs';

const sha256=data=>createHash('sha256').update(data).digest('hex');
const gitBlob=data=>createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex');
const fail=message=>{throw new Error(message);};
const sha=/^[a-f0-9]{64}$/;
const EXPECTED_THREE='ef8cc6431ec0caea30aa9326dcf5d55d83f77391';
const THREE_MODULES=['package.json','LICENSE','build/three.core.js','build/three.module.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/exporters/GLTFExporter.js'];
const canonical=value=>JSON.stringify(value,(_key,item)=>{
  if(typeof item==='number'&&!Number.isFinite(item))fail('Nonfinite private review input.');
  if(item&&typeof item==='object'&&!Array.isArray(item))return Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]]));
  return item;
});
const parse=bytes=>JSON.parse(bytes.toString('utf8'));
async function bytes(path,max=64*1024*1024){
  const info=await stat(path);if(!info.isFile()||info.size>max)fail('Review input exceeds its declared file budget.');
  return readFile(path);
}
async function contained(root,name){
  if(typeof name!=='string'||!name||isAbsolute(name)||name.includes('\\')||name.split('/').some(x=>!x||x==='.'||x==='..'))fail('Invalid private input path.');
  const directory=await realpath(root),path=await realpath(resolve(directory,name)),rel=relative(directory,path);
  if(rel.startsWith('..')||isAbsolute(rel))fail('Private review input escapes its declared directory.');return path;
}
function packed(key,data,kind='json'){
  return {key,kind,bytes:data.length,sha256:sha256(data),encoding:'gzip+base64',data:gzipSync(data,{level:9}).toString('base64')};
}
function sourceRecord(path,data){return {path,bytes:data.length,sha256:sha256(data)};}

export async function loadPinnedInputs({retarget,fit,audit,three,dependencyManifest}){
  if(!retarget||!fit||!audit||!three||!dependencyManifest)fail('Required: retarget, fit, audit, three and dependency manifest paths.');
  const candidateBytes=await bytes(retarget),candidate=parse(candidateBytes),actors=validateCandidate(candidate),candidateSha=sha256(candidateBytes);
  const fitSummaryBytes=await bytes(await contained(fit,'native-fitting-summary.json')),fitSummary=parse(fitSummaryBytes);
  if(fitSummary.schema!=='frwf2.native-fitted-bundle.v1'||fitSummary.three_version!=='0.188.0'||!Array.isArray(fitSummary.files)||!Array.isArray(fitSummary.rigs))fail('Unsupported native fit bundle.');
  const fitFiles=new Map(),meshesByProfile={},rigsByProfile={},profiles=[...new Set(actors.map(id=>candidate.rigs[id].profile_id))];
  async function fittedFile(name){
    const expected=fitSummary.files.filter(f=>f.path===name);
    if(expected.length!==1||!sha.test(expected[0].sha256))fail('Fit bundle does not pin the requested native input.');
    const content=await bytes(await contained(fit,name));
    if(content.length!==expected[0].bytes||sha256(content)!==expected[0].sha256)fail(`Fitted native artifact changed: ${name}`);
    fitFiles.set(name,content);return content;
  }
  const fittingSourceBytes=await fittedFile('native-fitting-source-verification.json'),fittingSource=parse(fittingSourceBytes);
  for(const profile of profiles){
    const entries=fitSummary.rigs.filter(r=>r.profile_id===profile);
    if(entries.length!==1)fail('Fitted actor identity is missing or duplicated.');
    const entry=entries[0],rigBytes=await fittedFile(entry.rig.path),meshBytes=await fittedFile(entry.meshes?.path),rig=parse(rigBytes),capsule=parse(meshBytes);
    if(sha256(rigBytes)!==candidate.fitted_rig_receipt_sha256[profile]||capsule.rig_sha256!==sha256(rigBytes)||rig.source_identity.revision!==fitSummary.revision||capsule.source_identity.revision!==fitSummary.revision||rig.source_identity.source_manifest_sha256!==fittingSource.source_manifest_sha256||rig.source_identity.dependency_manifest_sha256!==fittingSource.dependency_manifest_sha256)fail('Candidate, fitted rig and mesh receipts do not share exact source identities.');
    for(const id of actors.filter(id=>candidate.rigs[id].profile_id===profile))if(canonical(candidate.rigs[id].fitted_rig_receipt)!==canonical(rig))fail('Embedded fitted rig differs from its pinned receipt bytes.');
    validateMeshes(capsule,rig);meshesByProfile[profile]=capsule;rigsByProfile[profile]=rig;
  }
  const auditManifestBytes=await bytes(await contained(audit,'SHA256SUMS'),1024*1024),auditExpected=new Map();
  for(const line of auditManifestBytes.toString('utf8').trim().split(/\r?\n/)){
    const match=/^([a-f0-9]{64})\s+\*?([^\r\n]+)$/.exec(line);
    if(!match||auditExpected.has(match[2]))fail('Invalid native audit checksum manifest.');auditExpected.set(match[2],match[1]);
  }
  const auditFiles=new Map();
  for(const name of ['native-skin-audit.json','native-skin-frames.jsonl']){
    const content=await bytes(await contained(audit,name));
    if(sha256(content)!==auditExpected.get(name))fail(`Native audit artifact changed: ${name}`);auditFiles.set(name,content);
  }
  const auditSummary=parse(auditFiles.get('native-skin-audit.json')),auditRows=auditFiles.get('native-skin-frames.jsonl').toString('utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line));
  validateAudit(auditSummary,auditRows,candidate,candidateSha,meshesByProfile);
  const dependencyBytes=await bytes(dependencyManifest,2*1024*1024),dependency=parse(dependencyBytes);
  if(dependency.schema!=='frwf2.external-dependency-source.v1'||dependency.repository!=='mrdoob/three.js'||dependency.revision!==EXPECTED_THREE||dependency.version!=='0.188.0'||!Array.isArray(dependency.modules)||dependency.modules.length>64)fail('Review requires the exact pinned Three188 dependency manifest.');
  const dependencyFiles=new Map();
  for(const entry of dependency.modules){
    if(dependencyFiles.has(entry.path)||!/^[a-f0-9]{40}$/.test(entry.gitBlob??''))fail('Invalid pinned dependency file.');
    const content=await bytes(await contained(three,entry.path),16*1024*1024);
    if(gitBlob(content)!==entry.gitBlob||entry.sha256&&sha256(content)!==entry.sha256)fail(`Three dependency bytes changed: ${entry.path}`);
    dependencyFiles.set(entry.path,content);
  }
  for(const name of THREE_MODULES)if(!dependencyFiles.has(name))fail(`Review dependency manifest is missing ${name}.`);
  if(parse(dependencyFiles.get('package.json')).version!=='0.188.0'||fittingSource.three?.revision!==EXPECTED_THREE)fail('Fitting and review require the same exact Three revision.');
  for(const entry of fittingSource.three.files){
    const content=dependencyFiles.get(entry.path);
    if(!content||sha256(content)!==entry.sha256||gitBlob(content)!==entry.gitBlob)fail(`Review Three bytes do not preserve the fitting dependency: ${entry.path}`);
  }
  requireLive(candidate.expires_at);
  return {candidate,candidateBytes,candidateSha,fitSummaryBytes,fittingSourceBytes,fitFiles,meshesByProfile,rigsByProfile,
    auditSummary,auditRows,auditFiles,auditManifestBytes,dependency,dependencyBytes,dependencyFiles,
    fittingDependencyManifestSha:fittingSource.dependency_manifest_sha256,
    dependencyRelation:fittingSource.dependency_manifest_sha256===sha256(dependencyBytes)?'identical_manifest':'verified_superset_with_identical_fitting_module_bytes'};
}

function installFileReader(){
  if(globalThis.FileReader)return ()=>{};
  globalThis.FileReader=class{
    readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onload?.({target:this});this.onloadend?.({target:this});}).catch(error=>this.onerror?.(error));}
    readAsDataURL(blob){blob.arrayBuffer().then(result=>{this.result=`data:${blob.type};base64,${Buffer.from(result).toString('base64')}`;this.onload?.({target:this});this.onloadend?.({target:this});}).catch(error=>this.onerror?.(error));}
  };
  return ()=>{delete globalThis.FileReader;};
}

export async function verifyGLBRoundtrip(T,GLTFLoader,data,nativeScene){
  const gltf=await new GLTFLoader().parseAsync(data,'');
  if(gltf.animations.length!==1)fail('Round-trip GLB did not retain the native animation.');
  const candidate=nativeScene.candidate,expectedEnd=(candidate.frame_count-Number(!candidate.loop))/60,metadata=gltf.animations[0].userData;
  if(Math.abs(gltf.animations[0].duration-expectedEnd)>2e-6||metadata.loop!==candidate.loop||metadata.exported_key_count!==candidate.frame_count+Number(candidate.loop)||metadata.duration_s!==candidate.frame_count/60||metadata.final_pose_hold_s!==(candidate.loop?0:1/60))fail('GLB changed the explicit take duration or loop policy.');
  const mixer=new T.AnimationMixer(gltf.scene),action=mixer.clipAction(gltf.animations[0]);
  if(!nativeScene.candidate.loop){action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;}action.play();
  const sampleFrames=[...new Set([0,nativeScene.candidate.action_start_frame??0,Math.min(nativeScene.candidate.frame_count-1,(nativeScene.candidate.action_start_frame??0)+36),nativeScene.candidate.action_end_frame_exclusive??nativeScene.candidate.frame_count-1,nativeScene.candidate.frame_count-1])];
  let maximumJointDifference=0,maximumVertexDifference=0,jointSamples=0,vertexSamples=0;
  const p=new T.Vector3(),q=new T.Vector3();
  for(const index of sampleFrames){
    applyFrame(nativeScene,index);mixer.setTime(index/60);gltf.scene.updateMatrixWorld(true);
    for(const [actorId,model] of Object.entries(nativeScene.actors)){
      const exported=gltf.scene.getObjectByName(`${actorId}_${model.profileId}`);if(!exported)fail('GLB lost the native actor root.');
      const meshes=[];exported.traverse(node=>{if(node.isMesh)meshes.push(node);});
      if(meshes.length!==model.meshes.length)fail('GLB lost native meshes.');
      for(const bone of model.bones){
        const other=exported.getObjectByName(bone.name);if(!other?.isBone)fail('GLB lost a native joint.');
        maximumJointDifference=Math.max(maximumJointDifference,p.setFromMatrixPosition(bone.matrixWorld).distanceTo(q.setFromMatrixPosition(other.matrixWorld)));jointSamples++;
      }
      for(const [meshIndex,mesh] of model.meshes.entries()){
        const other=meshes.find(m=>m.userData.nativeMeshIndex===meshIndex);if(!other||other.geometry.attributes.position.count!==mesh.geometry.attributes.position.count||!!other.isSkinnedMesh!==!!mesh.isSkinnedMesh)fail('GLB mesh/skin inventory changed.');
        const count=mesh.geometry.attributes.position.count;
        const selected=[...new Set([0,Math.floor(count/7),Math.floor(count/3),Math.floor(count/2),count-1])];
        for(const vertex of selected){
          mesh.getVertexPosition(vertex,p).applyMatrix4(mesh.matrixWorld);other.getVertexPosition(vertex,q).applyMatrix4(other.matrixWorld);
          maximumVertexDifference=Math.max(maximumVertexDifference,p.distanceTo(q));vertexSamples++;
        }
      }
    }
  }
  mixer.stopAllAction();mixer.uncacheRoot(gltf.scene);
  if(maximumJointDifference>2e-5||maximumVertexDifference>2e-5)fail('Animated GLB round-trip differs from the reconstructed native actor.');
  applyFrame(nativeScene,0);
  return {schema:'frwf2.native-review-glb-roundtrip.v1',loader:'exact Three188 GLTFLoader',sample_frames:sampleFrames,
    animation_count:gltf.animations.length,animation_duration_s:gltf.animations[0].duration,
    complete_take_duration_s:nativeScene.candidate.frame_count/60,loop:nativeScene.candidate.loop,
    final_pose_hold_s:nativeScene.candidate.loop?0:1/60,joint_samples:jointSamples,mesh_vertex_samples:vertexSamples,
    maximum_world_joint_difference_m:maximumJointDifference,maximum_world_vertex_difference_m:maximumVertexDifference,
    tolerance_m:2e-5,passed:true,browser_playback:'not-run',gpu_rendering:'not-run',expires_at:nativeScene.candidate.expires_at,
    limits:['Float32 animation and inverse-bind storage are evaluated at the listed source ticks.',
      'GLTFExporter normalizes non-unit normals for glTF; textures and native shader effects are not part of this capsule.',
      nativeScene.candidate.loop?'One declared authored closing key duplicates the first pose at the complete loop period; no new capture is claimed.':'No closing key is appended. glTF core ends at the last source tick; timing extras preserve the final 1/60 s pose hold and complete take duration.']};
}

export async function buildNativeReview(options){
  for(const key of ['retarget','fit','audit','out','three','dependencyManifest'])if(typeof options[key]!=='string'||!options[key])fail(`Missing native review input: ${key}`);
  const directory=resolve(options.out??''),sourceDirectory=dirname(fileURLToPath(import.meta.url));
  if(!options.out)fail('A new private review output directory is required.');
  try{await stat(directory);fail('Native review output already exists; choose a new private directory.');}catch(error){if(error.code!=='ENOENT')throw error;}
  for(const input of [options.retarget,options.fit,options.audit,options.three,options.dependencyManifest,sourceDirectory]){
    const absolute=resolve(input),toInput=relative(directory,absolute),fromInput=relative(absolute,directory);
    if(!toInput||!toInput.startsWith('..')&&!isAbsolute(toInput)||!fromInput||!fromInput.startsWith('..')&&!isAbsolute(fromInput))fail('Review output must be separate from every input and source directory.');
  }
  const loaded=await loadPinnedInputs(options),T=await import(pathToFileURL(resolve(options.three,'build/three.module.js')).href);
  const {GLTFExporter}=await import(pathToFileURL(resolve(options.three,'examples/jsm/exporters/GLTFExporter.js')).href);
  const {GLTFLoader}=await import(pathToFileURL(resolve(options.three,'examples/jsm/loaders/GLTFLoader.js')).href);
  const nativeScene=reconstructScene(T,loaded.candidate,loaded.meshesByProfile);
  let reconstruction,glb,roundtrip;
  try{
    reconstruction=auditReconstruction(T,nativeScene,{auditRows:loaded.auditRows});
    const restore=installFileReader();
    try{glb=await exportAnimatedGLB(T,GLTFExporter,nativeScene);}finally{restore();}
    roundtrip=await verifyGLBRoundtrip(T,GLTFLoader,glb,nativeScene);
  }finally{disposeScene(nativeScene);}
  const runtimeBytes=await bytes(resolve(sourceDirectory,'native-review.mjs'),1024*1024),templateBytes=await bytes(resolve(sourceDirectory,'native-review.html'),1024*1024),builderBytes=await bytes(fileURLToPath(import.meta.url),1024*1024);
  const resources=[packed('candidate',loaded.candidateBytes),packed('fit_summary',loaded.fitSummaryBytes),packed('fitting_source',loaded.fittingSourceBytes)];
  for(const [path,content] of loaded.fitFiles)if(path!=='native-fitting-source-verification.json')resources.push(packed(`fit:${path}`,content));
  for(const [path,content] of loaded.auditFiles)resources.push(packed(`audit:${path}`,content,path.endsWith('.jsonl')?'jsonl':'json'));
  resources.push(packed('three_core',loaded.dependencyFiles.get('build/three.core.js'),'javascript'),packed('three_module',loaded.dependencyFiles.get('build/three.module.js'),'javascript'),
    packed('three_exporter',loaded.dependencyFiles.get('examples/jsm/exporters/GLTFExporter.js'),'javascript'),packed('three_license',loaded.dependencyFiles.get('LICENSE'),'text'),packed('review_runtime',runtimeBytes,'javascript'));
  const bundle={schema:'frwf2.native-review.bundle.v1',candidate_id:loaded.candidate.id,candidate_sha256:loaded.candidateSha,expires_at:loaded.candidate.expires_at,
    resources,dependency_relation:loaded.dependencyRelation,review_dependency_manifest_sha256:sha256(loaded.dependencyBytes),
    fitting_dependency_manifest_sha256:loaded.fittingDependencyManifestSha,cpu_reconstruction:reconstruction,glb_roundtrip:roundtrip,
    browser_playback:'not-run',gpu_rendering:'not-run',native_contact_validated:false,replacement_eligible:false};
  const serialized=JSON.stringify(bundle).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  const template=templateBytes.toString('utf8');if(template.split('__NATIVE_REVIEW_BUNDLE__').length!==2)fail('Native review template has an invalid payload boundary.');
  const html=Buffer.from(template.replace('__NATIVE_REVIEW_BUNDLE__',serialized));
  requireLive(loaded.candidate.expires_at);
  await mkdir(dirname(directory),{recursive:true});await mkdir(directory,{recursive:false,mode:0o700});
  const outputs=[],save=async(name,data)=>{const content=Buffer.isBuffer(data)?data:Buffer.from(data);await writeFile(resolve(directory,name),content,{flag:'wx',mode:0o600});outputs.push(sourceRecord(name,content));};
  await save('native-review.html',html);await save(`${loaded.candidate.id}-native-skinned.glb`,Buffer.from(glb));
  await save('native-review-cpu.json',JSON.stringify(reconstruction,null,2)+'\n');await save('native-glb-roundtrip.json',JSON.stringify(roundtrip,null,2)+'\n');
  const summary={schema:'frwf2.native-review.summary.v1',candidate_id:loaded.candidate.id,candidate_sha256:loaded.candidateSha,frame_count:loaded.candidate.frame_count,fps:60,
    input_files:[sourceRecord(basename(options.retarget),loaded.candidateBytes),sourceRecord('native-fitting-summary.json',loaded.fitSummaryBytes),
      ...[...loaded.fitFiles].map(([path,content])=>sourceRecord(path,content)),...[...loaded.auditFiles].map(([path,content])=>sourceRecord(path,content)),
      sourceRecord('audit/SHA256SUMS',loaded.auditManifestBytes),sourceRecord('review-dependency-manifest.json',loaded.dependencyBytes)],
    code:[sourceRecord('native-review-build.mjs',builderBytes),sourceRecord('native-review.mjs',runtimeBytes),sourceRecord('native-review.html',templateBytes)],
    outputs:[...outputs],fitting_dependency_manifest_sha256:loaded.fittingDependencyManifestSha,review_dependency_manifest_sha256:sha256(loaded.dependencyBytes),
    dependency_relation:loaded.dependencyRelation,three_version:'0.188.0',three_revision:EXPECTED_THREE,
    native_meshes:Object.fromEntries(Object.entries(loaded.meshesByProfile).map(([id,c])=>[id,{meshes:c.meshes.length,vertices:c.meshes.reduce((sum,m)=>sum+m.positions.count,0)}])),
    cpu_reconstruction:reconstruction,glb_roundtrip:roundtrip,native_cpu_floor_clearance_pass:loaded.auditSummary.native_cpu_floor_clearance_pass,
    authored_floor_support:loaded.candidate.authored_floor_support??null,browser_playback:'not-run',gpu_rendering:'not-run',
    native_contact_validated:false,source_fidelity_validated:false,replacement_eligible:false,runtime_promoted:false,training_eligible:false,
    expires_at:loaded.candidate.expires_at,retention:'Inherited original deadline; metadata and playback holds do not delete downloaded files.'};
  await save('native-review-summary.json',JSON.stringify(summary,null,2)+'\n');
  await writeFile(resolve(directory,'SHA256SUMS'),outputs.map(file=>`${file.sha256}  ${file.path}`).join('\n')+'\n',{flag:'wx',mode:0o600});
  return {directory,...summary};
}

async function cli(){
  const {values}=parseArgs({options:{retarget:{type:'string'},fit:{type:'string'},audit:{type:'string'},out:{type:'string'},three:{type:'string'},'dependency-manifest':{type:'string'}},strict:true});
  const result=await buildNativeReview({retarget:values.retarget,fit:values.fit,audit:values.audit,out:values.out,three:values.three,dependencyManifest:values['dependency-manifest']});
  console.log(JSON.stringify({schema:result.schema,directory:result.directory,candidate_id:result.candidate_id,candidate_sha256:result.candidate_sha256,frame_count:result.frame_count,
    cpu_reconstruction_pass:result.cpu_reconstruction.native_cpu_reconstruction_agreement,glb_roundtrip_pass:result.glb_roundtrip.passed,native_cpu_floor_clearance_pass:result.native_cpu_floor_clearance_pass,
    browser_playback:result.browser_playback,replacement_eligible:false,expires_at:result.expires_at,outputs:result.outputs}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await cli();
