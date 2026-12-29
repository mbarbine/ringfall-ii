// tools/refinement-video/native-fit.mjs — Export the original fitted native actor for offline motion consumers.
import {readFile,writeFile,mkdir,stat,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,relative,isAbsolute,dirname,posix} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

const fullSha=/^[a-f0-9]{40}$/;
const sha256=value=>createHash('sha256').update(value).digest('hex');
const blob=value=>createHash('sha1').update(`blob ${value.length}\0`).update(value).digest('hex');
const fail=message=>{throw new Error(message);};
const plain=value=>JSON.parse(JSON.stringify(value));
const stringify=value=>JSON.stringify(value,(_key,item)=>{
  if(typeof item==='number'&&!Number.isFinite(item))fail('Nonfinite native fitted output');
  return item;
},2)+'\n';
const imported=/(?:^\s*import\s*(?:[^;]*?\bfrom\s*)?|^\s*export\s*(?:\{[^}]*\}|\*(?:\s+as\s+\w+)?)\s*from\s*|\bimport\s*\(\s*)["']([^"']+)["']/gm;

function safeRelative(value){
  if(typeof value!=='string'||isAbsolute(value)||value.includes('\\')||/[\x00-\x1f\x7f]/.test(value)||
    value.split('/').some(part=>!part||part==='.'||part==='..'))fail('Invalid pinned file path');
  return value;
}

async function verifyFiles(root,entries,{maxBytes=16*1024*1024}={}){
  if(!Array.isArray(entries)||entries.length<1||entries.length>10000)fail('Invalid pinned file list');
  const directory=await realpath(root),seen=new Set(),records=[],contents=new Map();
  for(const entry of entries){
    const path=safeRelative(entry?.path);
    if(seen.has(path)||!fullSha.test(entry.gitBlob??''))fail('Duplicate or invalid pinned file digest');
    seen.add(path);
    const filename=resolve(directory,path),actual=await realpath(filename),inside=relative(directory,actual);
    if(inside.startsWith('..')||isAbsolute(inside))fail('Pinned file leaves its declared root');
    const info=await stat(actual);
    if(!info.isFile()||info.size>maxBytes)fail('Invalid or oversized pinned file');
    const bytes=await readFile(actual);
    if(blob(bytes)!==entry.gitBlob)fail('Pinned file byte mismatch: '+path);
    records.push({path,gitBlob:entry.gitBlob,sha256:sha256(bytes),bytes:bytes.length});
    contents.set(path,bytes);
  }
  return {root:directory,records,contents};
}

function verifyImportCoverage(files,roots,{external,packageRoot=null}={}){
  const seen=new Set();
  function visit(path){
    if(seen.has(path))return;
    seen.add(path);
    const source=files.get(path);
    if(!source)fail('Pinned closure omits imported file: '+path);
    if(!/\.(?:m?js)$/.test(path))return;
    for(const match of source.toString('utf8').matchAll(imported)){
      const dependency=match[1];
      if(dependency.startsWith('.')){
        const target=posix.normalize(posix.join(posix.dirname(path),dependency));
        safeRelative(target);
        const choices=[target,target+'.js',target+'.mjs',target+'.json',target+'/index.js'].filter(item=>files.has(item));
        if(choices.length!==1)fail('Pinned closure omits or ambiguously resolves: '+path+' -> '+dependency);
        visit(choices[0]);
      }else if(dependency==='three'){
        if(packageRoot)visit(packageRoot);
        else external?.add('build/three.module.js');
      }else if(dependency.startsWith('three/addons/')){
        const target='examples/jsm/'+dependency.slice('three/addons/'.length);
        if(packageRoot)visit(target);else external?.add(target);
      }else if(!dependency.startsWith('node:'))fail('Unverified external import: '+dependency);
    }
  }
  for(const root of roots)visit(root);
  return seen.size;
}

