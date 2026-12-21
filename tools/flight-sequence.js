// tools/flight-sequence.js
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

export const routes={};
for(const [id,x,z] of [['skywheel_high_kick',0,-1],['orbit_sweep',0,1],['comet_high_elbow',-1,0],
 ['split_boot_kick',1,0],['roll_high_kick',1,-1],['butterfly_side_kick',1,1]])routes[id]={act:'fly',x,z,absolute:true};
for(const [act,ids] of [
 ['smack',['ridge_high_punch','canyon_hook','thunder_high_punch','hawk_hook']],
 ['kung',['stampede_kick','scythe_sweep','switchback_kick','skyline_high_kick']],
 ['headbutt',['rail_crossbody','switch_uppercut','falling_cross','sunset_high_punch']],
 ['fly',['overpass_high_kick','blue_ridge_kick','cascade_kick','comet_crescent']],
 ['fly',['faultline_kick','rockslide_cross','summit_high_kick','eclipse_hook']]
])ids.forEach((id,i)=>{routes[id]={act,run:true,jump:i>=2,x:i%2?0:1,z:i%2,special:ids[0]==='faultline_kick'}});
Object.assign(routes,{
 vault_high_cross:{jump:true,act:'punch'},comet_hook:{jump:true,act:'punch',z:1},
 switch_air_kick:{jump:true,act:'kick'},orbit_high_kick:{jump:true,act:'kick',z:1},
 meteor_high_punch:{run:true,jump:true,act:'punch',z:1},jetstream_kick:{run:true,jump:true,act:'kick',z:1},
 canyon_press:{run:true,jump:true,auto:true},runway_kick:{run:true,act:'kick',x:.36,range:1.97},
 pendulum_sweep:{run:true,act:'kick',z:1},spring_uppercut:{rise:true,act:'punch'},backspin_sweep:{rise:true,act:'kick'},
 flying_clinch:{jump:true,act:'grapple',x:1},rebound:{run:true,act:'punch',x:.36},jumping_knee:{run:true,act:'kick',x:.36},
 diving_forearm:{run:true,act:'punch',range:2,x:.36},running_uppercut:{run:true,act:'punch',x:.36,repeat:true},spear:{run:true,act:'grapple'}
});
export const finishes={quarry_spinebuster:[1,0],bell_cutter:[0,0],mill_whirl:[0,-1],switch_side_toss:[0,1]};
export const situations=['clean','guard','evade','worn','floor','parry'];
const round=n=>+n.toFixed(3);
export function flightSequence(id,{ids=['chad','dale'],slot=0,scenario='clean',finish='quarry_spinebuster',observe,
 route=routes[id],venue='dome',initial,range,delay=7,context}={}){
 const m=createMatch({mode:'singles',venue,ids,seed:17,movementTuning:movementV2Defaults,impactPolicy:surfaceImpactPolicy,
  spacing:'footwork-v3',directRoutes:'ring-v2',strikeFalls:true});
 const a=m.players[slot],b=m.players[1-slot],v=venues[venue],sign=slot?-1:1;
 const {run=false,jump=false,auto=false,act,absolute,special,rise}=route;
 const [x,z]=id==='flying_clinch'?finishes[finish]:[route.x||0,route.z||0];
 const gap=initial??(run?4:rise?1.1:jump?1.23:1.38),outside=scenario==='floor';
 for(const [f,s] of [[a,sign],[b,-sign]])Object.assign(f,{x:(outside?2.1:0)-s*gap/2,z:outside?v.z+1.35:0,angle:s*Math.PI/2,outside});
 if(special)a.hype=75;
 if(rise)Object.assign(a,{mode:'down',landed:true,duration:200,age:26});
 // The anti-repeat branch requires a previous clothesline on the local card.
 if(route.repeat)a.recentStrikes=['rebound'];
 if(scenario==='worn')Object.assign(b,{hp:45,poise:35,damageMap:{body:[.62,.62],head:[.62,.62],leg:[.62,.62],t:-30}});
 const start=b.hp,own=a.hp,events=[],wind=flightProfile(id)?.wind??Math.ceil(moves[id].anticipationDuration*60);
 let press=null,started=null,move=null,leap=null,takeoff=null,ready=null,recovered=null,contact=null,hit=null,where=null;
 let command=null,at=null,side=null,spend=0,heat=0,minRate=1;
 for(let t=1;t<=370;t++){
  const distance=Math.hypot(a.x-b.x,a.z-b.z);
  let edge={};
  if(!press){
   if(!leap&&run&&distance>(range??route.range??(auto?2.6:jump?2.1:1.47)))edge={run:true,x:sign};
   else if(jump&&!leap&&t>=5){
    leap=t;edge={act:'jump',run,x:run?sign:0};
    if(auto)press=t;
   }else if(jump?leap&&t===leap+delay:t>=7){
    press=t;edge={act,x:x*(absolute?1:sign),z:z*(id==='flying_clinch'?sign:1),run};
   }
  }
  const cmd=edge.act?localCombatCommand(m,a,b,{x:0,z:0,...edge},v,rushRoute,canCover,legalLocalSenton,context):edge;
  if(t===press){command=cmd.act;at=round(distance)}
  const aim=started+wind;
  const defense=started?(scenario==='guard'||scenario==='parry'&&t>=aim-3?{guard:true}:
   scenario==='evade'&&t===aim-4?{act:'dodge',z:1}:{}):{};
  step(m,{[slot]:cmd,[1-slot]:defense});
  if(press&&!started&&a.action){started=t;move=a.action;side=a.flight?.side??null;spend=(special?75:0)-a.hype}
  for(const e of m.events){
   if(e.t!==m.tick)continue;
   if(e.type==='takeoff')takeoff=t;
   if(e.outcome||e.aerialCatch||e.type==='throw'){
    events.push({t,type:e.type,id:e.move,result:e.outcome,loss:e.loss,zone:e.zone,side:e.side,flight:e.flight,
     reaction:b.reaction?.mode,parry:!!b.guardContact?.parry,mark:b.damageMap?.t===t,deck:!!e.deck,material:e.surfaceImpact?.material});
    contact??=t;
    if(e.outcome){hit=t;where=e.outcome}
    heat=Math.max(heat,crowdHeat(m.events.filter(ev=>ev.t===t),t));
   }
  }
  if(press){
   minRate=Math.min(minRate,slamRate(m,false));
   if(a.mode==='ready'&&started&&!ready)ready=t;
   if(b.mode==='ready'&&hit&&!recovered)recovered=t;
  }
  observe?.(m,a,b);
  if(m.result||ready&&recovered&&t>=Math.max(ready+12,hit+25))break;
 }
 return JSON.parse(JSON.stringify({id,ids,slot,scenario,act:act||'jump',command,move,at,press,started,leap,takeoff,side,spend,contact,hit,
  where,ready,recovered,damage:round(start-b.hp),self:round(own-a.hp),heat:round(heat),minRate:round(minRate),events}));
}
