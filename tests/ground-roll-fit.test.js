// tests/ground-roll-fit.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {poseCard} from '../src/ensemble.js';
import {createMatch,step} from '../src/simulation.js';
import {equipmentPolicy} from '../src/held-combat.js';
import {meshPolicy} from '../src/support-map.js';
import {proneCalls} from '../src/prone-controls.js';
import {rollTicks} from '../src/crawl.js';
import {rollPhase} from '../src/ground-roll.js';

async function recover(ids,slot,dive,side){
  await preload(ids);
  const actors=ids.map(fittedActor),actor=actors[slot];
  // Isolate the skeleton. The separate surface suite exercises the garment fit.
  for(const a of actors)a.ringwear=null;
  const m=createMatch({mode:'singles',ids,venue:'dome',directRoutes:'ring-v2',
    equipmentPolicy,traversal:meshPolicy,seed:41});
  const f=m.players[slot],p=m.players[1-slot];
  Object.assign(f,{mode:'down',landed:true,age:40,duration:190,x:0,z:.55,angle:0,stamina:100});
  Object.assign(p,{x:0,z:-1.35,angle:0,stamina:100});
  if(dive)Object.assign(p,{mode:'attack',target:slot,action:'frog_splash',age:3,duration:120,
    airFrom:{x:p.x,z:p.z,dx:0,dz:1.9}});
  const cmd=proneCalls(m,f,p)[2].command;
  assert.equal(cmd.act,dive?'dodge':'action');
  const joint=bone=>actor.root.worldToLocal(bone.getWorldPosition(new Vector3()));
  const result={id:ids[slot],dive,side,lowest:Infinity,hip:0,wristStep:0,kneeStep:0,minDot:1};
  const metric=(key,a,b)=>result[key]=Math.max(result[key],a.distanceTo(b));
  let first,previous;
  try{
    // Sample the entry, every support hand-off and the return to normal recovery.
    for(let i=-1;i<=(dive?rollTicks:36);i++){
      if(i>=0)step(m,{[slot]:i?{}:{...cmd,x:side,z:0},[1-slot]:{}});
      const before=JSON.stringify(m);
      poseCard(actors,m);
      assert.equal(JSON.stringify(m),before);
      const frame=actor.contacts.map(c=>[joint(c.arm.tip),joint(c.leg.lower),
        joint(c.arm.lower),joint(c.leg.tip),joint(c.arm.upper)]);
      const axis=frame[1][4].clone().sub(frame[0][4]).normalize();
      first??=axis;
      result.minDot=Math.min(result.minDot,axis.dot(first));
      result.hip=Math.max(result.hip,joint(actor.bones.pelvis).y);
      if(previous)for(const [j,points] of frame.entries()){
        metric('wristStep',points[0],previous[j][0]);
        metric('kneeStep',points[1],previous[j][1]);
        if(rollPhase(f,m.tick))result.lowest=Math.min(result.lowest,...points.map(p=>p.y));
      }
      previous=frame;
    }
    assert.ok(Math.abs(f.x-side*(dive?1.52:.64))<1e-5);
    assert.equal(rollPhase(f,m.tick),undefined);
    return result;
  }finally{for(const a of actors)a.release();}
}

for(const ids of [['chad','dale'],['chelsea','wrecking_ball']])for(const slot of [0,1]){
  test(ids[slot]+' rolls under a dive and rolls to standing with continuous mat support',async()=>{
    for(const dive of [true,false])for(const side of [1,-1]){
      const r=await recover(ids,slot,dive,side);
      const details=JSON.stringify(r);
      assert.ok(r.lowest>.025,details);
      assert.ok(!dive||r.hip<.36,details);
      assert.ok(r.minDot<(dive?-.8:.55),details);
      assert.ok(r.wristStep<.24,details);
      assert.ok(r.kneeStep<.25,details);
    }
  });
}