export async function loadFittedRuntime(repoRoot,sourceManifestPath,dependencyManifestPath){
  const sourceBytes=await readFile(sourceManifestPath),dependencyBytes=await readFile(dependencyManifestPath);
  const sourceManifest=JSON.parse(sourceBytes),dependencyManifest=JSON.parse(dependencyBytes);
  if(sourceManifest.schema!=='frwf2.exact-source-native-rig-fixture.v1'||sourceManifest.complete!==true||
    !fullSha.test(sourceManifest.revision??'')||!fullSha.test(sourceManifest.tree??'')||
    !sourceManifest.roots?.includes('src/actors.js')||!sourceManifest.roots?.includes('src/league.js'))fail('Invalid exact native fitting source manifest');
  if(dependencyManifest.schema!=='frwf2.external-dependency-source.v1'||dependencyManifest.repository!=='mrdoob/three.js'||
    dependencyManifest.version!=='0.188.0'||!fullSha.test(dependencyManifest.revision??''))fail('Exact supported Three 0.188.0 dependency is required');
  const source=await verifyFiles(repoRoot,sourceManifest.modules);
  const assets=await verifyFiles(source.root,sourceManifest.assets,{maxBytes:64*1024*1024});
  const dependency=await verifyFiles(resolve(source.root,'node_modules/three'),dependencyManifest.modules);
  const project=JSON.parse(source.contents.get('package.json')??'null'),threePackage=JSON.parse(dependency.contents.get('package.json')??'null');
  if(project?.dependencies?.three!=='0.188.0'||threePackage?.version!=='0.188.0'||
    threePackage?.exports?.['.']?.import!=='./build/three.module.js')fail('Repository and installed Three versions must match exactly');
  const external=new Set();
  const sourceImports=verifyImportCoverage(source.contents,sourceManifest.roots,{external});
  external.add('examples/jsm/loaders/GLTFLoader.js');
  const dependencyImports=verifyImportCoverage(dependency.contents,[...external],{packageRoot:'build/three.module.js'});
  const T=await import(pathToFileURL(resolve(dependency.root,'build/three.module.js')).href);
  const {GLTFLoader}=await import(pathToFileURL(resolve(dependency.root,'examples/jsm/loaders/GLTFLoader.js')).href);
  const {buildActor}=await import(pathToFileURL(resolve(source.root,'src/actors.js')).href);
  const {fighters}=await import(pathToFileURL(resolve(source.root,'src/league.js')).href);
  const art=JSON.parse(source.contents.get('src/data/visuals.json')??'null');
  if(T.REVISION!=='188'||typeof buildActor!=='function'||!fighters||!art?.fighters)fail('Unsupported native fitting API');
  if(typeof document!=='undefined')fail('This adapter requires the declared DOM-free native fitting path');
  return {T,GLTFLoader,buildActor,fighters,art,repo:source.root,assets,
    identity:{schema:'frwf2.native-fitting-source-verification.v1',revision:sourceManifest.revision,tree:sourceManifest.tree,
      source_manifest_sha256:sha256(sourceBytes),dependency_manifest_sha256:sha256(dependencyBytes),
      source_files:source.records,source_import_files:sourceImports,assets:assets.records,
      three:{repository:dependencyManifest.repository,revision:dependencyManifest.revision,version:threePackage.version,tag:dependencyManifest.tag??null,
        files:dependency.records,import_files:dependencyImports},node:process.version,
      boundary:'Pinned original game modules and exact Three dependency, actual buildActor with null texture arguments and no DOM. No GPU or shader execution.'}};
}

function glbDocument(bytes){
  if(bytes.length<20||bytes.readUInt32LE(0)!==0x46546c67||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length)fail('Invalid original GLB header');
  const length=bytes.readUInt32LE(12),type=bytes.readUInt32LE(16);
  if(type!==0x4e4f534a||length%4||length+20>bytes.length)fail('Invalid original GLB JSON chunk');
  const document=JSON.parse(bytes.subarray(20,20+length).toString('utf8'));
  if(document.asset?.version!=='2.0'||document.extensionsRequired?.length||document.images?.length||
    document.buffers?.length!==1||document.buffers.some(buffer=>buffer.uri!==undefined))fail('Native headless fitting requires the verified self-contained untextured original GLB');
  return document;
}

export async function buildFittedActor(runtime,id){
  if(!/^[a-z][a-z0-9_]*$/.test(id)||!Object.hasOwn(runtime.fighters,id)||!Object.hasOwn(runtime.art.fighters,id))fail('Unknown native actor profile');
  const model=runtime.art.fighters[id].model;
  if(typeof model!=='string'||!model.startsWith('/characters/')||!model.endsWith('.glb'))fail('Unsupported original actor asset path');
  const path=safeRelative('public'+model),bytes=runtime.assets.contents.get(path);
  if(!bytes)fail('Native fitting asset is absent from the verified source manifest');
  glbDocument(bytes);
  const source=await new runtime.GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const actor=runtime.buildActor(id,source.scene,{skin:null,hair:null,creation:null,reference:null});
  actor.root.updateMatrixWorld(true);
  return {actor,asset:runtime.assets.records.find(entry=>entry.path===path),source};
}

