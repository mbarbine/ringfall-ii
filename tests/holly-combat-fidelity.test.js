// tests/holly-combat-fidelity.test.js
// Keep the red-cap fighter's visible geometry tied to her ordinary inputs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Color,Vector3,Quaternion} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {buildActor} from '../src/actors.js';
import {poseCard} from '../src/ensemble.js';
import {createMatch,step} from '../src/simulation.js';
import {design} from '../src/creations.js';
import {contactZone} from '../src/impact.js';
import {moveAt} from '../src/league.js';
import {exchangePaint,movingStrikePaint} from '../src/combat-clock.js';
import {tracedPlayer} from './helpers/combat-trace-fixture.js';
import art from '../src/data/visuals.json' with {type:'json'};

const sources=new Map();
async function rig(id,creation=null){
 const path=art.fighters[id].model;
 if(!sources.has(path)){
  const bytes=await readFile(new URL('../public'+path,import.meta.url));
  sources.set(path,(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene);
 }
 return buildActor(id,sources.get(path),{creation});
}
const position=bone=>bone.getWorldPosition(new Vector3());
const capRed=new Color(0x861d20);
const capOf=actor=>actor.bones.head.children.filter(o=>{
 const colors=o.geometry?.attributes.color;
 return o.isMesh&&!o.isSkinnedMesh&&o.material.vertexColors&&colors&&
  Math.abs(colors.getX(0)-capRed.r)<1e-6&&Math.abs(colors.getY(0)-capRed.g)<1e-6&&Math.abs(colors.getZ(0)-capRed.b)<1e-6;
});
function measureHands(actor){
 const mesh=actor.surfaces[0].mesh,{skinIndex,skinWeight}=mesh.geometry.attributes,indices=[];
 for(const bone of mesh.skeleton.bones)assert.equal(bone,actor.bones[bone.name]);
 for(const side of ['left','right']){
  const joint=mesh.skeleton.bones.indexOf(actor.bones[side+'Hand']),hand=[];
  for(let i=0;i<skinIndex.count&&hand.length<12;i++)
   if([0,1,2,3].some(k=>skinIndex.getComponent(i,k)===joint&&skinWeight.getComponent(i,k)>.5))hand.push(i);
  assert.equal(hand.length,12);indices.push(...hand);
 }
 return ()=>{
  actor.root.updateMatrixWorld(true);mesh.skeleton.update();
  const pelvis=position(actor.bones.pelvis),rotation=actor.bones.pelvis.getWorldQuaternion(new Quaternion()).invert();
  return indices.map(i=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld).sub(pelvis).applyQuaternion(rotation));
 };
}
function matchFor(seat,outcome,creation=null){
 const ids=seat?['dale','holly_claw']:['holly_claw','dale'],designs=seat?[null,creation]:[creation,null];
 const m=createMatch({ids,designs,rules:39,seed:17}),range=outcome==='short'?3.5:1.1;
 Object.assign(m.players[0],{x:-range/2,z:0,angle:Math.PI/2});
 Object.assign(m.players[1],{x:range/2,z:0,angle:-Math.PI/2});
 return m;
}
const routes={jab:{},chop:{guard:true,x:1},low_punch:{guard:true,z:1},left_hook:{x:-1},uppercut:{z:-1},high_punch:{guard:true,z:-1}};
const custom=design({name:'Holly custom test',base:'holly_claw',motion:'holly_claw',build:'powerhouse',color:'#861d20',trim:'#fce6ba'});

