// tests/refinement-video-pipeline/native-fit.test.mjs — Verify original fitting exports and CPU skin interoperability.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const here=dirname(fileURLToPath(import.meta.url));
let adapterPath=process.env.FRWF2_NATIVE_FIT_ADAPTER??resolve(here,'../../tools/refinement-video/native-fit.mjs');
try{await stat(adapterPath);}catch{adapterPath=resolve(here,'native-fit.mjs');}
const adapter=await import(pathToFileURL(adapterPath));
const fixture=!!(process.env.FRWF2_NATIVE_FIT_REPO&&process.env.FRWF2_NATIVE_FIT_SOURCE_MANIFEST&&process.env.FRWF2_NATIVE_FIT_THREE_MANIFEST);
const actualOptions={skip:fixture?false:'Exact native source, original assets, and Three manifests were not provided; native fitting not run.'};
let runtimePromise;
const runtime=()=>runtimePromise??=adapter.loadFittedRuntime(process.env.FRWF2_NATIVE_FIT_REPO,process.env.FRWF2_NATIVE_FIT_SOURCE_MANIFEST,process.env.FRWF2_NATIVE_FIT_THREE_MANIFEST);
const maxGap=(a,b)=>Math.max(...a.map((value,index)=>Math.abs(value-b[index])));

test('unsupported dependency version is rejected before source loading',async()=>{
  const root=await mkdtemp(join(tmpdir(),'frwf2-native-version-'));
  try{
    const source={schema:'frwf2.exact-source-native-rig-fixture.v1',complete:true,revision:'1'.repeat(40),tree:'2'.repeat(40),roots:['src/actors.js','src/league.js']};
    const dependency={schema:'frwf2.external-dependency-source.v1',repository:'mrdoob/three.js',version:'0.187.0',revision:'3'.repeat(40)};
    await writeFile(join(root,'source.json'),JSON.stringify(source));await writeFile(join(root,'three.json'),JSON.stringify(dependency));
    await assert.rejects(adapter.loadFittedRuntime(join(root,'absent'),join(root,'source.json'),join(root,'three.json')),/Three 0\.188\.0/);
  }finally{await rm(root,{recursive:true,force:true});}
});

test('source byte mismatch is rejected before native module import',async()=>{
  const root=await mkdtemp(join(tmpdir(),'frwf2-native-bytes-'));
  try{
    await mkdir(join(root,'repo/src'),{recursive:true});await writeFile(join(root,'repo/src/actors.js'),'throw new Error("must not execute");\n');
    const source={schema:'frwf2.exact-source-native-rig-fixture.v1',complete:true,revision:'1'.repeat(40),tree:'2'.repeat(40),roots:['src/actors.js','src/league.js'],modules:[{path:'src/actors.js',gitBlob:'4'.repeat(40)}]};
    const dependency={schema:'frwf2.external-dependency-source.v1',repository:'mrdoob/three.js',version:'0.188.0',revision:'3'.repeat(40)};
    await writeFile(join(root,'source.json'),JSON.stringify(source));await writeFile(join(root,'three.json'),JSON.stringify(dependency));
    await assert.rejects(adapter.loadFittedRuntime(join(root,'repo'),join(root,'source.json'),join(root,'three.json')),/Pinned file byte mismatch/);
  }finally{await rm(root,{recursive:true,force:true});}
});

test('exact original native builder fits both roster envelopes without DOM stubs',actualOptions,async()=>{
  const r=await runtime();
  assert.equal(r.T.REVISION,'188');assert.equal(typeof document,'undefined');
  assert.ok(r.identity.source_import_files>600);
  for(const path of ['package.json','LICENSE','build/three.module.js','build/three.core.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils/SkeletonUtils.js','examples/jsm/utils/BufferGeometryUtils.js'])assert.ok(r.identity.three.files.some(file=>file.path===path),'Missing fitting dependency '+path);
  for(const id of ['chad','dale']){
    const built=await adapter.buildFittedActor(r,id);
    try{
      const rig=adapter.exportFittedRig(r,built,{nearSide:'left'});
      assert.equal(rig.native_joint_count,46);
      assert.equal(rig.unmapped_native_joints.length,31);
      assert.equal(rig.canonical_to_native.near_wrist,'leftHand');
      assert.ok(Math.abs(rig.fitted_body_bounds_m.size[1]-rig.catalog_physics.standingHeightM)<1e-10);
      assert.ok(Math.abs(rig.fitted_body_bounds_m.min[1])<1e-10);
      assert.equal(rig.execution.dom_stub_used,false);
      assert.equal(rig.execution.textures_loaded,false);
      assert.equal(rig.native_skin_animation_validated,false);
      assert.equal(rig.native_contact_validated,false);
      assert.equal(rig.replacement_eligible,false);
      for(const contact of rig.contacts)for(const chain of [contact.arm,contact.leg]){
        assert.ok(Math.abs(chain.first_m-chain.measured_first_m)<1e-12);
        assert.ok(Math.abs(chain.second_m-chain.measured_second_m)<1e-12);
      }
    }finally{built.actor.release();}
  }
});

