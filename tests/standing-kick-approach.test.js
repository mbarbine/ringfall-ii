import test from "node:test";
import assert from "node:assert/strict";
import {Vector3} from "three";
import {equipmentPolicy} from "../src/held-combat.js";
import {meshPolicy} from "../src/support-map.js";
import {poseCard} from "../src/ensemble.js";
import {segmentGap} from "../src/joint-constraints.js";
import {setupGuardTake} from "../tools/guard-take.mjs";
import {fittedActor,preload} from "../tools/grip-continuity.mjs";

const action="freight_front_kick";
const point=bone=>bone.getWorldPosition(new Vector3());
const options={equipmentPolicy,traversal:meshPolicy};

const cases=[
  [1.52,"hit"],[1.52,"block"],[1.58,"hit"],[1.68,"short"],[1.76,"short"],
  [1.68,"short",["chad","dale"],true],
  [1.68,"short",["beer_bandit_bill","thomas"],true],
  [1.58,"hit",["thomas","beer_bandit_bill"]],
];
for(const seat of [0,1])for(const [range,result,ids=["chad","dale"],guard=result==="block"] of cases){
  const defense=guard?"cover":"open";
  test(ids[0]+" Freight Front Kick "+result+" at "+range+" m, "+defense+", seat "+seat,async()=>{
    const rotation=seat ? -Math.PI/2 : Math.PI/2;
    const {m,a,b,advance,impact}=setupGuardTake([action,defense,"kick",0,-1],{seat,ids,range,rotation,options});
    await preload(ids);
    const actors=m.players.map(f=>fittedActor(f.id)),actor=actors[seat],defender=actors[b.slot];
    let previous,previousKnee,contact,plant,steps=0;
    try{
      assert.equal(a.action,action);
      for(let i=0;i<36;i++){
        const before=JSON.stringify(m);
        poseCard(actors,m);
        assert.equal(JSON.stringify(m),before);
        const foot=actor.contacts.find(c=>c.side===actor.kickingSide);
        if(m.tick<=impact){
          const ankle=point(foot.leg.tip),knee=point(foot.leg.lower);
          const wrist=Math.min(...defender.contacts.map(c=>point(c.arm.tip).distanceTo(ankle)));
          const chest=segmentGap(ankle,point(defender.bones.pelvis),point(defender.bones.chest));
          if(m.tick>=impact-5){
            const support=actor.contacts.find(c=>c!==foot);
            plant??=support.placed.clone();
            assert(point(support.leg.tip).distanceTo(plant)<1e-5,"step-in support slipped");
          }
          if(previous){
            const speed=ankle.distanceTo(previous);
            assert(speed<.35,"tick "+m.tick+" boot travelled "+Math.round(speed*1000)+" mm");
            assert(knee.distanceTo(previousKnee)<.41,"knee flipped on tick "+m.tick);
            steps++;
          }
          if(m.tick<impact){
            assert(guard ? wrist>.095 : chest>.135,"contact before the scoring window");
          }else if(result==="block")assert(Math.abs(wrist-.095)<1e-5,"guard gap");
          else if(result==="hit")assert(Math.abs(chest-.135)<.002,"torso gap");
          previous=ankle;
          previousKnee=knee;
        }
        contact??=m.events.find(e=>e.t===m.tick&&e.move===action&&e.attacker===seat&&e.outcome);
        advance({guard});
      }
      assert.equal(steps,10);
      assert.equal(contact?.outcome,result);
      assert.equal(contact.t,result==="short" ? impact+8 : impact);
      if(result==="short")assert.equal(b.hp,100);
      assert.equal(a.mode,"ready");
    }finally{actors.forEach(actor=>actor.release());}
  });
}
