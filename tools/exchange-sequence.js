// tools/exchange-sequence.js
import {createMatch,step,canCover} from '../src/simulation.js';
import {venues,moves} from '../src/league.js';
import {rushRoute} from '../src/breakneck.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {legalLocalSenton} from '../src/mat-exchange.js';
import {surfaceImpactPolicy} from '../src/surface-impact.js';
import {crowdHeat} from '../src/crowd.js';
import {slamRate} from '../src/wear.js';

import {movementV2Defaults} from '../src/kinetic-movement.js';
import {flightProfile} from '../src/breakaway.js';

import {parryAdvice} from '../src/controls.js';
import {returnOpen} from '../src/parry.js';

export const counters={
 return_high_cross:['punch'],corkscrew_uppercut:['punch',0,-1],check_hook:['punch',1],
 shovel_hook:['punch',0,1],return_sweep_kick:['kick'],wheel_kick:['kick',0,-1],
 step_kick:['kick',1],arm_drag:['grapple'],crater_spinebuster:['slam'],
 eagle_suplex:['slam',0,-1],tide_side_toss:['slam',-1]
};
export const paths={
 punchKick:{atk:'punch',chain:'kick'},kickPunch:{chain:'punch'},
 hookPunch:{atk:'punch',x:.707,z:.707,chain:'punch'},sweepPunch:{x:.707,z:.707,chain:'punch'},
 punchBrow:{atk:'punch',chain:'headbutt'},clothesline:{atk:'punch',x:.36},
 knee:{x:.36},forearm:{atk:'punch',x:.36,range:2},longKick:{x:.36,range:2},
 drive:{atk:'grapple'},brake:{def:'brake'},
 interceptHand:{def:'close',atk:'punch',range:2.25},interceptFoot:{def:'close',range:2.25},
 cutAcross:{def:'side',range:2},retreat:{def:'retreat',range:2},
 heldGuard:{def:'guard'},slip:{def:'weave'},parry:{def:'parry'}
};
const round=x=>+x.toFixed(3);
export function exchangeSequence(id,{ids=['chad','dale'],slot=0,delay=5,guardAt=3,
 route=paths[id]??{def:'parry'},def=route.def??'clean',worn=false,observe}={}){
 const m=createMatch({mode:'singles',venue:'dome',ids,seed:17,movementTuning:movementV2Defaults,
  impactPolicy:surfaceImpactPolicy,spacing:'footwork-v3',directRoutes:'ring-v2',strikeFalls:true});
 const a=m.players[slot],b=m.players[1-slot],v=venues.dome,sign=slot?-1:1;
 const {atk='kick',x=1,z=0,range=1.5,chain}=route;
 const rope=def==='clean'||def==='brake';
 Object.assign(a,{x:rope?-sign*(v.x-1.6):-sign*2.2,z:0,angle:sign*Math.PI/2});
 Object.assign(b,{x:rope?-sign*(v.x-4.55):sign*2.2,z:0,angle:-sign*Math.PI/2});
 if(worn)Object.assign(counters[id]?a:b,{hp:45,poise:35,damageMap:{body:[.62,.62],head:[.62,.62],leg:[.62,.62],t:-30}});
 const before=[a.hp,b.hp],events=[],presses=[],actions=[],ropes=[];
 const cmd=(f,p,e)=>e.act?localCombatCommand(m,f,p,{x:0,z:0,...e},v,rushRoute,canCover,legalLocalSenton):e;
 let press,rebound,aim,reply,link,done,preview,brake,heat=0,rate=1;
 for(let t=1;t<=400;t++){
  const d=Math.hypot(a.x-b.x,a.z-b.z);
  let u={};
  if(rope&&!rebound)u={run:true,x:-sign};
  else if(def==='brake'){
   if(t>=rebound+5)u={guard:true};
  }else if(!press){
   if(d>range)u={run:true,x:sign};
   else {press=t;u={run:true,x:sign*x,z,act:atk}}
  }else if(chain&&!link&&a.action&&a.age===a.duration-5){
   link=t;u={act:chain};
  }
  let w={};
  if(def==='guard'&&press || def==='parry'&&aim&&t>=aim-guardAt&&!b.guardContact)w={guard:true};
  if(def==='weave'&&t===aim-4)w={act:'dodge',z:1};
  if(def==='close'&&d<=3.1&&!a.hit)w={x:-sign};
  if((def==='side'||def==='retreat')&&d<=(def==='retreat'?2.18:2.65)&&!a.hit&&(!press||t<=aim))
   w=def==='side'?{z:1,run:true}:{x:sign,run:true};
  if(counters[id]&&!reply&&b.guardContact&&t-b.guardContact.t>=delay&&returnOpen(m,b,a)){
   const [act,cx=0,cz=0]=counters[id];
   // Aim the boot toward the incoming runner. Paid catches use fixed world axes.
   w={act,x:id==='step_kick'?-sign:cx,z:cz};
   const tip=parryAdvice(m,b,{},true,w);
   preview=tip?.[act]??(act==='grapple'&&tip?.drag?'Drag':null);
   reply=t;
  }
  const prevA=a.action,prevB=b.action,left=cmd(a,b,u),right=cmd(b,a,w);
  for(const [p,edge,sent] of [[a,u,left],[b,w,right]])if(edge.act)
   presses.push({t,seat:p.slot,act:edge.act,command:sent.act,gap:round(d),x:sent.x,z:sent.z});
  step(m,{[slot]:left,[1-slot]:right});
  if(t===press)aim=t+(flightProfile(a.action)?.wind??Math.ceil(moves[a.action]?.anticipationDuration*60));
  if(def==='brake'&&u.guard&&!a.launch)brake??=t;
  for(const [p,was] of [[a,prevA],[b,prevB]])if(p.action&&was!==p.action&&p.mode!=='thrown')
   actions.push({t,seat:p.slot,id:p.action,returning:p.returning||false,catch:!!p.aerialCatch});
  for(const e of m.events){
   if(e.t!==t)continue;
   if(e.contact?.kind==='rebound'){rebound??=t;ropes.push(t)}
   if(!e.outcome)continue;
   const victim=m.players[e.defender];
   events.push({t,id:e.move,seat:e.attacker,type:e.type,result:e.outcome,loss:e.loss,zone:e.zone,side:e.side,
    reaction:victim?.reaction?.t===t?victim.reaction.mode:e.balance,mark:victim?.damageMap?.t===t,
    counter:!!e.counter,deck:!!e.deck,material:e.surfaceImpact?.material});
  }
  heat=Math.max(heat,crowdHeat(m.events,t));
  rate=Math.min(rate,slamRate(m,false));
  observe?.(m,a,b);
  if(a.mode==='ready'&&b.mode==='ready'&&(brake||events.length))done??=t;
  else done=null;
  if(done&&t-done>=16||m.result)break;
 }
 return JSON.parse(JSON.stringify({id,ids,slot,def,worn,ropes,press,link,reply,preview,brake,done,actions,presses,events,
  heat:round(heat),minRate:round(rate),self:round(before[0]-a.hp),damage:round(before[1]-b.hp)}));
}
