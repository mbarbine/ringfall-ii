// tools/flight-matrix.mjs
import assert from 'node:assert/strict';
import {writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {pairs} from './ground-matrix.mjs';
import {flightSequence,routes,finishes,situations} from './flight-sequence.js';

export function checkFlight(r,finish='quarry_spinebuster'){
 const {id,move,scenario,events,where,started,press,hit,ready,recovered,damage,self}=r;
 const hitExpected=['clean','floor','worn'].includes(scenario);
 const caught=id==='flying_clinch'&&hitExpected;
 assert.equal(move,id);
 assert.equal(started,press+(id==='canyon_press'?16:0));
 assert.ok(ready>=hit&&hit>started&&recovered>=hit);
 assert.equal(events.filter(e=>e.result).length,1);
 assert.equal(events.length,caught?2:1);
 if(caught)assert.equal(events[0].type,'lift');
 assert.equal(events.at(-1).id,caught?finish:id);
 assert.equal(r.spend,routes[id].special?75:0);
 assert.equal(self,0);
 if(hitExpected){
  assert.equal(where,'hit');
  assert.ok(damage>0&&events.at(-1).mark);
 }else{
  assert.ok(!events.at(-1).mark&&r.minRate===1);
  if(scenario==='evade'){
   assert.ok(['evade','short','miss'].includes(where));
   assert.equal(damage,0);
  }else{
   assert.equal(where,'block');
   if(id==='flying_clinch')assert.equal(damage,0);
  }
 }
}
export function variants(id){
 const route=routes[id];
 const list=situations.map(scenario=>[scenario,{scenario}]);
 if(id==='flying_clinch')for(const finish of Object.keys(finishes).slice(1))list.push([finish,{finish}]);
 if(['smack','kung'].includes(route.act)){
  const act=route.act==='kung'?'kick':'punch',x=route.z?Math.SQRT1_2:1;
  list.push(['assisted',{route:{...route,act,x,z:route.z?x:0}}]);
 }
 if(route.jump&&!route.run&&id!=='flying_clinch'){
  list.push(['early',{delay:2}],['late',{delay:24}]);
 }
 return list;
}
export function flightMatrix(){
 const matrix={};
 let errors=0,total=0;
 for(const id of Object.keys(routes)){
  const cases=matrix[id]={};
  for(const [name,opts] of variants(id)){
   const group=cases[name]={attempts:0,started:0,hits:0,recovered:0,marked:0,parries:0,deck:0,
    outcomes:{},reactions:{},loss:[Infinity,-Infinity],ticks:[Infinity,-Infinity],failures:[]};
   for(const ids of pairs)for(const slot of [0,1]){
    const r=flightSequence(id,{ids,slot,...opts});
    const event=r.events.at(-1),reaction=event?.reaction??event?.type??'none';
    total++;group.attempts++;
    if(r.move===id)group.started++;
    if(r.where==='hit')group.hits++;
    if(r.ready&&r.recovered)group.recovered++;
    if(event?.mark)group.marked++;
    if(event?.parry)group.parries++;
    if(event?.deck)group.deck++;
    const key=r.where??'none';
    group.outcomes[key]=(group.outcomes[key]??0)+1;
    group.reactions[reaction]=(group.reactions[reaction]??0)+1;
    for(const [field,n] of [['loss',r.damage],['ticks',r.ready-r.press]]){
     group[field][0]=Math.min(group[field][0],n);group[field][1]=Math.max(group[field][1],n);
    }
    try{checkFlight(r,opts.finish)}catch(e){
     errors++;
     group.failures.push({ids,slot,actual:r.move,result:r.where,reason:e.message.slice(0,130)});
     if(group.failures.length===1)console.log(id,name,ids,slot,r.move,r.where,r.ready,r.recovered,e.message.slice(0,85));
    }
   }
  }
 }
 const dir='docs/evidence/rendered/flight';
 mkdirSync(dir,{recursive:true});
 writeFileSync(dir+'/matrix.json',JSON.stringify(matrix)+'\n');
 console.log({total,errors});
 assert.equal(errors,0);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)flightMatrix();
