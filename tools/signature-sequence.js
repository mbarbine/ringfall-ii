// tools/signature-sequence.js
import {createMatch,step,canCover} from '../src/simulation.js';
import {kineticPolicy} from '../src/kinetic-recovery.js';
import {gripPolicy} from '../src/grip-policy.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {contextualChoice} from '../src/context-command.js';
import {rushRoute} from '../src/breakneck.js';
import {legalLocalSenton} from '../src/mat-exchange.js';
import {floorStrikePolicy} from '../src/strike-context.js';
import {surfaceImpactPolicy} from '../src/surface-impact.js';
import {movementV2Defaults} from '../src/kinetic-movement.js';
import {fighters,venues} from '../src/league.js';
import {crowdHeat} from '../src/crowd.js';
import {slamRate} from '../src/wear.js';

export const owners=Object.keys(fighters);
export const targets=owner=>[owner==='chelsea'?'gil':'chelsea',owner==='wrecking_ball'?'atlas':'wrecking_ball'];
export const tests=['standing','front','rear','guard','evade','reverse','interrupt','floor','opposite','pursuit','short','spent','range'];
export function signatureSequence({owner,target,slot=0,test='standing',observe,counterAge=7}){
 const id='signature_'+owner,ids=[owner,target],venue='dome';
 if(slot)ids.reverse();
 const m=createMatch({ids,venue,kineticPolicy,seed:17,mode:'singles',spacing:'footwork-v3',directRoutes:'ring-v2',gripPolicy,
  movementTuning:movementV2Defaults,impactPolicy:surfaceImpactPolicy,strikeContact:floorStrikePolicy,strikeFalls:true});
 const a=m.players[slot],b=m.players[1-slot],sign=(slot?-1:1)*(test==='opposite'?-1:1),floor=['floor','opposite'].includes(test);
 for(const f of m.players)Object.assign(f,{x:(f===a?-.5:.5)*sign*(test==='range'?2.35:1),z:floor?6:0,outside:floor,angle:(f===a?1:-1)*sign*Math.PI/2});
 a.hype=test==='short'?74:75;
 if(test==='spent')a.stamina=0;
 const grip=['front','rear'].includes(test),launch=grip?30:1;
 const adapt=(f,p,cmd,t)=>cmd?.act?localCombatCommand(m,f,p,{...cmd,pressId:t},venues[venue],rushRoute,canCover,legalLocalSenton):cmd;
 let start,lift,impact,ready,done,heat,rate,choice,outcome;
 const events=[];
 for(let t=1;t<=320;t++){
  const cmd=t===launch||test==='pursuit'&&t===12?{act:'action'}:grip&&t===1?{act:'grapple'}:test==='rear'&&t===25?{act:'dodge'}:{};
  if(t===launch)choice=contextualChoice(m,a,b,cmd).word;
  const defense=test==='guard'?{guard:true}:test==='evade'&&t<=55?{x:sign,run:true}:
   test==='reverse'&&b.mode==='thrown'&&b.age===counterAge?{act:'grapple'}:test==='interrupt'&&t===8?{act:'punch'}:{};
  step(m,{[slot]:adapt(a,b,cmd,t),[1-slot]:adapt(b,a,defense,t)});
  // Only the established tie is exhausted. The actual pickup has to succeed first.
  if(t===1&&grip)a.stamina=0;
  if(!start&&a.action===id)start={t,mode:a.mode,press:a.actionPressId,instance:a.actionInstance,stamina:a.stamina,hype:a.hype};
  if(!lift&&a.mode==='throw')lift={t,id:a.action,rear:!!a.rear,duration:a.duration};
  for(const e of m.events)if(e.t===t){
   events.push({t,type:e.type,id:e.move??e.moveId,attacker:e.attacker,defender:e.defender,outcome:e.outcome,loss:e.loss,
    surface:e.surfaceImpact?.material,prop:e.prop});
   if(!impact&&(e.outcome||e.type==='reversal')){
    impact=t;outcome=e.type==='reversal'?'reverse':e.attacker===b.slot?'interrupt':e.outcome;
    heat=crowdHeat(m.events.filter(x=>x.t===t),t);rate=slamRate(m,false);
   }
  }
  observe?.(m,a,b);
  if(t>launch&&a.mode==='ready')ready??=t;
  if(ready&&a.mode==='ready'&&b.mode==='ready')done??=t;
  if(done&&t>=done+4)break;
 }
 return {id,ids,slot,test,choice,launch,start,lift,impact,ready,done,outcome,heat,rate,events,self:+(100-a.hp).toFixed(3),damage:+(100-b.hp).toFixed(3)};
}

export const scenes=[
 ...owners.map((owner,i)=>({owner,target:targets(owner)[owner==='wrecking_ball'||owner==='atlas'?0:1],slot:i%2,test:'standing'})),
 ...['front','rear','guard','evade','reverse','interrupt','floor'].map((test,i)=>({
  owner:['sonny','atlas','thomas','vex','chelsea','john','dale'][i],
  target:i===1?'chelsea':'wrecking_ball',slot:i%2,test
 })),
 {owner:"dale",target:"wrecking_ball",slot:1,test:"floor"},
 {owner:"holly_claw",target:"wrecking_ball",slot:0,test:"pursuit"},
 // Revisit the tightest separations, largest steps and support error in the rig sweep.
 {owner:'john',target:'wrecking_ball',slot:1,test:'reverse',focus:60,inspect:[51,52,59,60,61,62,63,64,65,66,67,68]},
 {owner:'vex',target:'wrecking_ball',slot:1,test:'front',focus:61,inspect:[53,54,55,56,60,61,62,63]},
 {owner:'dale',target:'wrecking_ball',slot:0,test:'front',focus:55,inspect:[53,54,55,56,57]},
 {owner:'vex',target:'chelsea',slot:0,test:'rear',focus:66,inspect:[64,65,66,67,68]}
];