test('Holly Claw attempts each punch in both seats with honest hit, block and miss geometry',async t=>{
 const rows=[];
 for(const creation of [null,custom]){
  const [actor,partner]=await Promise.all([rig('holly_claw',creation),rig('dale')]);
  try{
   const caps=capOf(actor);
   assert.equal(caps.length,creation?0:1,'only the original Holly wears the red cap');
   const cap=caps[0],capLocal=cap?.matrix.clone(),measure=measureHands(actor);
   assert.equal(actor.ringwear.cloth.skeleton,actor.surfaces[0].mesh.skeleton,'cloth follows the actual fitted skeleton');
   for(const [move,input] of Object.entries(creation?{jab:routes.jab}:routes))for(const seat of [0,1])for(const outcome of ['hit','block','short']){
    const m=matchFor(seat,outcome,creation),actors=seat?[partner,actor]:[actor,partner],label=`${creation?'custom':'original'} ${move}, seat ${seat}, ${outcome}`;
    const journey=tracedPlayer(m,seat);
    poseCard(actors,m);const initial=measure(),initialHP=m.players[1-seat].hp,capStart=cap?position(cap):null;
    let peak=0,capTravel=0,samples=0,gap=null;
    for(let n=0;n<40;n++){
     journey.advance(n===0?{act:'punch',...input}:{},outcome==='block'?{guard:true}:{});
     const event=m.events.findLast(e=>e.t===m.tick&&e.attacker===seat&&e.outcome),now=m.tick*1000/60;
     const cue=movingStrikePaint(m,null,null,now,true,0,1/60,seat)??exchangePaint(m,null,null,moveAt,now,true,0,1/60,seat);
     if(m.tick%6!==0&&!cue&&!event)continue;
     poseCard(actors,m);const points=measure();journey.submit(actors);
     assert.ok(points.every(p=>p.toArray().every(Number.isFinite)),label);
     if(m.players[seat].mode==='attack'){
      peak=Math.max(peak,...points.map((p,i)=>p.distanceTo(initial[i])));samples++;
     }
     assert.equal(actor.ringwear.cloth.visible,true);
     if(cap){
      assert.equal(cap.parent,actor.bones.head);
      assert.deepEqual(cap.matrix.elements,capLocal.elements,'the cap does not modify its skull attachment');
      capTravel=Math.max(capTravel,position(cap).distanceTo(capStart));
     }
     if(event&&outcome!=='short'){
      const arm=actor.contacts[actor.strikeSide<0?0:1].arm,wrist=position(arm.tip);
      const target=outcome==='block'?partner.bones[(actor.strikeSide<0?'right':'left')+'Hand']:
       partner.bones[contactZone(move)==='head'?'head':'chest'];
      gap=wrist.distanceTo(position(target));
      assert.ok(wrist.distanceTo(position(arm.upper))<=arm.first+arm.second+1e-5,label+' preserves arm reach');
      assert.ok(gap<(outcome==='block'?.14:.30),label+' reaches the real contact surface with wrist clearance');
     }
    }
    const receipts=m.players[seat].inputReceipts.filter(r=>r.pressId===1&&r.status==='started');
    assert.equal(receipts.length,1,label);assert.equal(receipts[0].move,move,label);
    const outcomes=m.events.filter(e=>e.attacker===seat&&e.move===move&&e.outcome);
    assert.equal(outcomes.length,1,label);assert.equal(outcomes[0].outcome,outcome,label);
    const loss=initialHP-m.players[1-seat].hp;
    assert.ok(Math.abs(loss-outcomes[0].loss)<.011,label+' damage follows the recorded outcome');
    if(outcome==='short')assert.equal(loss,0,label);
    assert.equal(m.players[seat].mode,'ready',label+' recovers');
    const report=journey.trace.report(),row=report.rows[0],result=row.results[0];
    assert.equal(report.invalid,0,label);
    assert.equal(journey.audit.report().invalid,0,label);
    assert.equal(row.start.instance,receipts[0].actionInstance,label);
    assert.equal(row.start.move,move,label);
    assert.equal(row.presentation.frames,samples,label);
    assert.ok(row.presentation.motionM>.05&&row.presentation.firstMotion,label+' has measured articulation');
    assert.equal(result.n,outcomes[0].n,label);
    assert.equal(result.tick,result.pose.tick,label);
    assert.equal(result.outcome,outcome,label);
    assert.ok(Math.abs(result.hpLoss-result.loss)<.011,label);
    assert.equal(row.end.mode,'ready',label);
    assert.ok(row.start.tick<row.window.tick&&row.window.tick<=result.tick&&
      result.tick<=row.recovery.tick&&row.recovery.tick<=row.end.tick,label);
    if(outcome==='short')assert.equal(result.pose.geometry,null,label);
    else {
      assert.ok(Math.abs(result.pose.geometry.jointGapM-gap)<1e-6,label+' trace and independent world-space probe agree');
      assert.equal(outcome==='block'?result.reaction.braced:result.reaction.reacted,true,label);
    }
    assert.ok(samples>=3&&peak>.10,label+' articulates weighted hand skin beyond body travel');
    if(cap)assert.ok(capTravel>.01,label+' carries the cap with the moving head');
    rows.push({custom:!!creation,move,seat,outcome,skinMotionM:peak,contactWristGapM:gap,capTravelM:cap?capTravel:null});
   }
  }finally{actor.release();partner.release();}
 }
 assert.equal(rows.length,42);
 t.diagnostic(JSON.stringify({cases:rows.length,rows,cpuWeightedSkin:true,gpuShaders:false}));
});

test('Holly wardrobe choices and a shared Chad source cannot freeze or cross-wire her hands',async t=>{
 assert.equal(art.fighters.holly_claw.model,art.fighters.chad.model);
 const [actor,comparison,partner,comparisonPartner,chad]=await Promise.all([
  rig('holly_claw'),rig('holly_claw'),rig('dale'),rig('dale'),rig('chad')]);
 try{
  const a=actor.surfaces[0].mesh,b=comparison.surfaces[0].mesh,c=chad.surfaces[0].mesh;
  assert.notEqual(a.skeleton,b.skeleton);assert.notEqual(a.skeleton,c.skeleton);
  assert.notEqual(a.geometry,b.geometry);assert.notEqual(a.geometry,c.geometry);
  assert.notEqual(actor.bones.rightHand,chad.bones.rightHand);
  const measure=measureHands(actor),other=measureHands(comparison),m=matchFor(0,'hit'),kits=new Set();
  let maximumDifference=0;
  for(let n=0;n<25;n++){
   step(m,{0:n===0?{act:'punch',x:-1,pressId:1}:{},1:{}});
   const kit=n%4;kits.add(kit);
   actor.surfaces[0].finish.value.z=0;comparison.surfaces[0].finish.value.z=kit;
   poseCard([actor,partner],m);poseCard([comparison,comparisonPartner],m);
   const actual=measure(),expected=other();
   maximumDifference=Math.max(maximumDifference,...actual.map((p,i)=>p.distanceTo(expected[i])));
  }
  assert.equal(kits.size,4);assert.equal(maximumDifference,0,'cosmetic wardrobe uniforms preserve the same weighted strike geometry');
  const cap=capOf(actor)[0];actor.release();assert.equal(cap.parent,null,'the owned cap is released with the actor');
  assert.ok(capOf(comparison)[0].parent,'releasing one actor does not detach another fighter\'s cap');
  t.diagnostic(JSON.stringify({wardrobes:kits.size,maximumHandSkinDifferenceM:maximumDifference,sharedSourceIsolated:true}));
 }finally{for(const fitted of [actor,comparison,partner,comparisonPartner,chad])fitted.release();}
});