function transform(node){
  return {name:node.name||null,translation:node.position.toArray(),rotation_xyzw:node.quaternion.toArray(),scale:node.scale.toArray(),
    matrix:node.matrix.toArray(),world_matrix:node.matrixWorld.toArray()};
}

function bridge(T,node,bones,indices){
  let parent=node.parent;
  while(parent&&!bones.has(parent))parent=parent.parent;
  const actualParent=node.parent?.matrixWorld??new T.Matrix4();
  const matrix=parent?new T.Matrix4().copy(parent.matrixWorld).invert().multiply(actualParent):actualParent;
  return {parent_joint_index:parent?indices.get(parent):null,parent_bridge_matrix:matrix.toArray()};
}

function bounds(T,node){
  const box=new T.Box3().setFromObject(node,true);
  return {min:box.min.toArray(),max:box.max.toArray(),size:box.getSize(new T.Vector3()).toArray()};
}

export function exportFittedRig(runtime,built,{nearSide='left'}={}){
  if(!['left','right'].includes(nearSide))fail('Explicit anatomical near side must be left or right');
  const {T}=runtime,{actor,asset}=built;
  actor.root.updateMatrixWorld(true);
  const bones=Object.values(actor.bones),boneSet=new Set(bones),indices=new Map(bones.map((bone,index)=>[bone,index]));
  const names=new Set();
  const joints=bones.map((bone,index)=>{
    if(!bone.name||names.has(bone.name))fail('Ambiguous native joint names');
    names.add(bone.name);
    return {index,name:bone.name,...bridge(T,bone,boneSet,indices),
      parent_name:bone.parent?.isBone?bone.parent.name:null,
      rest_local:{translation:bone.position.toArray(),rotation_xyzw:bone.quaternion.toArray(),scale:bone.scale.toArray()},
      rest_world_matrix:bone.matrixWorld.toArray(),rest_world_xyz_m:bone.getWorldPosition(new T.Vector3()).toArray()};
  });
  const farSide=nearSide==='left'?'right':'left';
  const canonical_to_native={pelvis:'pelvis',chest:'chest',head:'head'};
  for(const [side,label] of [[nearSide,'near'],[farSide,'far']])for(const [canonical,native] of [
    ['shoulder','UpperArm'],['elbow','Forearm'],['wrist','Hand'],['hip','Thigh'],['knee','Shin'],['ankle','Foot']])canonical_to_native[label+'_'+canonical]=side+native;
  if(Object.values(canonical_to_native).some(name=>!names.has(name)))fail('Native fitting omits a required canonical joint');
  const chain=value=>value?{upper:value.upper.name,lower:value.lower.name,tip:value.tip.name,
    first_m:value.first,second_m:value.second,socket_world_m:value.socket.toArray(),
    measured_first_m:value.upper.getWorldPosition(new T.Vector3()).distanceTo(value.lower.getWorldPosition(new T.Vector3())),
    measured_second_m:value.lower.getWorldPosition(new T.Vector3()).distanceTo(value.tip.getWorldPosition(new T.Vector3()))}:null;
  const physics=plain(runtime.fighters[actor.id].physics);
  const output={schema:'frwf2.native-fitted-rig.v1',profile_id:actor.id,coordinate_system:{units:'m',up:'+Y',forward:'+Z',handedness:'right',matrix_layout:'column-major'},
    fitted_runtime_actor_evaluated:true,native_bind_cpu_evaluated:true,native_skin_animation_validated:false,native_contact_validated:false,replacement_eligible:false,
    source_identity:{revision:runtime.identity.revision,tree:runtime.identity.tree,source_manifest_sha256:runtime.identity.source_manifest_sha256,
      dependency_manifest_sha256:runtime.identity.dependency_manifest_sha256,three:runtime.identity.three.version,three_revision:runtime.identity.three.revision,asset},
    build_arguments:{id:actor.id,skin:null,hair:null,creation:null,reference:null},native_joint_count:joints.length,joints,
    canonical_to_native,near_side:nearSide,far_side:farSide,unmapped_native_joints:[...names].filter(name=>!Object.values(canonical_to_native).includes(name)),
    transforms:{root:transform(actor.root),pivot:transform(actor.pivot),body:transform(actor.body)},
    fitted_body_bounds_m:bounds(T,actor.body),fitted_actor_bounds_m:bounds(T,actor.root),catalog_physics:physics,
    contacts:actor.contacts.map(contact=>({side:contact.side,anatomical_side:contact.side<0?'left':'right',arm:chain(contact.arm),leg:chain(contact.leg),
      ankle_world_m:contact.ankle.toArray(),foot_rest_world_rotation_xyzw:contact.footRest?.toArray()??null})),
    execution:{native_builder:'src/actors.js:buildActor',dom_available:false,dom_stub_used:false,textures_loaded:false,
      body_fitting:true,boot_fitting:true,anatomy_articulation:true,athlete_binding:true,pads:true,runtime_reparenting:true,headless_fibre_branch:'skipped by original typeof document guard'},
    limitations:['The original native builder executed; null textures and no DOM do not establish rendered appearance.',
      'All joints are fitted native rest data. They are not recovered performer movement or native animation acceptance.',
      'Contact-chain lengths are measured native geometry, not verified pair contact.',
      'GPU material and garment shaders, browser playback, input authority, device performance, and replacement qualification are outside this receipt.']};
  stringify(output);
  return output;
}

