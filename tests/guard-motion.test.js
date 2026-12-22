// tests/guard-motion.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {Vector3} from "three";
import {poseCard} from "../src/ensemble.js";
import {fittedActor,preload} from "../tools/grip-continuity.mjs";
import {guardCases,setupGuardTake} from "../tools/guard-take.mjs";

function record(row,options={}){
  const {m,a,b,respond,impact}=setupGuardTake(row,options);
  const rigs=m.players.map(f=>fittedActor(f.id));
  const source=rigs[a.slot],receiver=rigs[b.slot],samples=new Map();
  const point=(actor,key)=>actor.bones[key].getWorldPosition(new Vector3());
  try{
    while(m.tick<=impact+17){
      const before=JSON.stringify(m);
      poseCard(rigs,m,true,!!options.reduced);
      assert.equal(JSON.stringify(m),before,"presentation must be read-only");
      const right=source.strikeSide>0,active=right?"right":"left";
      const sample={head:point(receiver,"head"),l:point(receiver,"leftFoot"),r:point(receiver,"rightFoot"),
        wrist:point(receiver,(right?"left":"right")+"Hand"),knee:point(source,active+"Shin"),
        tip:point(source,active+(source.kickingSide?"Foot":"Hand")),lane:receiver.guardRead?.lane};
      for(const v of Object.values(sample))if(v?.isVector3)assert.ok(v.toArray().every(Number.isFinite));
      samples.set(m.tick-impact,sample);
      respond();
    }
    return t=>samples.get(t);
  }finally{for(const r of rigs)r.release()}
}

test("both hooks and the high kick clear the duck through retraction with both boots planted",()=>{
  for(const index of [2,12,15])for(const seat of [0,1]){
    const at=record(guardCases[index],{seat,reduced:seat===1});
    assert.equal(at(0).lane,"duck");
    assert.ok(at(-6).head.y-at(0).head.y>.35);
    for(let t=-2;t<=8;t++){
      const {head,tip,l,r}=at(t);
      assert.ok(head.distanceTo(tip)>.23,guardCases[index][0]+" tip clearance at "+t);
      assert.ok(l.distanceTo(at(-6).l)<.01 && r.distanceTo(at(-6).r)<.01);
      assert.ok(head.distanceTo(at(t-1).head)<.215);
    }
    assert.ok(Math.abs(at(17).head.y-at(-6).head.y)<.11);
  }
});

test("blocking meets eight strike lines, recoils and resets without changing the result",()=>{
  const lanes=new Set();
  for(const index of [0,1,4,5,6,7,8,9,13,14]){
    const row=guardCases[index],at=record(row,{seat:index%2});
    const {lane,tip,wrist}=at(0);
    lanes.add(lane);
    assert.ok(at(0).head.distanceTo(at(4).head)>.025,row[0]);
    if(lane==="shin"){
      const lifted=at(0).l.y>at(0).r.y?"l":"r",plant=lifted==="l"?"r":"l";
      for(let t=-4;t<12;t++){
        assert.ok(at(t)[plant].distanceTo(at(-6)[plant])<.04);
        assert.ok(at(t)[lifted].y<.46,"do not repeatedly stack the IK lift");
      }
      assert.ok(at(0)[lifted].y>at(-6)[lifted].y+.15);
    }else assert.ok(tip.distanceTo(wrist)<.13,row[0]+" at guard");
    if(lane==="ribs"){
      // Keep the knee leading the folded boot. An inverted leg can still
      // hit the correct wrist at contact while rotating violently through it.
      for(let t=-5;t<=6;t++)assert.ok(at(t).knee.distanceTo(at(t-1).knee)<.20,"knee at "+t);
      assert.ok(at(0).tip.x-at(0).knee.x>.25);
    }
  }
  assert.deepEqual([...lanes].sort(),["catch","elbow","ribs","roof","scoop","shell","shin","temple"]);
});

test("size mismatches retain a visible shoulder response and a stable duck",async()=>{
  for(const ids of [["chelsea","wrecking_ball"],["wrecking_ball","chelsea"]]){
    await preload(ids);
    const at=record(guardCases[2],{ids});
    assert.equal(at(0).lane,"duck");
    assert.ok(at(-6).head.y-at(0).head.y>.27);
    for(let t=-1;t<=7;t++)assert.ok(at(t).head.distanceTo(at(t).tip)>.18,ids+" "+t);
  }
});
