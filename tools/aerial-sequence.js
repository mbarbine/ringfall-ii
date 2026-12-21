// tools/aerial-sequence.js
import {createMatch,step,canCover} from '../src/simulation.js';
import {venues,moves} from '../src/league.js';
import {rushRoute} from '../src/breakneck.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {legalLocalSenton} from '../src/mat-exchange.js';
import {surfaceImpactPolicy} from '../src/surface-impact.js';
import {crowdHeat} from '../src/crowd.js';
import {slamRate} from '../src/wear.js';

export const calls={aerial:'jump',aerial_kick:'kick',aerial_elbow:'punch',frog_splash:'grapple'};
export const aliases={aerial_kick:'kung',aerial_elbow:'smack',frog_splash:'fly'};
export const situations=['standing','down','guard','evade','worn','floor'];

// All setup is before the first input. Both wrestlers advance on the same clock.
export function aerialSequence(id,{ids=['chad','dale'],slot=0,venue='dome',sx=1,sz=1,scenario='standing',act=calls[id],observe,launch=32}={}){
 const m=createMatch({mode:'singles',venue,ids,seed:17,impactPolicy:surfaceImpactPolicy,spacing:'footwork-v3',directRoutes:'ring-v2'});
 const a=m.players[slot],b=m.players[1-slot],v=venues[venue];
 const floor=scenario==='floor',contest=scenario==='contest',cancel=scenario==='descent';
 Object.assign(a,{x:sx*(v.x-.35),z:sz*(v.z-.35)});
 Object.assign(b,{x:sx*2.2,z:sz*(floor?v.z+1.65:1.4),outside:floor});
 if(contest)Object.assign(b,{x:a.x-sx*.78,z:a.z-sz*.78});
 if(scenario==='down')Object.assign(b,{mode:'down',landed:true,age:30,duration:300,angle:Math.atan2(sx,sz)});
 if(scenario==='worn')Object.assign(b,{hp:45,poise:42,damageMap:{body:[.62,.62],t:-30}});
 const start=b.hp,own=a.hp,events=[],wind=Math.ceil(moves[id].anticipationDuration*60);
 let perched=false,takeoff=null,move=null,ready=null,recovered=null,landing=null,safe=null,hit=null,where=null,rate=1,heat=0,peak=0;
 for(let t=1;t<=340;t++){
  const edge=t===1?{act:'corner'}:t===launch&&!contest?{act:cancel?'action':act}:{};
  if(t===launch&&scenario==='twist')Object.assign(edge,{x:sx,z:sz});
  const cmd=edge.act?localCombatCommand(m,a,b,{x:0,z:0,...edge},v,rushRoute,canCover,legalLocalSenton):{};
  const defense=contest&&t===14?{act:'grapple'}:scenario==='guard'&&t>launch?{guard:true}:scenario==='evade'&&t>launch?{x:-sx,run:true}:{};
  step(m,{[slot]:cmd,[1-slot]:defense});
  if(t===1)perched=a.mode==='perched';
  if(t===launch)move=a.action;
  for(const e of m.events){
   if(e.t!==m.tick)continue;
   if(e.type==='takeoff')takeoff=t;
   if(e.outcome||e.contact?.kind==='aerial'||e.type==='perch-takedown'){
    events.push({t,type:e.type,id:e.move,result:e.outcome,loss:e.loss,slot:e.slot,attacker:e.attacker,defender:e.defender,target:e.target,zone:e.zone,
      mark:b.damageMap?.t===t,deck:!!e.deck,material:e.surfaceImpact?.material});
    if(e.outcome){hit=t;where=e.outcome}
    if(e.contact?.kind==='aerial'){
     landing=t;
     if(e.type==='dive-miss')safe=Math.hypot(e.contact.x-a.x,e.contact.z-a.z)<1e-6;
    }
    if(e.type==='perch-takedown')landing=t;
   }
  }
  if(hit===t){rate=slamRate(m,false);heat=crowdHeat(m.events.filter(e=>e.t===t),t)}
  if(t>=launch){
   if(a.mode==='ready'&&!ready)ready=t;
   if(b.mode==='ready'&&(hit||contest||cancel)&&!recovered)recovered=t;
   peak=Math.max(peak,1-slamRate(m,false));
  }
  observe?.(m,a,b);
  if(m.result||ready&&recovered&&t>=Math.max(ready+18,launch+wind+16))break;
 }
 return {id,ids,slot,venue,sx,sz,scenario,act,perched,takeoff,move,hit,landing,safe,where,ready,recovered,
  damage:+(start-b.hp).toFixed(3),self:+(own-a.hp).toFixed(3),heat,rate,minRate:+(1-peak).toFixed(3),events};
}
