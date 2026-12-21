// tools/landing-matrix.mjs
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {pairs} from './ground-matrix.mjs';
import {calls} from './aerial-sequence.js';
import {landingCases,landingSequence} from './landing-sequence.js';

export function checkLanding(r){
 const {id,test,events,slot,flight,impact,planned,done,ready}=r;
 const hits=events.filter(e=>e.outcome),landings=events.filter(e=>['dive-miss','dive-hit'].includes(e.type));
 const expected=({guard:'block',evade:'miss',counter:'counter'})[test]??'hit';
 const label=JSON.stringify(r);
 assert.ok(r.choice&&r.climb&&flight.id===id&&flight.press===2&&flight.instance&&impact&&done>=ready&&ready>impact,label);
 assert.equal(events.filter(e=>e.type==='takeoff'&&e.slot===slot).length,1,label);
 assert.equal(hits.length,1,label);
 assert.equal(r.outcome,expected,label);
 if(test==='counter'){
  assert.ok(impact<planned&&hits[0].attacker===1-slot&&hits[0].defender===slot&&hits[0].outcome==='hit'&&r.self>0&&r.damage===0,label);
 }else{
  assert.ok(impact===planned&&hits[0].id===id&&hits[0].attacker===slot&&hits[0].defender===1-slot,label);
  if(test==='evade')assert.ok(!r.damage&&r.self>0,label);
  else assert.ok(r.damage>0&&!r.self,label);
 }
 assert.equal(landings.length,Number(expected==='miss'||expected==='hit'),label);
 for(const e of landings)assert.ok(e.t===impact&&e.id===id&&e.slot===slot,label);
 const broken=events.filter(e=>e.type==='break');
 assert.ok(broken.length<=1&&broken.every(e=>e.prop===test&&e.t===impact&&e.slot===slot),label);
 if(['chair','rail','pallet'].includes(test))assert.equal(broken.length,1,label);
 if(test==='concrete')assert.equal(landings[0].surface,'concrete',label);
 if(test==='table'&&!broken.length)assert.equal(landings[0].surface,'concrete',label);
}
export function landingMatrix(){
 const rows=[];
 for(const id of Object.keys(calls))for(const test of landingCases)for(const ids of pairs)for(const slot of [0,1]){
  const r=landingSequence({id,test,ids,slot});
  checkLanding(r);
  rows.push([id,test,ids,slot,r.outcome,r.impact,r.ready,r.done,r.damage,r.self,r.events.find(e=>e.prop)?.prop??null,r.heat,r.rate]);
 }
 return {columns:['id','test','ids','slot','outcome','impact','ready','bothReady','rivalLoss','diverLoss','break','heat','rate'],rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir='docs/evidence/rendered/landings';
 mkdirSync(dir,{recursive:true});
 const result=landingMatrix();
 writeFileSync(dir+'/matrix.json',JSON.stringify(result)+'\n');
 console.log(result.rows.length,'trials',result.rows.filter(r=>r[10]).length,'breaks');
}
