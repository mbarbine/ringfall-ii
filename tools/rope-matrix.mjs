// tools/rope-matrix.mjs
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {pairs} from './ground-matrix.mjs';
import {ropeSequence} from './rope-sequence.js';

export const cases={
 clean:{reply:121},guard:{reply:121,block:true},cancel:{reply:121,cancel:123},empty:{reply:130,empty:true},
 splash:{corner:true},kick:{corner:true,attack:'kick'},slip:{corner:true,slip:175},check:{corner:true,check:144}
};
export function qualify(name,r){
 const {corner,check,slip,reply}=cases[name];
 const {events,slot,done,launch,ownerLoss:a,targetLoss:b}=r;
 const count=type=>events.filter(e=>e.type===type).length;
 const terminal=(list,t)=>list.filter(e=>e.pressId===t&&e.status!=='queued');
 const receipt=(list,t,status='started')=>{
  const rows=terminal(list,t);
  assert.equal(rows.length,1);
  assert.equal(rows[0].status,status);
  return rows[0];
 };
 const end=events.at(-1);
 assert.ok(done>end.tick);
 assert.equal(count('whip'),1);
 assert.equal(receipt(r.owner,30).move,'whip');
 assert.equal(count(corner?'buckles':'rope'),1);
 assert.equal(count('charge'),+!!corner);
 if(corner){
  assert.equal(receipt(r.owner,112).move,'corner_smash');
  if(check){
   assert.equal(receipt(r.owner,check).reason,'rush-check');
   assert.deepEqual([end.type,end.outcome,end.surface,a,b],['rush-check','miss','mat',0,0]);
  }else if(slip){
   receipt(r.target,slip);
   assert.deepEqual([end.type,end.outcome,end.surface,a,b],['pad-crash','evade','pad',4,0]);
  }else{
   assert.equal(count('corner-hit'),1);
   assert.deepEqual([end.type,end.outcome,a],['splash','hit',0]);
   assert.ok(b>0);
  }
  assert.equal(count('splash')+count('pad-crash')+count('rush-check'),1);
 }else if(name==='empty'||name==='cancel'){
  assert.equal(receipt(r.target,reply,name==='empty'?'rejected':'canceled').reason,name==='empty'?'stamina':'defense');
  assert.deepEqual([count('rally'),!!launch,a,b,end.type],[0,false,0,0,'rope']);
 }else{
  const hit=receipt(r.target,reply);
  assert.equal(count('rally'),1);
  assert.deepEqual([hit.move,hit.target,hit.actionInstance,hit.tick,launch.press],['rebound',slot,launch.instance,launch.tick,reply]);
  assert.deepEqual([end.move,end.slot,end.outcome,b],['rebound',name==='guard'?slot:1-slot,name==='guard'?'block':'hit',0]);
  assert.ok(a>0);
 }
 return {ids:r.ids,slot,name,done,launch:launch?.tick,result:end.type,outcome:end.outcome,tick:end.tick,a,b};
}
export function matrix(){
 const rows=[];
 for(const ids of pairs)for(const slot of [0,1]){
  for(const [name,opts] of Object.entries(cases)){
   const r=ropeSequence({...opts,ids,slot,live:true});
   try{rows.push(qualify(name,r))}catch(e){console.error(JSON.stringify(r));throw e}
  }
  assert.ok(rows.at(-7).a<rows.at(-8).a);
 }
 return rows;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const rows=matrix();
 writeFileSync('docs/evidence/rendered/ropes/matrix.json',JSON.stringify(rows)+'\n');
 console.log(rows.length,'verified');
}
