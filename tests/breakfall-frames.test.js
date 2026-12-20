// tests/breakfall-frames.test.js
// Optional release choices must become visible on their own authority ticks.
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,currentRules} from "../src/simulation.js";
import {packFrame,readFrame,sampleFrame} from "../src/broadcast.js";

test("sparse packets date actual Sling/Drive choices and replies without leaking private commands",()=>{
  for(const slot of [0,1])for(const lane of ["punch","kick"])for(const matched of [true,false]) {
    const m=createMatch({rules:currentRules,closeStart:true,seed:424});
    const frames=[structuredClone(m)];let picked,answered,closed;
    for(let t=0;t<150;t++) {
      const f=m.players[slot],input={0:{},1:{}};
      if(t===0)input[slot]={act:"slam",z:-1,pressId:1};
      if(f.mode==="throw" && f.age>=3 && !picked) {
        input[slot]={act:lane,pressId:2};picked=m.tick+1;
      }
      if(f.releaseMove?.lane && f.age>=f.releaseMove.at+3 && !answered) {
        input[1-slot]={act:matched?lane:lane==="punch"?"kick":"punch",pressId:3};answered=m.tick+1;
      }
      step(m,input);frames.push(structuredClone(m));
      if(answered && f.mode!=="throw") {closed=m.tick;break;}
    }
    assert.ok(picked && answered && closed,"ordinary inputs did not reach each release phase");
    const from=picked-1,to=answered+2,before=frames[from],authority=frames[to];
    const untouched=structuredClone(authority);
    const packet=JSON.parse(JSON.stringify(packFrame(authority,0,undefined,undefined,from)));
    const after=readFrame(before,packet);
    assert.equal(packet.p[0].length,91);
    assert.deepEqual(authority,untouched,"packing must not modify the authoritative branch");
    for(const tick of [picked-.5,picked,picked+.5,answered-.5,answered,answered+.5]) {
      const view=sampleFrame(before,after,tick),actual=frames[Math.floor(tick)];
      for(const seat of [0,1]) {
        const f=view.players[seat],expected=actual.players[seat];
        assert.equal(f.mode,expected.mode,`${slot}/${lane}/${matched}/${tick} mode`);
        assert.equal(f.actionInstance,expected.actionInstance);
        const r=expected.releaseMove;
        const visible=r?{start:r.start,side:r.side,lane:r.at?r.lane:undefined,at:r.at,
          escape:r.escape,answeredAt:r.answeredAt,answer:!!r.answeredAt}:r;
        // The public projection retains every dated cue, never the defender's
        // secret guess or a release lane whose call has not happened.
        assert.deepEqual(JSON.parse(JSON.stringify(f.releaseMove??null)),
          JSON.parse(JSON.stringify(visible??null)),`${slot}/${lane}/${matched}/${tick} release context`);
        assert.ok(!(f.inputReceipts??[]).some(receipt=>receipt.tick>tick),"future input receipt leaked");
      }
      assert.equal(!!view.players[slot].releaseMove?.escape,matched && tick>=answered);
    }
    for(const frame of [frames[1],frames[picked],frames[answered],frames[closed]]) {
      const wire=JSON.stringify(packFrame(frame));
      const view=readFrame(createMatch(m.options),JSON.parse(wire));
      assert.equal(wire.includes('"press":'),false,"private queued owner appeared in the packet");
      assert.equal(wire.includes('"pendingPresses":'),false);
      for(const f of view.players)for(const event of f.actionTransitions??[]) {
        const pose=event.pose??event;
        for(const key of ["commit","afterThrow","tieFinish"])
          assert.ok(pose[key]==null || typeof pose[key]==="boolean",`${key} exposed a command`);
      }
    }
    assert.equal(frames[closed].players[1-slot].falls,matched?0:1);
    const terminal=frames[answered].players[1-slot].inputReceipts.filter(r=>r.pressId===3 && r.status!=="queued");
    assert.equal(terminal.length,1,"reply has one terminal receipt");
    assert.equal(terminal[0].reason,"breakfall-choice");
  }
});
