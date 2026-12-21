import {step} from '../src/simulation.js';
import {strikeWindows,strikeCaseKey} from './standing-strike-audit.mjs';
import next50 from './standing-strike-defense-cases.json' with {type:'json'};
import next24 from './standing-strike-defense-next24.json' with {type:'json'};
import batch4 from './standing-strike-defense-batch4.json' with {type:'json'};
export const standingDefenseBatches=Object.freeze({next50,next24,batch4});

export const defenseCases=Object.entries(standingDefenseBatches).flatMap(([batch,fixtures])=>
 Object.entries(fixtures).flatMap(([move,variants])=>
  Object.entries(variants).map(([kind,[seed,tick,slot,start,input,x,z,type,outcome]])=>
   ({batch,move,kind,seed,tick,slot,start,input,x,z,type,outcome}))));
export function selectDefenseCases(batch,kind){
 if(!Object.hasOwn(standingDefenseBatches,batch))throw new RangeError('Unknown defense batch: '+batch);
 if(kind&&!['guard','miss'].includes(kind))throw new RangeError('Unknown defense kind: '+kind);
 return defenseCases.filter(c=>c.batch===batch&&(!kind||c.kind===kind));
}
const baselineKey=c=>`${c.seed}:${strikeCaseKey(c)}:${c.tick}`;
export function defenseBaselines(cases=defenseCases){
 const unique=[...new Map(cases.map(c=>[baselineKey(c),c])).values()];
 // Collect independently when a move/seat pair has different seed or hit
 // ticks. strikeWindows keys only by move/seat within one batch.
 const groups=[];
 for(const c of unique){
  let g=groups.find(g=>!g.some(other=>strikeCaseKey(other)===strikeCaseKey(c)));
  if(!g)groups.push(g=[]);
  g.push(c);
 }
 const result=new Map();
 for(const g of groups){
  const w=strikeWindows(g);
  for(const c of g)result.set(baselineKey(c),w.get(strikeCaseKey(c)));
 }
 return result;
}
export const matchingStrike=(event,c)=>event.move===c.move&&event.attacker===c.slot&&event.defender===1-c.slot;
export function defenseWindow(c,baselines){
 const baseline=baselines.get(baselineKey(c)),original=baseline?.get(c.tick);
 const hit=original?.events.find(e=>e.t===c.tick&&matchingStrike(e,c)&&e.outcome==='hit');
 const from=baseline?.get(c.start);
 if(!hit||from?.players[c.slot].action!==c.move)
  throw new Error('Missing original clean hit or committed attack: '+c.move);
 const m=structuredClone(from),p=1-c.slot,instance=m.players[c.slot].actionInstance,first=m.tick;
 const frames=new Map([...baseline].filter(([t])=>t<=first));
 let record=null;
 for(;m.tick<c.tick+34&&!m.result;){
  const age=m.tick-first;
  const defend=c.input==='guard'?{guard:true}:c.input==='run'?{x:c.x,z:c.z,run:true}:
   age===0?{act:c.input,x:c.x,z:c.z}:{x:c.x,z:c.z,run:true};
  // Follow the already committed move; block any new attacks after the
  // outcome so recoil is not mixed with the next CPU action.
  if(record)step(m,{[p]:c.kind==='guard'?{guard:true}:{},[c.slot]:{}});
  else step(m,{[p]:defend});
  frames.set(m.tick,structuredClone(m));
  if(!record){
   record=m.events.find(e=>e.t===m.tick&&matchingStrike(e,c));
   if(record&&record.type!==c.type)throw new Error(c.move+' expected '+c.type+' but got '+record.type);
  }
  if(record && m.tick>=record.t+12)break;
  if(!record&&(m.players[c.slot].actionInstance!==instance||m.players[c.slot].action!==c.move))break;
 }
 if(!record||record.outcome!==c.outcome)
  throw Error('No exact '+c.kind+' result '+c.move+' ('+record?.outcome+')');
 return {frames,record,instance,hit,first,original};
}