test('all exported local joint transforms reconstruct the native fitted hierarchy',actualOptions,async()=>{
  const r=await runtime();
  for(const id of ['chad','dale']){
    const built=await adapter.buildFittedActor(r,id);
    try{
      const rig=adapter.exportFittedRig(r,built,{nearSide:'right'}),worlds=new Map();
      assert.equal(rig.canonical_to_native.near_ankle,'rightFoot');
      function world(index){
        if(worlds.has(index))return worlds.get(index);
        const joint=rig.joints[index],local=new r.T.Matrix4().compose(new r.T.Vector3().fromArray(joint.rest_local.translation),
          new r.T.Quaternion().fromArray(joint.rest_local.rotation_xyzw),new r.T.Vector3().fromArray(joint.rest_local.scale));
        const parent=joint.parent_joint_index===null?new r.T.Matrix4():world(joint.parent_joint_index).clone();
        const result=parent.multiply(new r.T.Matrix4().fromArray(joint.parent_bridge_matrix)).multiply(local);
        worlds.set(index,result);return result;
      }
      for(const joint of rig.joints){
        assert.ok(maxGap(world(joint.index).toArray(),joint.rest_world_matrix)<1e-12,joint.name);
        const scales=joint.rest_local.scale;assert.ok(Math.max(...scales)-Math.min(...scales)<1e-12);
      }
    }finally{built.actor.release();}
  }
});

function point(matrix,vector){
  const [x,y,z,w=1]=vector;
  return [0,1,2,3].map(row=>matrix[row]*x+matrix[4+row]*y+matrix[8+row]*z+matrix[12+row]*w);
}

test('exported fitted geometry reproduces native CPU skinning under an authored probe pose',actualOptions,async()=>{
  const r=await runtime(),built=await adapter.buildFittedActor(r,'chad');
  try{
    const actualMeshes=[];built.actor.root.traverse(node=>{if(node.isMesh)actualMeshes.push(node);});
    const flex=actualMeshes.find(mesh=>mesh.morphTargetInfluences?.length);flex.morphTargetInfluences[0]=.25;
    const rig=adapter.exportFittedRig(r,built,{nearSide:'left'}),snapshot=adapter.exportFittedMeshes(r,built,rig);
    built.actor.bones.leftUpperArm.quaternion.multiply(new r.T.Quaternion().setFromAxisAngle(new r.T.Vector3(0,0,1),.24));
    built.actor.bones.head.quaternion.multiply(new r.T.Quaternion().setFromAxisAngle(new r.T.Vector3(0,1,0),.12));
    built.actor.bones.pelvis.position.z+=.11;
    built.actor.root.updateMatrixWorld(true);
    const jointWorlds=rig.joints.map(joint=>built.actor.bones[joint.name].matrixWorld.toArray());
    for(const record of snapshot.meshes){
      const mesh=actualMeshes[record.index],positions=record.positions.values;
      assert.equal(record.positions.count,mesh.geometry.attributes.position.count);
      const parent=record.parent_joint_index===null?null:jointWorlds[record.parent_joint_index];
      const world=parent?new r.T.Matrix4().fromArray(parent).multiply(new r.T.Matrix4().fromArray(record.parent_bridge_matrix))
        .multiply(new r.T.Matrix4().fromArray(record.transform.matrix)).toArray():record.transform.world_matrix;
      const samples=[0,Math.floor(record.positions.count*.23),Math.floor(record.positions.count*.57),record.positions.count-1];
      for(const index of samples){
        let xyz=[...positions.slice(index*3,index*3+3),1];
        for(let target=0;target<record.morph_positions.length;target++)for(let axis=0;axis<3;axis++){
          const delta=record.morph_positions[target].values[index*3+axis]-(record.morph_targets_relative?0:positions[index*3+axis]);
          xyz[axis]+=delta*(record.morph_target_influences[target]??0);
        }
        if(record.is_skinned){
          const skin=record.skin,base=point(skin.bind_matrix,xyz),sum=[0,0,0,0];
          for(let slot=0;slot<4;slot++){
            const weight=skin.weights.values[index*4+slot],joint=skin.indices.values[index*4+slot];
            const value=point(jointWorlds[skin.joint_indices[joint]],point(skin.inverse_bind_matrices[joint],base));
            for(let axis=0;axis<4;axis++)sum[axis]+=value[axis]*weight;
          }
          const inverse=skin.bind_mode==='attached'?new r.T.Matrix4().fromArray(world).invert().toArray():skin.bind_matrix_inverse;
          xyz=point(inverse,sum);
        }
        const expected=point(world,xyz).slice(0,3),actual=mesh.getVertexPosition(index,new r.T.Vector3()).applyMatrix4(mesh.matrixWorld).toArray();
        assert.ok(maxGap(expected,actual)<1e-6,record.name+' vertex '+index);
      }
    }
  }finally{built.actor.release();}
});

test('fitted rest receipts are deterministic across fresh builds',actualOptions,async()=>{
  const r=await runtime();let previous;
  for(let attempt=0;attempt<2;attempt++){
    const built=await adapter.buildFittedActor(r,'dale');
    try{
      const rig=adapter.exportFittedRig(r,built,{nearSide:'left'});
      if(previous)assert.deepEqual(rig,previous);
      previous=rig;
    }finally{built.actor.release();}
  }
});

test('invalid sides and existing outputs cannot overwrite prior artifacts',actualOptions,async()=>{
  const r=await runtime(),root=await mkdtemp(join(tmpdir(),'frwf2-native-output-'));
  try{
    await writeFile(join(root,'keep.txt'),'preserved');
    await assert.rejects(adapter.writeFittedPackage(r,root),/EEXIST/);
    assert.equal(await readFile(join(root,'keep.txt'),'utf8'),'preserved');
    const invalid=join(root,'invalid');
    await assert.rejects(adapter.writeFittedPackage(r,invalid,{nearSides:['camera-left','left']}),/anatomical side/);
    await assert.rejects(stat(invalid),/ENOENT/);
    await assert.rejects(adapter.writeFittedPackage(r,join(r.repo,'generated-output')),/outside the source checkout/);
  }finally{await rm(root,{recursive:true,force:true});}
});
