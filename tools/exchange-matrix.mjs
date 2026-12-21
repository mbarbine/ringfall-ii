// tools/exchange-matrix.mjs
import {writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {moves} from '../src/league.js';
import {pairs} from './ground-matrix.mjs';
import {exchangeSequence,paths,counters} from './exchange-sequence.js';

const openers={punchKick:'ridge_high_punch',kickPunch:'stampede_kick',hookPunch:'canyon_hook',
 sweepPunch:'scythe_sweep',punchBrow:'ridge_high_punch',clothesline:'rebound',knee:'jumping_knee',
 forearm:'diving_forearm',longKick:'runway_kick',drive:'spear',interceptHand:'ridge_high_punch'};
const replies={return_high_cross:'Cross',corkscrew_uppercut:'Uppercut',check_hook:'Hook',shovel_hook:'Shovel',
 return_sweep_kick:'Sweep',wheel_kick:'Crescent',step_kick:'Boot',arm_drag:'Drag'};
export function checkExchange(r){
 const {id,def,slot,events,actions,press,reply,link,presses,ropes,done}=r;
 const [first,second]=events;
 assert.ok(done&&done>=(events.at(-1)?.t??r.brake),JSON.stringify(r));
 assert.equal(ropes.length,['clean','brake'].includes(def)?1:0);
 assert.equal(events.length,actions.length);
 if(def==='brake'){
  assert.equal(r.brake,ropes[0]+5);
  assert.equal(presses.length+actions.length+r.damage+r.self,0);
  return;
 }
 const counter=counters[id],chain=paths[id]?.chain;
 assert.equal(actions.length,chain||counter?2:1);
 assert.equal(presses.length,actions.length+(def==='weave'?1:0));
 assert.equal(actions[0].t,press);
 assert.equal(first.seat,slot);
 if(ropes.length)assert.ok(press>ropes[0]);
 if(['interceptFoot','retreat','cutAcross'].includes(id)){
  assert.equal(first.id,presses[0].command==='kung'?'stampede_kick':'runway_kick');
 }else assert.equal(first.id,openers[id]??'stampede_kick');
 for(const [i,e] of events.entries()){
  assert.equal(actions[i].id,e.id);
  assert.equal(actions[i].seat,e.seat);
  assert.ok(e.t>actions[i].t);
  if(e.result==='hit')assert.ok(e.loss>0&&e.mark);
  else if(e.type!=='block')assert.ok(e.loss===0&&!e.mark);
 }
 const result={parry:'block',guard:'block',weave:'evade',side:'short',retreat:'short'}[def]??'hit';
 assert.equal(first.result,result);
 if(result==='block')assert.equal(first.type,def==='parry'?'parry':'block');
 if(result!=='hit'&&def!=='guard')assert.equal(r.damage,0);
 if(!counter)assert.equal(r.self,0);
 if(chain){
  assert.ok(link>first.t);
  assert.equal(actions[1].t,link+1);
  assert.equal(second.seat,slot);
  assert.equal(second.type,chain==='kick'?'kick':'punch');
  assert.equal(second.result,'hit');
  if(chain==='headbutt')assert.equal(second.id,'headbutt');
 }
 if(counter){
  assert.ok(reply>first.t&&reply-first.t<=26);
  assert.equal(actions[1].t,reply);
  assert.equal(actions[1].catch,counter[0]==='slam');
  assert.equal(r.preview,replies[id]??moves[id].displayName);
  assert.equal(second.seat,1-slot);
  assert.equal(second.id,id);
  assert.equal(second.result,'hit');
  assert.ok(second.counter&&r.self>0);
  if(second.type==='throw')assert.ok(second.deck&&second.material==='canvas');
 }
}
export function variants(id){
 if(!counters[id])return [{}];
 return [{},{worn:true},...counters[id][0]==='slam'?[]:[{def:'weave'}]];
}
export function matrix(){
 const results={};
 for(const id of Object.keys({...paths,...counters})){
  const scenarios=results[id]={};
  for(const opts of variants(id))for(const ids of pairs)for(const slot of [0,1]){
   const r=exchangeSequence(id,{ids,slot,...opts});
   try{checkExchange(r)}catch(e){console.error(r);throw e}
   const key=opts.worn?'worn':r.def;
   const g=scenarios[key]??={runs:0,starts:0,hits:0,ropes:0,outcomes:{},reactions:{},recovery:[Infinity,0],heat:0,rate:1};
   g.runs++;g.starts+=r.actions.length;g.ropes+=r.ropes.length;
   const ticks=r.done-(r.events.at(-1)?.t??r.brake);
   g.recovery=[Math.min(ticks,g.recovery[0]),Math.max(ticks,g.recovery[1])];
   g.heat=Math.max(g.heat,r.heat);g.rate=Math.min(g.rate,r.minRate);
   for(const e of r.events){
    if(e.result==='hit')g.hits++;
    const name=e.id+'/'+e.result;
    g.outcomes[name]=(g.outcomes[name]??0)+1;
    const reaction=e.reaction??e.type;
    g.reactions[reaction]=(g.reactions[reaction]??0)+1;
   }
  }
 }
 return results;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir='docs/evidence/rendered/exchange';
 mkdirSync(dir,{recursive:true});
 const data=matrix();
 writeFileSync(dir+'/matrix.json',JSON.stringify(data,null,1)+'\n');
 console.log(Object.values(data).flatMap(Object.values).reduce((n,g)=>n+g.runs,0),'exchanges');
}
