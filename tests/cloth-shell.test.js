// tests/cloth-shell.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleFrame} from '../src/broadcast.js';
import {physicsTake} from '../tools/physics-sequence.mjs';
import {shellContacts} from '../src/cloth-shell.js';
import {measureCloth} from '../tools/cloth-intersections.mjs';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {poseCard} from '../src/ensemble.js';
import {batches} from '../tools/cloth-scenes.mjs';
import {gripSequence} from '../tools/grip-sequence.mjs';
import {meshPolicy} from '../src/support-map.js';

function fixture(lining=false){
  // Deep transverse crossing. No corner lies on the opposing face.
  const world=Float32Array.of(-.042,0,-.04,.041,0,-.04,0,0,.04,
    0,-.024,-.067,0,.022,-.067,0,.012,.071);
  const rest=world.slice();for(let i=9;i<18;i+=3)rest[i]+=.8;
  const inside=new Uint8Array(6);
  if(lining)inside[3]=1;
  const graph={rep:Uint16Array.of(0,1,2,3,4,5)};
  const resolve=shellContacts({world,rest,inside,graph},{index:{array:[0,1,2,3,4,5]}});
  return {world,resolve};
}

test('two penetrating edges separate even when all vertices miss the original search radius',()=>{
  const {world,resolve}=fixture(),start=world.slice();
  assert.ok(resolve(10)>0);
  assert.equal(resolve(2),0);
  assert.notDeepEqual(world,start);
  for(let i=0;i<3;i++){
    const sum=p=>p[i]+p[i+3]+p[i+6]+p[i+9]+p[i+12]+p[i+15];
    assert.ok(Math.abs(sum(world)-sum(start))<1e-6);
  }
  const result=world.slice();
  world.set(start);resolve(10);
  assert.deepEqual(world,result);
  const lining=fixture(true);
  assert.equal(lining.resolve(),0);
  assert.deepEqual(lining.world,start);
});
for(const [slug,name,ids] of batches){
  const ticks={rear:[48,90],power:[32,33,34,62,64,94],slam:[13,24],large:[21,43,46]}[slug];
  test('independent fitted triangle check · '+name+' · '+ids.join(' and '),async()=>{
    await preload(ids);
    const actors=ids.map(fittedActor);
    try{
      gripSequence(name,{ids,until:ticks.at(-1)-1,observe(i,m){
        if(!ticks.some(t=>m.tick<=t&&m.tick>t-11))return;
        const state={...m,options:{...m.options,traversal:meshPolicy}};
        poseCard(actors,state);
        if(!ticks.includes(m.tick))return;
        assert.deepEqual(measureCloth(actors),{pair:0,waist:0,self:0},slug+' tick '+m.tick);
        for(const actor of actors)assert.ok(actor.ringwear.contact.world.every(Number.isFinite));
      }});
    }finally{actors.forEach(a=>a.release());}
  });
}

test('a failed correction rolls back before a bounded second fit',()=>{
  const {resolve,world}=fixture(),original=world.slice();
  const steps=[];
  const contacts=resolve(1,passes=>{
    assert.deepEqual(world,original);
    steps.push(passes);
    for(let j=10;j<world.length;j+=3)world[j]+=.0245;
  });
  assert.ok(contacts>0);
  assert.deepEqual(steps,[5]);
  assert.equal(resolve(1),0);
});

test('interpolated lift and its next authority sample both clear the tights',async()=>{
  const ids=['chelsea','chad'];
  await preload(ids);
  const actors=ids.map(fittedActor);
  try{
    let previous,checked=0;
    gripSequence('Powerbomb',{ids,until:36,observe(i,m){
      const frame={...m,options:{...m.options,traversal:meshPolicy}};
      if(previous){
        poseCard(actors,sampleFrame(previous,frame,m.tick-.5));
        if(m.tick===36){
          assert.deepEqual(measureCloth(actors),{self:0,waist:0,pair:0});
          checked++;
        }
      }
      poseCard(actors,frame);
      if(m.tick===36){
        assert.deepEqual(measureCloth(actors),{self:0,waist:0,pair:0});
        checked++;
      }
      previous=structuredClone(frame);
    }});
    assert.equal(checked,2);
  }finally{actors.forEach(a=>a.release());}
});

const sweep=process.env.FRWF_CLOTH_SWEEP==='1';
for(const slot of [0,1])for(const light of sweep?[false,true]:[Boolean(slot)]){
  test('two-body table break and get-up · '+slot+' · '+(light?'performance':'standard'),async()=>{
    const {s,ticks}=physicsTake('collapse',slot);
    const start=s.m.events.find(e=>e.type==='break').t,ids=s.m.options.ids;
    await preload(ids);
    const actors=ids.map(fittedActor);
    for(const a of actors){a.lightRig=light;a.qualification={};}
    let count=0,paired=0;
    try{
      for(let i=start-11;i<s.frames.length;i++){
        const current=s.frames[i],next=s.frames[i+1];
        for(const pose of next?[current,sampleFrame(current,next,current.tick+.5)]:[current]){
          if(!sweep&&!ticks.includes(pose.tick))continue;
          poseCard(actors,pose);
          if(actors.every(a=>a.qualification.rigid?.bodies===16))paired++;
          assert.deepEqual(measureCloth(actors),{self:0,waist:0,pair:0},'tick '+pose.tick);
          for(const a of actors){
            const {world,start}=a.ringwear.contact;
            for(let k=0;k<world.length;k+=3){
              const d2=(world[k]-start[k])**2+(world[k+1]-start[k+1])**2+(world[k+2]-start[k+2])**2;
              assert.ok(d2<.18**2,'unbounded cloth displacement at '+pose.tick);
            }
          }
          count++;
        }
      }
      assert.equal(count,sweep?189:ticks.length);
      assert.ok(paired>0);
    }finally{actors.forEach(a=>a.release());}
  });
}
