// Fit from the legal keyboard route. Every contact and the following
// punch must still be earned by the original 60 Hz packet tape.
import assert from "node:assert/strict";
import test from "node:test";
import {Vector3} from "three";
import {sampleFrame} from "../src/broadcast.js";
import {poseCard} from "../src/ensemble.js";
import {fittedActor,preload} from "../tools/grip-continuity.mjs";
import {forecast} from "../tools/renaissance/standing-play-plan.mjs";
import {openRoute} from "../tools/renaissance/routes-input.mjs";
import {skinDistance} from "../tools/renaissance/routes-fit.mjs";
import {surfaceGap} from "./helpers/torso-gap.js";

const at=bone=>bone.getWorldPosition(new Vector3());
const cases=[
  {ids:["chad","wrecking_ball"],seat:0,move:"flying_knee_strike"},
  {ids:["wrecking_ball","sonny"],seat:1,move:"flying_knee_strike",running:true},
  {ids:["thomas","mondo"],seat:0,move:"jumping_knee",reduced:true},
  {ids:["chad","mondo"],seat:1,move:"jumping_knee"}
];

for(const {ids,seat,move,running,reduced=false} of cases)for(const block of [false,true]){
  const label=ids[seat]+" "+move+" "+(block?"block":"hit")+" seat "+seat;
  test(label+" keeps the chamber, scored contact and return through fractional replay",async()=>{
    const command=running?{act:"kick",run:true,x:-.36}:{act:"kick",guard:move==="jumping_knee",x:-1,z:0};
    const route={ids,seat,seed:17,inputs:[command],...(running?{kind:"rotation",range:1.32}:{kind:"direct"})};
    const {tape,visits:[v],follow}=forecast(route,0,block);
    assert.equal(v.move,move);
    assert.ok(v.owned && v.ready>v.contact && follow.owned);
    assert.equal(v.outcome,block?"block":"hit");
    assert.equal(v.contact-v.tick,15);
    const {m,advance}=openRoute(route);
    await preload(ids);
    const actors=ids.map(fittedActor),actor=actors[seat],other=actors[1-seat];
    const leg=actor.contacts[1].leg,gaps=[];
    let previous,peak=0,bootPeak=0,samples=0;
    try{
      for(const {count,value} of tape)for(let n=0;n<count;n++){
        const before=structuredClone(m);
        advance(m,structuredClone(value.packet));
        if(m.tick>v.ready)continue;
        const full=JSON.stringify(m);
        const steps=m.tick>v.tick && m.tick<=v.contact+34 ? 4 : 1;
        for(let j=1;j<=steps;j++){
          const frame=sampleFrame(before,m,before.tick+j/steps);
          const t=frame.tick-v.contact;
          poseCard(actors,frame,true,reduced);
          if(t< -15||t>34)continue;
          const knee=at(leg.lower),foot=at(leg.tip);
          if(previous){
            peak=Math.max(peak,knee.distanceTo(previous.knee));
            bootPeak=Math.max(bootPeak,foot.distanceTo(previous.foot));
          }
          previous={knee,foot};
          samples++;
          assert.ok(foot.y>=actor.contacts[1].ankle.y-.006,"boot below floor at "+t);
          if(t< -5||t>2)continue;
          if(block){
            for(const a of actors)a.root.updateMatrixWorld(true);
            const gap=skinDistance(actor,other,{from:"rightShin",to:"leftHand"});
            assert.ok(gap && Number.isFinite(gap.gapM));
            gaps.push(gap.gapM);
          }else if(t>=-2){
            const gap=surfaceGap(actor,other,/^right(Thigh|Shin)$/,leg.lower,seat?-1:1);
            if(!t)assert.ok(gap>=-.065 && gap<=.015,"scored torso gap "+gap);
            if(Math.abs(t)>=1)assert.ok(gap>=0,"torso crossed at "+t+" by "+gap);
          }
        }
        assert.equal(JSON.stringify(m),full,"pose wrote into the live match");
      }
      assert.equal(samples,197);
      assert.ok(peak<.13,"quarter-tick knee travel "+peak);
      assert.ok(bootPeak<.105,"quarter-tick boot travel "+bootPeak);
      if(block){
        assert.equal(gaps.length,29);
        assert.ok(gaps[20]<.025,"missed rib guard");
        assert.equal(gaps.indexOf(Math.min(...gaps)),20,"closest approach should be the block");
      }
      assert.equal(m.players[seat].actionInstance,follow.instance);
      assert.equal(m.players[seat].actionPressId,follow.pressId);
    }finally{actors.forEach(actor=>actor.release());}
  });
}
