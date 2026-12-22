// tools/ground-sequence.js
import {localCombatCommand} from '../src/local-combat-context.js';
import {rushRoute} from '../src/breakneck.js';
import {damageFactor} from '../src/endurance.js';
import {venues} from '../src/league.js';
import {createMatch,canCover,step,stepOpenRulesExhibition,enableOpenRulesExhibition} from '../src/simulation.js';
import {actions,matTargets,legalLocalSenton} from '../src/mat-exchange.js';
import {groundStrikePolicy,groundStrikes} from '../src/ground-strikes.js';
import {groundMoves} from '../src/ground-move-catalog.js';
import {surfaceImpactPolicy} from '../src/surface-impact.js';
import {crowdHeat} from '../src/crowd.js';
import {slamRate} from '../src/wear.js';

export const routes={
 ground:{act:'throw',x:1},ground_punch:{act:'throw'},ground_head_bop:{act:'throw',z:-1},
 standing_stomp:{act:'slam'},knee_drop:{act:'slam',z:1},seated_kick:{act:'slam',z:-1},
 rolling_elbow:{act:'slam',x:-1},senton:{act:'fly'},elbow_drop:{act:'punch'},
 leg_drop:{act:'kick'},head_plunge:{act:'kick',guard:true},mount:{act:'punch',guard:true},
 leg_drag:{act:'drag'},hair_drag:{act:'grapple'},pull_out:{act:'grapple'}
};

export function groundSequence(id,{slot=0,ids=['chad','dale'],scenario='clean',observe,venue='dome',side=1}={}){
 const legs=id==='leg_drag';
 const def=actions[id],pull=id==='pull_out',drag=id==='hair_drag',mount=id==='mount';
 const open=Object.hasOwn(groundMoves,id)||scenario==='freestyle';
 const m=createMatch({mode:'singles',...(legs?{ringside:'ringside-v1'}:{}),groundStrikes:groundStrikePolicy,venue,ids,seed:17,impactPolicy:surfaceImpactPolicy,spacing:'footwork-v3',directRoutes:'ring-v2'});
 if(open)enableOpenRulesExhibition(m);
 const a=m.players[slot],b=m.players[1-slot];
 if(scenario==='worn')Object.assign(b,{hp:45,poise:42,damageMap:{body:[.62,.62],t:-30}});
 const startHP=b.hp;
 // The table intersects a centered pull from the right apron. Shift along
 // the apron for the clear run and keep the original lane as a negative case.
 const lane=pull&&side<0&&scenario!=='table'?-2:0;
 const floor=scenario==='ringside';
 Object.assign(b,{x:pull?-5.43*side:0,z:floor?-6.38:lane,outside:floor,angle:pull?-side*Math.PI/2:floor?Math.PI:0,mode:'down',age:30,duration:300,landed:true,stamina:100});
 const body=matTargets(b).body;
 Object.assign(a,{x:pull?-6.18*side:side*1.16,z:pull?lane:body.z,angle:side*-Math.PI/2,outside:pull||floor,stamina:100});
 if(legs){
  const outside=venues[venue].ring;
  Object.assign(b,{x:0,z:outside?5.04:0,outside,angle:side*Math.PI/2});
  Object.assign(a,{x:side*.92,z:b.z,angle:-side*Math.PI/2,outside});
 }
 const events=[],contact=pull?def.end-9:def.contact;
 let started=false,ready=null,recovered=null,release=null;
 const follow={28:'punch',43:'kick',58:'smack',73:'slam',96:'headbutt',122:'dodge'};
 const chain=mount&&['combo','bridge','body'].includes(scenario);
 for(let t=0;t<=320;t++){
  const cmd=t===0?{...routes[id],...(scenario==='rise'?{guard:true}:{})}:{},defense={};
  if(scenario==='guard'&&t===contact)defense.guard=true;
  if(scenario==='escape'&&t===(groundStrikes[id]?Math.min(12,contact-6):12))defense.act='dodge';
  if((scenario==='lastRoll'&&t===contact-6)||(scenario==='lateRoll'&&t===contact-5))defense.act='kick';
  if(chain&&[3,5,7].includes(t))cmd.act=(scenario==='body'?['kick','punch','kick']:['punch','kick','punch'])[(t-3)/2];
  if(scenario==='bridge'&&t===45)defense.guard=true;
  if(scenario==='bridge'&&t===46)defense.act='kick';
  if(scenario==='freestyle'&&follow[t])cmd.act=follow[t];
  if(scenario==='rise'&&t===def.end+1)cmd.act='slam';
  const command=cmd.act?localCombatCommand(m,a,b,{x:0,z:0,...cmd},venues[venue],rushRoute,canCover,legalLocalSenton):cmd;
  const before=b.hp;
  (open?stepOpenRulesExhibition:step)(m,{[slot]:command,[1-slot]:defense});
  if(t===0)started=a.action===id&&a.mode==='mat';
  for(const e of m.events)if(e.t===m.tick&&(e.outcome||['grip','escape','reversal','switch'].includes(e.type))){
   // Throws book canvas damage separately after resolving the strike.
   const mark=e.type==='throw'&&m.marks?.find(mark=>mark.t===m.tick);
   const canvas=mark?.floor==='canvas'&&e.surfaceImpact?.material==='canvas'
    ?Math.round(mark.force)*damageFactor(m,{...b,hp:before-e.loss}):undefined;
   events.push({canvas,t:m.tick,id:e.move,type:e.type,outcome:e.outcome,zone:e.zone,loss:e.loss,heat:crowdHeat([e],m.tick),rate:slamRate(m,false),
    surface:e.surfaceImpact?.material,deck:!!e.deck,marked:b.damageMap?.t===m.tick,finish:!!e.mountFinish});
  }
  if(!a.matPlay&&release===null)release=m.tick;
  if(a.mode==='ready'&&ready===null)ready=m.tick;
  if(b.mode==='ready'&&recovered===null)recovered=m.tick;
  observe?.(m,a,b);
  if(!started||m.result||ready&&recovered)break;
 }
 return {id,ids,slot,scenario,side,started,release,ready,recovered,events,damage:+(startHP-b.hp).toFixed(3),outside:b.outside};
}
