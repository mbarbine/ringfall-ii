import assert from "node:assert/strict";
import test from "node:test";
import { readReplayFX, writeReplayFX, replayPresentation, replayFXLabel, REPLAY_FX_KEY } from "../src/replay-controls.js";

const base={clip:{start:32,tick:90,end:144},enabled:true,reduced:false,angle:"Auto",ar:false,speed:1};
test("replay FX only edits explicit clips and goes wide when opted out",()=>{
  assert.deepEqual(replayPresentation(base),{cinematic:true,retime:true,wide:true});
  assert.deepEqual(replayPresentation({...base,enabled:false}),{cinematic:false,retime:false,wide:true});
  assert.deepEqual(replayPresentation({...base,clip:null}),{cinematic:false,retime:false,wide:false});
});
test("reduced motion, manual framing, and manually chosen speed take precedence",()=>{
  assert.deepEqual(replayPresentation({...base,reduced:true}),{cinematic:false,retime:false,wide:true});
  for(const overrides of [{angle:"Crane"},{inspect:0},{ar:true}])
    assert.deepEqual(replayPresentation({...base,...overrides}),{cinematic:false,retime:false,wide:false});
  assert.deepEqual(replayPresentation({...base,speed:.5}),{cinematic:true,retime:false,wide:true});
});
test("preference persists per viewer and works with unavailable storage",()=>{
  const prefs=new Map(),storage={getItem:key=>prefs.get(key),setItem:(k,v)=>prefs.set(k,v)};
  assert.equal(readReplayFX(storage),true);
  writeReplayFX(storage,false);
  assert.equal(prefs.get(REPLAY_FX_KEY),"0");
  assert.equal(readReplayFX(storage),false);
  writeReplayFX(storage,true);
  assert.equal(readReplayFX(storage),true);
  assert.equal(readReplayFX({getItem(){throw Error("denied");}}),true);
  assert.doesNotThrow(()=>writeReplayFX({setItem(){throw Error("denied");}},false));
  assert.notEqual(replayFXLabel(true),replayFXLabel(false));
});
