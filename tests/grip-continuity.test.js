// tests/grip-continuity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {trace} from '../tools/grip-continuity.mjs';

for(const name of ['Slam','Throw','Lift → Slam'])for(const slot of [0,1])for(const light of [true,false]){
 test(name+' handoff and landing, slot '+slot+' light '+light,()=>{
  const rows=trace(name,{slot,light});
  const lift=rows.findIndex(r=>r.mode==='throw');
  const end=rows.findIndex(r=>r.receiver==='down');
  assert.ok(lift>0 && end>lift);
  for(const i of new Set([lift,rows.findIndex(r=>r.mode!=='grip')])){
   assert.ok(Math.max(...rows[i].feet,...rows[i].hands)<12);
   const load=rows.slice(i,i+10);
   assert.ok(Math.max(...load.flatMap(r=>r.feet))<105);
   assert.ok(Math.max(...load.flatMap(r=>r.hands))<240);
  }
  const cast=rows.slice(lift,end);
  const heights=cast.map(r=>r.height);
  assert.ok(Math.max(...heights)-Math.min(...heights)>100);
  if(name!=='Lift → Slam'){
   const offsets=cast.flatMap(r=>r.support);
   assert.ok(offsets.length>=4);
   assert.ok(Math.max(...offsets)<60);
  }
  assert.ok(rows[end].hipStep<15 && rows[end].headStep<45);
  assert.ok(Math.max(...rows[end].feet)<90);
  assert.ok(rows.slice(end,end+8).every(r=>r.receiver==='down'&&r.hipStep<30));
 });
}
