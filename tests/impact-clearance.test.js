// tests/impact-clearance.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {measureDrop,measureGrip,checkHit,checkGrip} from "../tools/impact-clearance.mjs";
import {probe} from "../tools/replay-review.mjs";
import {describeReplay} from "../src/replay-report.js";

test("a report drives both controlled seats without certifying or exporting the source",async()=>{
  const shot={tick:256,angle:2,impact:297,scene:"highlight"};
  const frame={options:{venue:"yard",mode:"singles"},version:39,events:[],
    players:[{id:"holly_claw"},{id:"mondo"}]};
  const data=describeReplay({frame,shot,clip:{event:{label:"Bin crumples",type:"break"}},
    quality:"high",reduced:false,online:false,blood:false},"agent");
  const report={...data,tags:["fake","overlap"],note:"private note",rating:2.5,views:[{
    tick:256,angle:"Reverse",camera:Array(8).fill(1),landmarks:[],width:512,height:900,
    image:"data:image/jpeg;base64,/9j/"+"A".repeat(200)+"/9k="}]};
  await assert.rejects(probe({...report,expires:1}),/expired/);
  await assert.rejects(probe({...report,actors:["constructor","atlas"]}),/catalog/);
  const result=await probe(report);
  assert.equal(result.source.move,"unknown");
  assert.equal(result.source.agent,1);
  assert.equal(result.reproducedOriginal,false);
  assert.equal(result.trainingEligible,false);
  assert.doesNotMatch(JSON.stringify(result),/private note|image\/jpeg/);
  assert.deepEqual(result.fixtures.map(r=>r.drop.slot),[0,1]);
  for(const {drop,grip} of result.fixtures){
    assert.equal(drop.tick,33);
    assert.equal(drop.slot,grip.slot);
    checkHit(drop);
    checkGrip(grip);
  }
});

test("a mirrored drop contacts the chest on a rotated replay packet",async()=>{
  const ids=["chelsea","atlas"];
  const options={angle:.7,side:-1};
  const live=await measureDrop(ids,options);
  const packet=await measureDrop(ids,{...options,packet:true});
  assert.equal(live.side,-1);
  checkHit(live);
  checkHit(packet);
  for(const [i,s] of live.samples.entries()){
    const replay=packet.samples[i];
    assert.equal(s.elapsed,replay.elapsed);
    if(s.torso===null||replay.torso===null)assert.equal(s.torso,replay.torso);
    else assert.ok(Math.abs(s.torso-replay.torso)<=2);
  }
});

test("the guard intercepts the drop before the ribs and a roll stays clear",async()=>{
  const ids=["holly_claw","mondo"];
  const block=await measureDrop(ids,{defense:"block"});
  const impact=block.samples.find(s=>s.elapsed===0);
  assert.ok(Number.isFinite(impact.guard)&&Math.abs(impact.guard)<=25,JSON.stringify(block));
  assert.ok(impact.torso>45);
  const miss=await measureDrop(ids,{slot:1,defense:"evade"});
  assert.equal(miss.samples.find(s=>s.elapsed===0).torso,null);
});

test("reduced motion and a heavy mismatch retain contact and planted handoff",async()=>{
  for(const [ids,options] of [
    [["atlas","chelsea"],{slot:1,reduced:true,side:-1,angle:2.3}],
    [["brick","wrecking_ball"],{}]
  ]){
    checkHit(await measureDrop(ids,options));
    checkGrip(await measureGrip(ids,options));
  }
});
