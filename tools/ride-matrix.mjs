// tools/ride-matrix.mjs
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {pairs} from './ground-matrix.mjs';
import {rideSequence,rideScenes} from './ride-sequence.js';

export function qualifyRide(i,r){
 const {events,pressure,done,owner,target,ids,slot}=r;
 const hits=events.filter(e=>e.move?.startsWith('mat_'));
 const shots=['hand','mat_body_hook','mat_smack','mat_elbow','mat_headbutt'];
 const paths=[shots,shots,['mat_elbow'],['mat_elbow'],[],['hand'],[],['mat_elbow'],[],
  ['mat_body_hook','hand','mat_body_hook'],['hand','mat_body_hook','mat_elbow','mat_headbutt'],['mat_body_hook']];
 const keys=[34,47,60,77,100];
 const ticks=[keys,keys,[93],[93],[],[34],[],[38],[],[33,46,59],[34,47,64,87],[33]];
 const blocked=[1,3,5,11].includes(i);
 assert.ok(done>events.at(-1).tick);
 assert.equal(events[1].move,'mount');
 assert.equal(events[1].outcome,'hit');
 assert.deepEqual(hits.map(e=>/^mat_(left|right)$/.test(e.move)?'hand':e.move),paths[i]);
 assert.deepEqual(hits.map(e=>e.tick),ticks[i]);
 assert.ok(hits.every(e=>e.outcome===(blocked?'block':'hit')&&(blocked?e.loss===0:e.loss>0)));
 assert.equal(owner.filter(e=>e.status==='started'&&e.move?.startsWith('mat_')).length,hits.length);
 const opts=rideScenes[i][1];
 for(const [list,input] of [[owner,opts.commands],[target,opts.defend??{}]]){
  for(const [t,key] of Object.entries(input)){
   if(typeof key!=='string'&&!key.act)continue;
   assert.equal(list.filter(p=>p.pressId===+t&&p.status!=='queued').length,1);
  }
 }
 assert.deepEqual(pressure.map(e=>[e.tick,e.load]),i===2?[[46,2],[64,4]]:i===3?[[46,1],[64,2]]:[]);
 if(i===4||i===5){
  const reverse=i===5;
  assert.equal(owner.at(-1).reason,reverse?'reversed':'escaped');
  assert.equal(events.at(-1).type,reverse?'reversal':'escape');
  assert.equal(target.at(-1).status,'started');
 }
 if(i===6||i===8)assert.ok(owner.some(e=>e.status==='canceled'&&e.pressId===28));
 if(i===7)assert.equal(target.at(-1).reason,'timing');
 if(i===10)assert.deepEqual(owner.filter(e=>e.reason==='recovery').map(e=>e.pressId),[37,50,71]);
 if(i===11)assert.equal(owner.filter(e=>e.status==='canceled').length,2);
 return {i,ids,slot,done,contacts:hits.map(e=>e.move),blocked,loss:r.targetLoss};
}
export function rides(){
 const rows=[];
 for(const ids of pairs)for(const slot of [0,1]){
  for(const [i,[,opts]] of rideScenes.entries()){
   const r=rideSequence({...opts,ids,slot});
   try{rows.push(qualifyRide(i,r))}catch(e){console.error(JSON.stringify(r));throw e}
  }
 }
 return rows;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const rows=rides();
 writeFileSync('docs/evidence/rendered/ride/matrix.json',JSON.stringify(rows)+'\n');
 console.log(rows.length,'verified');
}
