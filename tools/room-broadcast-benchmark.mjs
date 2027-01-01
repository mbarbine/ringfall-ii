// tools/room-broadcast-benchmark.mjs
// Compare the public-row cache with independent per-seat projection on identical frames.
// Timings include JSON serialization. No network, GPU or server latency is measured.
import {packFrame,roomSampleProjector} from '../src/broadcast.js';
import {sparseRoomRows} from '../src/room-rows.js';
import {createMatch,step} from '../src/simulation.js';
import assert from 'node:assert/strict';
const ids=['chad','dale','sonny','mondo','steve','nova'];
for(const size of [4,6]){
 const match=createMatch({ids:ids.slice(0,size),mode:'tag',seed:421});
 const frames=[];
 for(let i=0;i<600;i++){
  step(match,match.players.map((f,j)=>i%45===0?{act:j%2?'kick':'punch',pressId:i+1}:{}));
  if(match.tick%4===0)frames.push(structuredClone(match));
 }
 const pack=(m,batch)=>{
   const from={tick:m.tick-12,event:Math.max(0,m.serial-size)};
   const project=batch?roomSampleProjector(m,from):null;
   return m.players.map(({slot})=>JSON.stringify({type:"sample",frame:batch?
     project(slot,true):sparseRoomRows(packFrame(m,from.event,undefined,undefined,from.tick,slot))}));
 };
 for(const m of frames)assert.deepEqual(pack(m,true),pack(m,false));
 let runs=[[],[]],bytes;
 for(let n=0;n<14;n++)for(const mode of [n%2,1-n%2]){
  const start=performance.now();bytes=0;
  for(const m of frames)for(const packet of pack(m,mode))bytes+=Buffer.byteLength(packet);
  if(n>=3)runs[mode].push((performance.now()-start)*1000/frames.length);
 }
 const [before,after]=runs.map(r=>r.sort((a,b)=>a-b)[5]);
 console.log({size,frames:frames.length,bytes,medianUsPerBroadcast:{before,after},savedPercent:(1-after/before)*100});
}
