// tools/landing-sequence.js
import {kineticPolicy} from '../src/kinetic-recovery.js';
import {equipmentPolicy} from '../src/held-combat.js';
// Only starting positions are staged. Use the visible shortcuts and ordinary
// defender inputs through recovery, including a counter before the impact tick.
import {createMatch,step,canCover} from '../src/simulation.js';
import {gripPolicy} from '../src/grip-policy.js';
import {arenaContextCalls} from '../src/arena-context-calls.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {rushRoute} from '../src/breakneck.js';
import {legalLocalSenton} from '../src/mat-exchange.js';
import {floorStrikePolicy} from '../src/strike-context.js';
import {surfaceImpactPolicy} from '../src/surface-impact.js';
import {movementV2Defaults} from '../src/kinetic-movement.js';
import {moves,venues} from '../src/league.js';
import {crowdHeat} from '../src/crowd.js';
import {slamRate} from '../src/wear.js';
import {calls} from './aerial-sequence.js';

const objects={
 chair:[1,1,6,2.6],rail:[-1,1,-3.6,4.5],pallet:[1,-1,1.2,-5.3],table:[1,1,6.15,.8]
};
export const landingCases=['clean','guard','evade','counter','concrete',...Object.keys(objects)];
export const scenes=Object.keys(calls).flatMap((id,i)=>[
 {id,test:'clean'},
 {id,test:'guard',slot:1},
 {id,test:'evade'},
 {id,test:'counter',slot:1},
 {id,test:Object.keys(objects)[i]},
 {id,test:'concrete',ids:['chelsea','wrecking_ball'],slot:i%2}
]).concat([
 {id:'frog_splash',test:'concrete',ids:['britt','wrecking_ball'],slot:0,focus:96,inspect:[94,95,96,97,98]},
 {id:'aerial_elbow',test:'concrete',ids:['atlas','chelsea'],slot:0,focus:66,inspect:[64,65,66,67,68]}
]);
export function landingSequence({id,test,ids=['chad','dale'],slot=0,observe,flip=false,traversal}){
 const venue='dome',v=venues[venue];
 // The simulator only accepts traversal alongside its equipment contract.
 const m=createMatch({ids,venue,...(traversal?{traversal,equipmentPolicy}:{}),kineticPolicy,seed:17,mode:'singles',spacing:'footwork-v3',directRoutes:'ring-v2',gripPolicy,
  movementTuning:movementV2Defaults,impactPolicy:surfaceImpactPolicy,strikeContact:floorStrikePolicy,strikeFalls:true});
 if(traversal && m.options.traversal!==traversal)throw Error('Landing policy was not applied '+traversal);
 const a=m.players[slot],b=m.players[1-slot];
 const [sx,sz,x,z]=objects[test]??[1,1,2.2,test==='concrete'?5.9:1.4];
 Object.assign(a,{x:sx*(v.x-.35),z:sz*(v.z-.35)});
 const close=id==='aerial_elbow'||id==='frog_splash';
 Object.assign(b,{x,z:close&&test==='table'?.2:z,outside:!!objects[test]||test==='concrete'});
 const launch=32,planned=launch+Math.ceil(moves[id].anticipationDuration*60);
 const start={x:b.x,z:b.z},events=[];
 let ready,done,flight,climb,choice,outcome,impact,heat,rate;
 const adapt=(f,p,edge,pressId)=>edge?.act?localCombatCommand(m,f,p,{...edge,pressId},v,rushRoute,canCover,legalLocalSenton):edge??{};
 for(let t=1;t<=320;t++){
  let cmd;
  if(t===1){
   climb=arenaContextCalls(m,a,b)?.find(c=>c?.name==='Climb corner');
   cmd=climb?.command;
  }
  if(t===launch){
   choice=arenaContextCalls(m,a,b,flip)?.find(c=>c?.command.act===calls[id]);
   cmd=choice?.command;
  }
  const counter=test==='counter'&&t===planned-14;
  const defense=counter?{act:'punch'}:test==='guard'&&t>=launch?{guard:true}:
   test==='evade'&&t>launch&&t<=planned?{run:true,x:-sx}:{};
  step(m,{[slot]:adapt(a,b,cmd,t===1?1:2),[1-slot]:adapt(b,a,defense,3)});
  if(t===launch)flight={id:a.action,press:a.actionPressId,instance:a.actionInstance,flip:!!a.spring?.flip};
  for(const e of m.events)if(e.t===t){
   const contact=e.contact;
   events.push({t,type:e.type,id:e.move??e.moveId,slot:e.slot,outcome:e.outcome,loss:e.loss,prop:e.prop,
    surface:e.surfaceImpact?.material??contact?.surface,attacker:e.attacker,defender:e.defender});
   if(e.outcome&&!impact){
    impact=t;outcome=e.attacker===b.slot?'counter':e.outcome;
    heat=crowdHeat(m.events.filter(x=>x.t===t),t);rate=slamRate(m,false);
   }
  }
  observe?.(m,a,b);
  if(t>launch&&a.mode==='ready')ready??=t;
  if(ready&&a.mode==='ready'&&b.mode==='ready')done??=t;
  if(done&&t>=done+4)break;
 }
 return {id,test,slot,ids,start,climb:climb?.name,choice:choice?.name,launch,planned,flight,impact,outcome,ready,done,
  events,heat,rate,self:+(100-a.hp).toFixed(3),damage:+(100-b.hp).toFixed(3)};
}