function attributeValues(attribute){
  if(!attribute)return null;
  const values=[];
  for(let index=0;index<attribute.count;index++)for(let component=0;component<attribute.itemSize;component++)values.push(attribute.getComponent(index,component));
  return {item_size:attribute.itemSize,count:attribute.count,values};
}

export function exportFittedMeshes(runtime,built,rig){
  const {T}=runtime,{actor}=built;
  actor.root.updateMatrixWorld(true);
  const bones=Object.values(actor.bones),boneSet=new Set(bones),indices=new Map(bones.map((bone,index)=>[bone,index])),meshes=[];
  actor.root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const geometry=mesh.geometry;
    const material=item=>({name:item.name||null,type:item.type,color:item.color?.toArray()??null,opacity:item.opacity,transparent:item.transparent,side:item.side,
      roughness:item.roughness??null,metalness:item.metalness??null,texture_loaded:!!item.map});
    const record={index:meshes.length,name:mesh.name||'mesh_'+meshes.length,is_skinned:!!mesh.isSkinnedMesh,...bridge(T,mesh,boneSet,indices),
      transform:transform(mesh),positions:attributeValues(geometry.attributes.position),normals:attributeValues(geometry.attributes.normal),
      colors:attributeValues(geometry.attributes.color),indices:geometry.index?Array.from(geometry.index.array):null,
      groups:geometry.groups.map(group=>({...group})),materials:(Array.isArray(mesh.material)?mesh.material:[mesh.material]).map(material),
      morph_targets_relative:geometry.morphTargetsRelative===true,morph_positions:(geometry.morphAttributes.position??[]).map(attributeValues),
      morph_target_influences:mesh.morphTargetInfluences?[...mesh.morphTargetInfluences]:[],rest_world_bounds_m:bounds(T,mesh)};
    if(mesh.isSkinnedMesh){
      record.skin={indices:attributeValues(geometry.attributes.skinIndex),weights:attributeValues(geometry.attributes.skinWeight),
        joint_indices:mesh.skeleton.bones.map(bone=>{
          if(!indices.has(bone))fail('Skinned mesh references a joint outside the fitted actor');
          return indices.get(bone);
        }),inverse_bind_matrices:mesh.skeleton.boneInverses.map(matrix=>matrix.toArray()),
        bind_mode:mesh.bindMode,bind_matrix:mesh.bindMatrix.toArray(),bind_matrix_inverse:mesh.bindMatrixInverse.toArray()};
    }
    meshes.push(record);
  });
  const output={schema:'frwf2.native-fitted-meshes.v1',profile_id:actor.id,coordinate_system:rig.coordinate_system,
    source_identity:rig.source_identity,rig_sha256:sha256(stringify(rig)),fitted_runtime_actor_evaluated:true,native_bind_cpu_evaluated:true,
    native_skin_animation_validated:false,native_contact_validated:false,replacement_eligible:false,meshes,
    limitations:['Original fitted mesh attributes, native inverse binds, current morph state, and matrices are exported for CPU skinning.',
      'Textures, GPU shader deformations, dynamic garment updates, strand fibres, lighting, and native visual acceptance are not included.',
      'Skinned vertices require morph state, bind matrix, current native joint world matrices, inverse bind matrices, bind inverse, and mesh world transform in that order.']};
  stringify(output);
  return output;
}

