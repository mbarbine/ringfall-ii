import assert from "node:assert/strict";
import test from "node:test";
import {expandRoomRows,sparseRoomRows} from "../src/room-rows.js";
import {packFrame} from "../src/broadcast.js";
import {createMatch,step} from "../src/simulation.js";
import {roomWindow} from "../tools/renaissance/room-window.mjs";

const wire=x=>JSON.parse(JSON.stringify(x));

test("sparse rows restore the exact JSON projection, including optional traversal and hidden choices",()=>{
  const m=createMatch({rules:39,seed:424,closeStart:true});
  for(let i=1;i<=34;i++){
    step(m,[i===1?{act:"slam",z:-1,pressId:1}:i===10?{act:"punch",pressId:2}:{},{}]);
    for(const viewer of [0,1]){
      const before=packFrame(m,0,null,null,0,viewer);
      before.p[1].push({height:1.2},0);
      const reference=wire(before);
      const encoded=wire(sparseRoomRows(before));
      assert.equal(encoded.sparse,1);
      assert.deepEqual(wire(before),reference);
      assert.deepEqual(expandRoomRows(encoded),reference);
      if(viewer===1&&i>=10&&i<=24)
        assert.doesNotMatch(JSON.stringify(encoded),/"sling"|"drive"|"pending":true/);
    }
  }
});

test("a sparse mask preserves every position across word boundaries",()=>{
  const fields=[0,1,false,true,"",null,undefined,[],{a:0}];
  for(let k=0;k<fields.length;k++){
    const p=[91,93].map(n=>{
      const row=Array.from({length:n},(_,j)=>fields[(k+j)%fields.length]);
      row[69]=[{tick:0,pose:{hit:false}}];row[70]=[{seq:1,tick:1}];
      return row;
    });
    assert.deepEqual(expandRoomRows(wire(sparseRoomRows({p}))),wire({p}));
    p[0].push(true);
    assert.equal(sparseRoomRows({p}).p,p);
  }
});

test("invalid history tuples cannot override dated fields or enlarge the projected history",()=>{
  const row=Array(91).fill(null);row[69]=[];row[70]=[{seq:1,tick:2,pressId:1,status:"started",act:"kick"}];
  const frame=sparseRoomRows({p:[row,row]}),history=frame.p[0].at(-1);
  assert.deepEqual(history,[[1,2,1,"started",{act:"kick"}]]);
  history[0].at(-1).tick=0;
  assert.equal(expandRoomRows(frame),null);
  history[0].pop();
  assert.deepEqual(expandRoomRows(frame).p[0][70],[{seq:1,tick:2,pressId:1,status:"started"}]);
  while(history.length<17)history.push(history[0]);
  assert.equal(expandRoomRows(frame),null);
});

for(const count of [2,4])test(count+" seats decode exactly after up to two gaps with fewer total bytes",()=>{
  for(const drive of ["quiet","cpu","presses"]){
    const r=roomWindow({count,drive,ticks:240});
    assert.equal(r.comparisons,count*(60*3-3));
    assert.equal(r.one.samples,r.sparse.samples);
    assert.equal(r.three.sentEvents,r.sparse.sentEvents);
    assert.ok(r.sparse.bytes<r.one.bytes,JSON.stringify(r));
    if(drive==="presses")assert.ok(r.presses.some(n=>n>0));
  }
});
