import test from "node:test";
import assert from "node:assert/strict";
import {Vector3} from "three";
import {poseCard} from "../src/ensemble.js";
import {segmentGap} from "../src/joint-constraints.js";
import {palmCenter,patches} from "../src/contact-patches.js";
import {meshPolicy} from "../src/support-map.js";
import {equipmentPolicy} from "../src/held-combat.js";
import {fittedActor,preload} from "../tools/grip-continuity.mjs";
import {setupGuardTake} from "../tools/guard-take.mjs";

const point=bone=>bone.getWorldPosition(new Vector3());
const action="freight_front_kick";
const options={equipmentPolicy,traversal:meshPolicy};
// Resolution offsets and the first ready tick are from the same legal
// commands at 470edf28. Only the opening formation is staged.
const cases=[
  {range:1.68,result:"short"},
  {range:1.68,result:"short",guard:true,ids:["beer_bandit_bill","thomas"]},
  {range:1.76,result:"short",move:-1},
  {range:1.76,result:"hit",move:1,delay:3},
  {range:1.68,result:"block",guard:true,move:1,delay:2},
  {range:1.68,result:"block",guard:true,move:1,delay:1,ids:["wrecking_ball","chelsea"]},
  {range:1.72,result:"short",across:1,ids:["thomas","beer_bandit_bill"]},
];

for(const seat of [0,1])for(const {range,result,guard=false,move=0,across=0,delay=8,ids=["chad","dale"]} of cases){
  test(ids[0]+" unconfirmed Freight Front Kick to "+result+" at "+range+" m, seat "+seat,async()=>{
    const rotation=(across ? .91 : Math.PI/2)-(seat?Math.PI:0);
    const {m,a,b,advance,impact}=setupGuardTake([action,guard?"cover":"open","kick",0,-1],
      {seat,ids,range,rotation,options});
    await preload(ids);
    const cast=m.players.map(f=>fittedActor(f.id)),source=cast[seat],target=cast[b.slot];
    let side,last,contact,free=0,ready;
    try{
      assert.equal(a.action,action);
      while(m.tick<impact+35){
        const before=JSON.stringify(m);
        poseCard(cast,m,true,false);
        assert.equal(JSON.stringify(m),before,"pose changed the match");
        side??=source.kickingSide;
        const foot=source.contacts.find(c=>c.side===side),leg=foot.leg;
        const ankle=point(leg.tip),knee=point(leg.lower),hip=point(leg.upper);
        const gap=segmentGap(ankle,point(target.bones.pelvis),point(target.bones.chest));
        const event=m.events.find(e=>e.t===m.tick&&e.move===action&&e.attacker===seat&&e.outcome);
        const tick="tick "+m.tick;
        if(event){
          assert(!contact,"duplicate resolution");
          contact=event;
          if(event.outcome==="hit")assert(Math.abs(gap-.135)<.002,tick+" torso hit");
          if(event.outcome==="block"){
            const hand=Math.min(...target.contacts.map(c=>point(c.arm.tip).distanceTo(ankle)));
            assert(Math.abs(hand-.095)<1e-5,tick+" block");
          }
        }
        if(m.tick>=impact && a.action===action && !a.hit){
          assert(gap>=patches.boot.radius+patches.torso.radius,tick+" missed boot in torso "+gap);
          for(const {arm} of target.contacts){
            const forearm=segmentGap(ankle,point(arm.lower),point(arm.tip));
            assert(forearm>=patches.boot.radius+patches.forearm.radius,tick+" missed boot in forearm");
            const palm=ankle.distanceTo(palmCenter(arm,new Vector3()));
            assert(palm>=patches.boot.radius+patches.palm.radius,tick+" missed boot in palm");
          }
          assert(!source.impactMark,tick+" unearned contact");
          free++;
        }
        if(m.tick>=impact && a.action===action){
          const support=source.contacts.find(c=>c!==foot);
          assert(point(support.leg.tip).distanceTo(support.placed)<1e-5,tick+" support boot slipped");
          assert(Math.abs(hip.distanceTo(knee)-leg.first)<1e-6,tick+" stretched thigh");
          assert(Math.abs(ankle.distanceTo(knee)-leg.second)<1e-6,tick+" stretched shin");
          const flex=knee.clone().sub(hip).angleTo(ankle.clone().sub(knee));
          assert(flex>=leg.limits.min-1e-6 && flex<=leg.limits.max+1e-6,tick+" knee limits");
        }
        if(last && m.tick>=impact){
          assert(ankle.distanceTo(last.ankle)<.35,tick+" ankle step "+ankle.distanceTo(last.ankle));
          assert(knee.distanceTo(last.knee)<.41,tick+" knee step "+knee.distanceTo(last.knee));
        }
        last={ankle,knee};
        if(a.actionPressId===2)break;
        const next=a.mode==="ready";
        if(next)ready??=m.tick;
        // The defender moves only once the kick is already active.
        const x=-move*Math.sin(rotation)+across*Math.cos(rotation);
        const z=-move*Math.cos(rotation)-across*Math.sin(rotation);
        advance(m.tick>=impact?{guard,x,z}:{guard},next?{act:"punch",pressId:2}:{});
      }
      assert(free>0,"exercise at least one free active tick");
      assert.equal(contact?.outcome,result);
      assert.equal(contact.t,impact+delay);
      if(result==="short")assert.equal(b.hp,100);
      assert.equal(ready,impact+21);
      assert.equal(a.mode,"attack");
      assert.equal(a.actionPressId,2);
      assert.equal(a.actionStartedAt,ready+1);
    }finally{cast.forEach(actor=>actor.release());}
  });
}
