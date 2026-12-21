import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3} from 'three';
import {buildActor} from '../src/actors.js';
import {poseCard} from '../src/ensemble.js';
import {createMatch,step} from '../src/simulation.js';
import {venues,moves} from '../src/league.js';
import art from '../src/data/visuals.json' with {type:'json'};

const ids=['chad','dale'];
const axes=[[-1,-1],[-1,1],[1,-1],[1,1]];
const movesAndInputs=[['aerial_elbow','punch'],['aerial_kick','kick'],['frog_splash','grapple'],['aerial','jump']];
const sources=Promise.all(ids.map(async id=>{
 const bytes=await readFile(new URL('../public'+art.fighters[id].model,import.meta.url));
 const loader=new GLTFLoader().register(()=>({name:'geometry-only',loadTexture:()=>Promise.resolve(null)}));
 return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
}));
const joints=['pelvis','chest','head','leftHand','rightHand','leftFoot','rightFoot'];
function shape(actor){
 const points=joints.map(k=>actor.bones[k].getWorldPosition(new Vector3()));
 return points.flatMap((p,i)=>points.slice(i+1).map(q=>p.distanceTo(q)));
}
const departure=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
function perch(seat,venue,[sx,sz],rules){
 const m=createMatch({mode:'singles',ids,venue,seed:17,rules,spacing:'footwork-v3'});
 const a=m.players[seat],b=m.players[1-seat],v=venues[venue];
 Object.assign(a,{x:sx*(v.x-.55),z:sz*(v.z-.55)});
 Object.assign(b,{x:sx*2.2,z:sz*1.4});
 const play=(attack={},defend={})=>step(m,{[seat]:attack,[1-seat]:defend});
 play({act:'action',x:-sx,z:-sz});
 for(let i=0;i<30;i++)play();
 assert.equal(a.mode,'perched');
 return {m,a,b,play};
}
const landing=(m,seat)=>m.events.filter(e=>e.slot===seat&&e.contact?.kind==='aerial');
for(const [id,act] of movesAndInputs)
for(const seat of [0,1])for(const venue of ['dome','turkey_dome'])
for(const axis of axes)
test(`${id} ${venue} ${axis} seat ${seat+1}: receiver falls on hit, stays live on a movement evade`,async()=>{
 const hit=perch(seat,venue,axis),miss=perch(seat,venue,axis);
 const noAttack=perch(seat,venue,axis);
 const makeRigs=(await sources).map((src,i)=>()=>buildActor(ids[i],src));
 // Each journey owns its render history. No frame from hit may bleed into miss.
 const hitRigs=makeRigs.map(make=>make()),missRigs=makeRigs.map(make=>make()),controlRigs=makeRigs.map(make=>make());
 hit.play({act});miss.play({act});noAttack.play();
 assert.equal(hit.a.action,id);assert.equal(miss.a.action,id);
 const intended={x:miss.a.airFrom.toX,z:miss.a.airFrom.toZ}, hp=hit.b.hp;
 const impact=Math.ceil(moves[id].anticipationDuration*60);
 let maxSell=0,missSell=0,moved=0,hitRootY=null,evadeRootY=null;
 const stepOut={x:-axis[0],run:true};
 try{
  for(let age=1;age<=impact+18;age++){
   hit.play();miss.play({},stepOut);noAttack.play({},stepOut);
   const [h]=landing(hit.m,seat),[e]=landing(miss.m,seat);
   if(e&&miss.m.tick===e.t){
    moved=Math.hypot(miss.b.x-intended.x,miss.b.z-intended.z);
    assert.ok(Math.hypot(e.contact.x-miss.a.x,e.contact.z-miss.a.z)<1e-8);
   }
   if(age%3!==0||!h||!e)continue;
   poseCard(hitRigs,hit.m);poseCard(missRigs,miss.m);poseCard(controlRigs,noAttack.m);
   const receiver=1-seat;
   assert.ok([...shape(hitRigs[receiver]),...shape(missRigs[receiver])].every(Number.isFinite));
   // The evader's shadow run uses the same commands but no dive. Compare
   // joint distances, not world position, to disallow mere translation.
   missSell=Math.max(missSell,departure(shape(missRigs[receiver]),shape(controlRigs[receiver])));
   maxSell=Math.max(maxSell,departure(shape(hitRigs[receiver]),shape(missRigs[receiver])));
   const y=r=>r[receiver].bones.chest.getWorldPosition(new Vector3()).y;
   if(hit.m.tick>=h.t+9){hitRootY=y(hitRigs);evadeRootY=y(missRigs);}
  }
 }finally{
  for(const rig of [...hitRigs,...missRigs,...controlRigs])rig.dispose?.();
 }
 const hitEvents=landing(hit.m,seat),missEvents=landing(miss.m,seat);
 assert.deepEqual(hitEvents.map(e=>[e.type,e.move,e.target,e.contact.outcome]),[['dive-hit',id,1-seat,'hit']]);
 assert.deepEqual(missEvents.map(e=>[e.type,e.move,e.target,e.contact.outcome]),[['dive-miss',id,1-seat,'evaded']]);
 assert.equal(hitEvents[0].t,missEvents[0].t);
 assert.ok(hit.b.hp<hp);assert.equal(hit.b.mode,'down');
 assert.equal(miss.b.hp,hp);assert.equal(miss.b.mode,'ready');
 assert.ok(moved>.95,`defender covered ${moved} m`);
 assert.ok(maxSell>.10,`hit rig shape departure: ${maxSell} m`);
 assert.ok(missSell<.20,`miss rig shape departure from the untouched runner: ${missSell} m`);
 assert.ok(hitRootY!=null&&evadeRootY-hitRootY>.45,'hit visibly lowers the receiver chest');
});

test('rules 38 keeps the historical landing payload untouched',()=>{
 const hit=perch(0,'dome',[1,1],38),miss=perch(0,'dome',[1,1],38);
 assert.equal(hit.m.version,38);
 hit.play({act:'kick'});miss.play({act:'kick'});
 for(let age=0;age<45;age++){hit.play();miss.play({},{x:-1,run:true});}
 const hitEvent=hit.m.events.find(e=>e.slot===0&&e.type==='dive-hit');
 const missEvent=miss.m.events.find(e=>e.slot===0&&e.type==='dive-miss');
 assert.equal(hitEvent?.type,'dive-hit');
 assert.equal(missEvent?.type,'dive-miss');
 assert.equal(hitEvent.move,undefined);
 assert.equal(missEvent.move,null);
 assert.equal(hitEvent.contact,undefined);assert.equal(missEvent.contact,undefined);
});