export async function writeFittedPackage(runtime,output,{ids=['chad','dale'],nearSides=['left','left'],includeMeshes=true}={}){
  if(!Array.isArray(ids)||!ids.length||ids.length>8||new Set(ids).size!==ids.length||
    ids.some(id=>typeof id!=='string'||!Object.hasOwn(runtime.fighters,id))||!Array.isArray(nearSides)||
    nearSides.length!==ids.length||nearSides.some(side=>!['left','right'].includes(side)))fail('Invalid native actor list or anatomical side');
  const directory=resolve(output),inside=relative(runtime.repo,directory);
  if(!inside.startsWith('..')&&!isAbsolute(inside))fail('Generated native evidence must be outside the source checkout');
  await mkdir(dirname(directory),{recursive:true});await mkdir(directory,{recursive:false,mode:0o700});
  const records=[],rigs=[];
  async function save(name,value){
    const content=stringify(value);await writeFile(resolve(directory,name),content,{flag:'wx',mode:0o600});
    const record={path:name,bytes:Buffer.byteLength(content),sha256:sha256(content)};records.push(record);return record;
  }
  await save('native-fitting-source-verification.json',runtime.identity);
  for(let index=0;index<ids.length;index++){
    const built=await buildFittedActor(runtime,ids[index]);
    try{
      const rig=exportFittedRig(runtime,built,{nearSide:nearSides[index]});
      const receipt=await save(ids[index]+'-fitted-rig.json',rig);
      const meshes=includeMeshes?await save(ids[index]+'-fitted-meshes.json',exportFittedMeshes(runtime,built,rig)):null;
      rigs.push({profile_id:ids[index],rig:receipt,meshes,native_joint_count:rig.native_joint_count,fitted_body_bounds_m:rig.fitted_body_bounds_m});
    }finally{built.actor.release();}
  }
  const summary={schema:'frwf2.native-fitted-bundle.v1',revision:runtime.identity.revision,three_version:runtime.identity.three.version,
    node:process.version,rigs,files:[...records],native_builder_executed:true,dom_stub_used:false,native_gpu_validation:'not-run',
    native_skin_animation_validated:false,native_contact_validated:false,replacement_eligible:false};
  await save('native-fitting-summary.json',summary);
  await writeFile(resolve(directory,'SHA256SUMS'),records.map(record=>`${record.sha256}  ${record.path}`).join('\n')+'\n',{flag:'wx',mode:0o600});
  return {directory,...summary};
}

async function cli(){
  const {values}=parseArgs({options:{repo:{type:'string'},'source-manifest':{type:'string'},'dependency-manifest':{type:'string'},'three-manifest':{type:'string'},out:{type:'string'},
    ids:{type:'string'},'near-sides':{type:'string'},'without-meshes':{type:'boolean',default:false}},strict:true});
  const dependencyManifest=values['dependency-manifest']??values['three-manifest'];
  if(values['dependency-manifest']&&values['three-manifest']&&resolve(values['dependency-manifest'])!==resolve(values['three-manifest']))fail('Conflicting Three dependency manifests');
  if(!values.repo||!values['source-manifest']||!dependencyManifest||!values.out||!values['near-sides'])fail('Required: --repo --source-manifest --three-manifest --out --near-sides left,left');
  const runtime=await loadFittedRuntime(values.repo,values['source-manifest'],dependencyManifest);
  const result=await writeFittedPackage(runtime,values.out,{ids:values.ids?.split(',')??['chad','dale'],nearSides:values['near-sides'].split(','),includeMeshes:!values['without-meshes']});
  console.log(JSON.stringify({directory:result.directory,revision:result.revision,three:result.three_version,
    rigs:result.rigs.map(rig=>({id:rig.profile_id,joints:rig.native_joint_count,height:rig.fitted_body_bounds_m.size[1]})),native_gpu_validation:'not-run'},null,2));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))cli().catch(error=>{console.error(error.stack);process.exitCode=1;});
