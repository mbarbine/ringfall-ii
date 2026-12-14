// tests/pursuit-frames.test.js
// A second press amends its original signature without erasing either pose clock.
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {packFrame,readFrame,sampleFrame} from "../src/broadcast.js";

test("pursuit stays dated across packets spanning the signature start and paired lift",()=>{
  for(const slot of [0,1]) {
    const m=createMatch({rules:39,seed:4004,venue:"yard"});
    m.players[0].x=-.54;m.players[1].x=.54;m.players[slot].hype=100;
    const frames=[structuredClone(m)];let lift=null;
    for(let t=0;t<85;t++) {
      step(m,{[slot]:t===0||t===9?{act:"action",pressId:t===0?1:2}:{},[1-slot]:{}});
      frames.push(structuredClone(m));
      if(lift==null && m.players[slot].mode==="throw")lift=m.tick;
      if(lift!=null && m.tick>=lift+3)break;
    }
    assert.ok(lift,"normal Action presses must lead into the paired signature");
    const committed=frames[10].players[slot];
    assert.equal(committed.stepIn.drive.t,10);
    assert.equal(committed.stepIn.drive.pressId,2);
    assert.equal(committed.actionInstance,frames[1].players[slot].actionInstance,
      "pursuit must retain the initiating signature instance");
    for(const from of [0,8])for(const end of [14,lift+3]) {
      const before=frames[from];
      const after=readFrame(before,JSON.parse(JSON.stringify(packFrame(frames[end],0,undefined,undefined,from))));
      for(const tick of [9,10,12,...(end>lift?[lift,lift+1]:[])]) {
        const sampled=sampleFrame(before,after,tick),f=sampled.players[slot],actual=frames[tick].players[slot];
        assert.equal(f.mode,actual.mode,`${slot}/${from}/${end}/${tick} mode`);
        assert.equal(f.age,actual.age,`${slot}/${from}/${end}/${tick} clock`);
        assert.equal(f.actionInstance,actual.actionInstance);
        assert.equal(f.actionStartedAt,actual.actionStartedAt);
        if(tick<10)assert.ok(!f.stepIn?.drive,"future pursuit leaked before the second press");
        else {
          assert.equal(f.stamina,actual.stamina,"the dated pursuit charge must appear with its commitment");
          if(tick<lift)assert.deepEqual(f.stepIn.drive,committed.stepIn.drive,
            "the queued approach vanished between the action and lift snapshots");
        }
        if(tick>=lift)for(let i=0;i<2;i++) {
          assert.equal(sampled.players[i].mode,frames[tick].players[i].mode);
          assert.equal(sampled.players[i].age,frames[tick].players[i].age);
          assert.equal(sampled.players[i].actionInstance,frames[tick].players[i].actionInstance);
        }
      }
    }
  }
});
