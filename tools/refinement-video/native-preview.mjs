// tools/refinement-video/native-preview.mjs — Export actual Three CPU skin vertices for a reproducible silent review.
import {readFile,writeFile,open,realpath} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,relative,isAbsolute,dirname} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {reconstructScene,applyFrame,requireLive} from './native-review.mjs';

const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const gitBlob=bytes=>createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
const json=async path=>JSON.parse(await readFile(path,'utf8'));
const fail=message=>{throw Error(message);};
async function checkedThree(root,manifestPath){
  const manifest=await json(manifestPath),base=await realpath(root);
  if(manifest.version!=='0.188.0'||manifest.repository!=='mrdoob/three.js'||!Array.isArray(manifest.modules))fail('Pinned Three188 manifest required');
  for(const path of ['build/three.module.js','build/three.core.js']){
    const entry=manifest.modules.find(x=>x.path===path),file=await realpath(resolve(base,path)),rel=relative(base,file);
    if(!entry||rel.startsWith('..')||isAbsolute(rel)||gitBlob(await readFile(file))!==entry.gitBlob)fail('Three source identity mismatch');
  }
  const T=await import(pathToFileURL(resolve(base,'build/three.module.js')).href);if(T.REVISION!=='188')fail('Three revision mismatch');return T;
}
export async function exportPreviewGeometry({candidatePath,fittedDirectory,threeRoot,threeManifest,outPath,step=2}){
  if(!Number.isInteger(step)||step<1||step>60||60%step)fail('Preview step must divide60');
  const bytes=await readFile(candidatePath),candidate=JSON.parse(bytes),capsules={};requireLive(candidate.expires_at);
  const fitting=await json(resolve(fittedDirectory,'native-fitting-summary.json'));
  if(fitting.schema!=='frwf2.native-fitted-bundle.v1'||!Array.isArray(fitting.files)||new Set(fitting.files.map(x=>x.path)).size!==fitting.files.length)fail('Complete fitted artifact inventory required');
  async function fittedBytes(name){
    const entry=fitting.files.find(x=>x.path===name),value=await readFile(resolve(fittedDirectory,name));
    if(!entry||entry.bytes!==value.length||entry.sha256!==sha256(value))fail('Fitted artifact checksum mismatch: '+name);
    return value;
  }
  for(const profile of new Set(Object.values(candidate.rigs).map(x=>x.profile_id))){
    if(!/^[a-z][a-z0-9_]*$/.test(profile))fail('Invalid fitted profile');
    const rigBytes=await fittedBytes(`${profile}-fitted-rig.json`);
    if(sha256(rigBytes)!==candidate.fitted_rig_receipt_sha256[profile])fail('Fitted rig bytes changed');
    const rig=JSON.parse(rigBytes);
    for(const entry of Object.values(candidate.rigs).filter(x=>x.profile_id===profile))if(JSON.stringify(entry.fitted_rig_receipt)!==JSON.stringify(rig))fail('Embedded fitted rig differs from the verified rig file');
    if(rig.source_identity.dependency_manifest_sha256!==sha256(await readFile(threeManifest)))fail('Preview dependency manifest differs from the fitted native source');
    capsules[profile]=JSON.parse(await fittedBytes(`${profile}-fitted-meshes.json`));
    if(capsules[profile].rig_sha256!==sha256(rigBytes))fail('Mesh rig identity mismatch');
  }
  const T=await checkedThree(threeRoot,threeManifest),scene=reconstructScene(T,candidate,capsules);
  const meshes=Object.values(scene.actors).flatMap(model=>model.meshes),offsets=[];let count=0;const indices=[],colors=[];
  for(const mesh of meshes){
    offsets.push(count);const geometry=mesh.geometry,positions=geometry.attributes.position,attribute=geometry.attributes.color;
    const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
    if(materials.length!==1||materials[0].transparent||materials[0].opacity!==1)fail('CPU review currently requires one opaque material per mesh');
    const material=materials[0].color;
    for(let i=0;i<positions.count;i++)colors.push((attribute?.getX(i)??1)*material.r,(attribute?.getY(i)??1)*material.g,(attribute?.getZ(i)??1)*material.b);
    if(geometry.index)for(let i=0;i<geometry.index.count;i++)indices.push(count+geometry.index.getX(i));else for(let i=0;i<positions.count;i++)indices.push(count+i);
    count+=positions.count;
  }
  if(count>2000000||indices.length%3||indices.length/3>4000000)fail('Unsupported geometry inventory');
  const frames=Array.from({length:Math.ceil(candidate.frame_count/step)},(_,i)=>i*step),positions=new Float32Array(count*3),point=new T.Vector3();
  const file=await open(outPath,'wx',0o600),bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
  const header=Buffer.alloc(44);header.write('FRWFPV1\0',0,'binary');header.writeUInt32LE(count,8);header.writeUInt32LE(indices.length/3,12);header.writeUInt32LE(frames.length,16);
  const minY=[],maximumQuantization=[];
  try{
    await file.write(header);await file.write(Buffer.from(new Uint32Array(indices).buffer));await file.write(Buffer.from(new Float32Array(colors).buffer));
    for(const frameIndex of frames){
      requireLive(candidate.expires_at);applyFrame(scene,frameIndex);let y=Infinity,quantization=0;
      for(const [m,mesh] of meshes.entries())for(let i=0;i<mesh.geometry.attributes.position.count;i++){
        mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);const at=(offsets[m]+i)*3,values=[point.x,point.y,point.z];
        for(let j=0;j<3;j++){if(!Number.isFinite(values[j]))fail('Nonfinite CPU skin vertex');positions[at+j]=values[j];bounds[j]=Math.min(bounds[j],values[j]);bounds[j+3]=Math.max(bounds[j+3],values[j]);quantization=Math.max(quantization,Math.abs(positions[at+j]-values[j]));}y=Math.min(y,point.y);
      }
      const index=Buffer.alloc(4);index.writeUInt32LE(frameIndex);await file.write(index);await file.write(Buffer.from(positions.buffer));minY.push(y);maximumQuantization.push(quantization);
      if(frameIndex%(step*30)===0)process.stderr.write(`CPU skin preview ${frameIndex}/${candidate.frame_count}\n`);
    }
    bounds.forEach((v,i)=>header.writeFloatLE(v,20+i*4));await file.write(header,0,header.length,0);
  }finally{await file.close();}
  const binaryHash=createHash('sha256');for await(const chunk of createReadStream(outPath))binaryHash.update(chunk);
  const result={schema:'frwf2.native-cpu-preview-geometry.v1',binary_sha256:binaryHash.digest('hex'),candidate_sha256:sha256(bytes),candidate_id:candidate.id,
    processing:{node:process.version,preview_module_sha256:sha256(await readFile(fileURLToPath(import.meta.url))),
      reconstruction_module_sha256:sha256(await readFile(resolve(dirname(fileURLToPath(import.meta.url)),'native-review.mjs'))),
      three_manifest_sha256:sha256(await readFile(threeManifest)),fitted_summary_sha256:sha256(await readFile(resolve(fittedDirectory,'native-fitting-summary.json')))},
    source_fps:60,preview_fps:60/step,frames,vertices_per_frame:count,triangles:indices.length/3,meshes:meshes.length,
    bounds_m:bounds,minimum_skin_y_m_by_frame:minY,maximum_position_float32_error_m:Math.max(...maximumQuantization),expires_at:candidate.expires_at,
    native_cpu_skin_evaluated:true,native_gpu_render_evaluated:false,native_contact_validated:false,replacement_eligible:false,
    limitations:['Every vertex of every fitted mesh is skinned by the exact Three188 CPU implementation at the declared preview sample rate.',
      'Float32 world positions, simple software lighting and a static review camera do not reproduce native GPU shaders, textures or fibres.',
      'The review floor is authored; mesh clearance does not prove foot support, grasp, pair contact or source fidelity.']};
  requireLive(candidate.expires_at);
  await writeFile(outPath+'.json',JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {values}=parseArgs({options:{candidate:{type:'string'},fitted:{type:'string'},three:{type:'string'},'three-manifest':{type:'string'},out:{type:'string'},step:{type:'string',default:'2'}},strict:true});
  for(const key of ['candidate','fitted','three','three-manifest','out'])if(!values[key])fail('Missing --'+key);
  const r=await exportPreviewGeometry({candidatePath:values.candidate,fittedDirectory:values.fitted,threeRoot:values.three,threeManifest:values['three-manifest'],outPath:values.out,step:Number(values.step)});
  console.log(JSON.stringify({frames:r.frames.length,vertices:r.vertices_per_frame,triangles:r.triangles,expires_at:r.expires_at}));
}
