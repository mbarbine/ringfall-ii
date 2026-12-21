import assert from "node:assert/strict";
import test from "node:test";
import {Vector3} from "three";
import {clearApronView} from "../src/framing.js";
import {preload,fittedActor} from "../tools/grip-continuity.mjs";
import {createMatch,step} from "../src/simulation.js";
import {venues} from "../src/league.js";
import {poseCard} from "../src/ensemble.js";
import {throwStage} from "../src/performance.js";
import {supportGrip} from "../src/grip-fit.js";
import {gripPolicy} from "../src/grip-policy.js";
import {kineticPolicy} from "../src/kinetic-recovery.js";

async function lift(ids){
  await preload(ids);
  const m=createMatch({ids,kineticPolicy,gripPolicy,spacing:"footwork-v3",directRoutes:"ring-v2"});
  const [a,b]=m.players;
  a.x=0;b.x=1;a.z=b.z=0;
  // Drive all three fitted rig pairs from the same authoritative ticks.
  const rigs=[ids.map(fittedActor),ids.map(fittedActor),ids.map(fittedActor)];
  let dip=0,contacts=0;
  try{
    for(let i=0;i<=75;i++){
      step(m,[{act:i===0?"grapple":i===2?"slam":null},{}]);
      const stage=a.mode==="throw"?throwStage(a):0;
      const [live,base,reduced]=rigs.map(([owner,receiver],j)=>{
        const card=j===1?{...m,options:{...m.options,kineticPolicy:undefined}}:m;
        poseCard([owner,receiver],card,true,j===2);
        const pos=key=>owner.bones[key].getWorldPosition(new Vector3());
        if(!j && stage>=.32 && stage<=.49){
          for(const side of [0,1]){
            const target=new Vector3();
            assert.ok(supportGrip(target,owner,receiver,a,side));
            assert.ok(target.distanceTo(pos(side?"rightHand":"leftHand"))<.001);
            contacts++;
          }
        }
        return {hip:pos("pelvis"),feet:[pos("leftFoot"),pos("rightFoot")]};
      });
      if(stage>.1 && stage<.25)dip=Math.max(dip,base.hip.y-live.hip.y);
      if(stage){
        assert.ok(reduced.hip.distanceTo(base.hip)<.001);
        for(const j of [0,1])assert.ok(live.feet[j].distanceTo(base.feet[j])<.001);
      }
      if(b.mode==="down")assert.ok(live.hip.distanceTo(base.hip)<.001);
    }
    assert.ok(contacts>=10);
    assert.equal(b.mode,"down");
    assert.equal(m.events.filter(e=>e.type==="throw" && e.outcome==="hit").length,1);
    return dip;
  }finally{rigs.flat().forEach(actor=>actor.release());}
}

test("a heavier receiver needs a deeper pickup with the same planted boots and hand targets",async()=>{
  const heavy=await lift(["chelsea","wrecking_ball"]);
  const light=await lift(["wrecking_ball","chelsea"]);
  assert.ok(light>.01 && heavy>light+.01 && heavy<.05);
});

test("ringside Slam clears the apron in flight without snapping outward on the landing tick",async()=>{
  for(const slot of [0,1])for(const side of [-1,1]){
    const ids=["chelsea","wrecking_ball"];
    if(slot)ids.reverse();
    await preload(ids);
    const actors=ids.map(fittedActor);
    const m=createMatch({ids,kineticPolicy,gripPolicy,spacing:"footwork-v3",directRoutes:"ring-v2"});
    const a=m.players[slot],b=m.players[1-slot];
    a.x=-.5*side;b.x=.5*side;a.z=b.z=side*5.52;a.outside=b.outside=true;
    let last,frames=0;
    try{
      for(let i=0;i<90 && b.mode!=="down";i++){
        step(m,{[slot]:{act:i===0?"grapple":i===2?"slam":null},[1-slot]:{}});
        poseCard(actors,m);
        const head=actors[b.slot].bones.head.getWorldPosition(new Vector3());
        if(b.mode==="thrown" && head.y<.16){
          assert.ok(head.z*side-venues.dome.z>.16);
          frames++;
        }
        if(b.mode==="down")assert.ok(head.distanceTo(last)<.03);
        last=head;
      }
      assert.ok(frames>=4);
      assert.equal(b.mode,"down");
      assert.equal(m.marks.length,1);
      assert.ok(Math.abs(m.marks[0].z-b.z)<.001);
    }finally{actors.forEach(actor=>actor.release());}
  }
});

test("ringside pitch clears all four deck edges without reversing controls or zooming",()=>{
  const v=venues.dome;
  for(const axis of ["x","z"])for(const side of [-1,1]){
    const cross=axis==="x"?"z":"x",edge=side*v[axis];
    const target=new Vector3(0,.25,0),eye=new Vector3(0,1.7,0);
    eye[axis]=edge-side*2;
    eye[cross]=2.7;
    target[axis]=edge+side;
    const pair=[{mode:"throw",outside:true,[axis]:target[axis]},
      {mode:"thrown",outside:true,[axis]:target[axis],age:0,duration:48}];
    const start=eye.clone();
    clearApronView(eye,target,pair,v);
    assert.deepEqual(eye,start);
    pair[1].age=42;
    clearApronView(eye,target,pair,v);
    assert.ok(eye.y>start.y);
    const distance=side*(edge-eye[axis]);
    const height=-.55+(eye.y+.55)*.12/(.12+distance);
    assert.ok(distance>0 && height>=.08-1e-8);
    assert.ok(Math.abs(eye.distanceTo(target)-start.distanceTo(target))<1e-8);
    assert.ok(Math.abs((eye[axis]-target[axis])/eye[cross]-(start[axis]-target[axis])/start[cross])<1e-8);
    pair[0].outside=false;
    eye.copy(start);
    clearApronView(eye,target,pair,v);
    assert.deepEqual(eye,start);
  }
});
