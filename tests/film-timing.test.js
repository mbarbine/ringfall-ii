import test from "node:test";
import assert from "node:assert/strict";
import {transport} from "../src/film-room.js";

function fixture(t){
  const nodes=new Map();
  let writes=0,state;
  const previous=globalThis.document;
  globalThis.document={getElementById(id){
    if(!nodes.has(id))nodes.set(id,{addEventListener(){},setAttribute(){writes++;}});
    return nodes.get(id);
  }};
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
  const tools=transport(()=>state,()=>{},()=>{});
  const clip={frames:[{tick:0},{tick:6}],event:{t:3}};
  state=tools.start(clip);
  state.rate=1;
  state.manual=true;
  return {state,frame:dt=>tools.frame(state,clip,dt,false),play:()=>nodes.get("film-play").onclick(),writes:()=>writes};
}

test("each playback holds the last visible frame for a full 600 ms",t=>{
  const {state,frame,play}=fixture(t);
  for(let run=0;run<2;run++){
    if(run)play();
    assert.equal(state.hold,0);
    frame(.12);
    assert.equal(state.tick,6);
    assert.equal(state.hold,0);
    for(let i=0;i<5;i++)frame(.11);
    assert.equal(state.playing,true);
    frame(.06);
    assert.equal(state.playing,false);
  }
});

test("paused and unchanged fractional replay frames avoid redundant control writes",t=>{
  const {frame,play,writes}=fixture(t);
  const start=writes();
  frame(.001);
  assert.equal(writes(),start);
  play();
  const paused=writes();
  for(let i=0;i<60;i++)frame(1/60);
  assert.equal(writes(),paused);
});
