import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3,Triangle} from 'three';
import {buildActor} from '../src/actors.js';
import {armBandFit} from '../src/arm-band-fit.js';
import {poseCard} from '../src/ensemble.js';
import {royals} from '../src/royal-card.js';
import {roster} from '../src/league.js';
import art from '../src/data/visuals.json' with {type:'json'};
import {openExchange} from '../tools/dockyard/episode.js';
import {bindGeometry} from '../tools/dockyard/geometry.js';
import {skinPoint} from '../tools/dockyard/skin-volume.js';
import {fittedActor,preload} from '../tools/grip-continuity.mjs';

function inspect(actor,custom=false){
  const parts=[];
  actor.body.traverse(n=>{
    if(n.name==='Stitched knee pads, laced boots and wrist tape')parts.push(n);
  });
  assert.equal(parts.length,1);
  const [mesh]=parts,probe=bindGeometry(actor);
  const {index,attributes:{position,normal,skinWeight:w,skinIndex:j}}=mesh.geometry;
  assert.equal(position.count,custom?3464:3744);
  assert.equal(index.count%3,0);
  for(const a of [position,normal,w])assert.ok(a.array.every(Number.isFinite));
  const tri=new Triangle(),sections=new Map();
  for(let i=0;i<index.count;i+=3){
    const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)];
    assert.ok(ids.every(k=>k<position.count));
    tri.setFromAttributeAndIndices(position,...ids);
    assert.ok(tri.getArea()>1e-12);
  }
  for(let i=0;i<position.count;i++){
    const bone=mesh.skeleton.bones[j.getX(i)].name;
    if(!/(Forearm|UpperArm)$/.test(bone))continue;
    if(!sections.has(bone))sections.set(bone,[]);
    sections.get(bone).push(i);
    assert.ok(w.getX(i)>=0&&w.getY(i)>=0&&Math.abs(w.getX(i)+w.getY(i)-1)<1e-6);
    assert.equal(w.getZ(i)+w.getW(i),0);
  }
  for(const [bone,vertices] of sections){
    // The circular fallback uses a single influence across each row.
    assert.ok(new Set(vertices.map(i=>w.getY(i))).size>40,bone);
    assert.equal(vertices.length,bone.endsWith('Forearm')?400:520);
  }
  assert.deepEqual(probe.inventory.wristTapeSamples,custom?[0,0]:[400,400]);
  assert.deepEqual(probe.inventory.elbowPadSamples,custom?[520,520]:[0,520]);
  const point=i=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld);
  function floor(){
    probe.update();
    for(const [k,side] of ['left','right'].entries()){
      const list=[...sections].filter(([name])=>name.startsWith(side)).flatMap(([,ids])=>ids);
      assert.equal(probe.wristFloor(k),Math.min(...list.map(i=>point(i).y)));
    }
  }
  floor();
  return {sections,point,probe,floor};
}

test('arm panels follow the fitted skin on the original draw with every cuff in the floor audit',async()=>{
  const ids=process.env.FRWF_BAND_ROSTER==='1'?roster.map(f=>f.id):['chad','dale','wrecking_ball','chelsea'];
  await preload(ids);
  for(const id of ids){
    const actor=fittedActor(id);
    try{inspect(actor);}finally{actor.release();}
  }
});

test('workshop and touring builds keep two fitted elbows without adding stock wrist tape',async()=>{
  for(const creation of [...Object.values(royals),{...royals.king,name:'Custom',base:'chad',build:'flyer'}]){
    const buf=await readFile('public'+art.fighters[creation.base].model);
    const {scene}=await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'');
    const actor=buildActor(creation.base,scene,{creation});
    try{inspect(actor,true);}finally{actor.release();}
  }
});

test('the sleeve and wrist stay tucked through the real grip and fitted floor checks follow the bend',async()=>{
  const ids=['wrecking_ball','chad'];
  await preload(ids);
  const actors=ids.map(fittedActor),exchange=openExchange({ids,seat:1});
  try{
    const observers=actors.map(a=>inspect(a));
    let loaded=0;
    for(let t=0;t<=49;t++){
      const {match}=exchange.row;
      poseCard(actors,structuredClone(match),false,false);
      if(t===29||t===47){
        for(const {sections,point,probe,floor} of observers){
          floor();
          for(const key of ['rightForearm','rightUpperArm']){
            const ids=sections.get(key);
            // Sample both edge rings. Count one turn of the skin separately
            // from multiple turns at a self-overlapping fold.
            let inside=0;
            for(const offset of [0,ids.length-40])for(let i=0;i<40;i+=5){
              const q=skinPoint(probe.skin,point(ids[offset+i]));
              assert.ok(Math.abs(q.winding)>.9,key+' rim outside skin at '+t);
              if(q.state==='inside')inside++;
            }
            assert.ok(inside>0);
          }
        }
        if(match.players[1].mode==='grip'&&match.players[1].age>=10)loaded++;
      }
      exchange.advance();
    }
    assert.equal(loaded,1);
  }finally{actors.forEach(a=>a.release());}
});

test('missing skin data leaves the original band builder responsible for the section',()=>{
  const fit=armBandFit({geometry:{attributes:{}}},()=>assert.fail('incomplete mesh'));
  assert.equal(fit('right',1,2,3,[[1]],40),null);
});
