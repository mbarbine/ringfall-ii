// tools/ringside-routes.mjs
// Arrange opening positions only. The card creates every piece and live
// input owns acquisition, holds, launch, collision, recovery and refusal.
import {createMatch,step,canCover} from '../src/simulation.js';
import {ringsidePolicy,sections,gearFamily} from '../src/ringside-kit.js';
import {guardPolicy} from '../src/guard-response.js';
import {kineticPolicy} from '../src/kinetic-recovery.js';
import {floorStrikePolicy} from '../src/strike-context.js';
import {gripPolicy} from '../src/grip-policy.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {venues} from '../src/league.js';
import {rushRoute} from '../src/breakneck.js';
import {legalLocalSenton} from '../src/mat-exchange.js';
import {equipment} from '../src/environment.js';

export const pieces=['chair','bin',...Object.keys(sections)];
export const surfaces=['chair','bin','ladder','door','case','pallet','rail','table','steps','speakerLeft'];
export const grapples=['leg_drag','clutch','slam'];
const attacks={sweep:{act:'punch'},overhead:{act:'punch',guard:true},thrust:{act:'headbutt'},hurl:{act:'throw'}};
export function opening(kind,verb,seat=0,{angle,distance,spacing,ids=['chad','dale'],policy=ringsidePolicy,options={}}={}){
  const held=!!attacks[verb],grip=!kind&&grapples.includes(verb);
  const venue=kind==='steps'||grip&&verb!=='leg_drag'?'dome':'yard';
  const m=createMatch({mode:'singles',ids:seat?[...ids].reverse():ids,venue,seed:17,spacing:'footwork-v3',
    directRoutes:'ring-v2',strikeFalls:true,guardPolicy,kineticPolicy,strikeContact:floorStrikePolicy,gripPolicy,ringside:policy,...options});
  const a=m.players[seat],b=m.players[1-seat];
  const prop=()=>kind==='table'?m.table:m.objects.find(o=>o.kind===kind);
  const base=gearFamily(kind)?.replace(/(Left|Right)$/,'');
  const id=grip?verb:'env_'+base+'_'+verb;
  const o=grip?{x:1,z:0}:prop();
  const yaw=angle??(grip?Math.PI/2:kind==='steps'||kind==='table'||o.z< -1?Math.PI:0);
  const gap=spacing??(held?1.28:1);
  const d=distance??(grip?1:held?.5:verb==='crash'?1.7:verb==='drop'?1.5:
    1+(kind==='table'?.866:equipment[kind].portable?.72:equipment[kind].rz+.15));
  for(const [f,l] of [[a,d],[b,d-gap]])Object.assign(f,{x:o.x-l*Math.sin(yaw),z:o.z-l*Math.cos(yaw),
    outside:!!o.outside,angle:f===a?yaw:yaw+Math.PI});
  if(verb==='leg_drag')Object.assign(b,{mode:'down',age:30,duration:190,landed:true});
  return {kind,verb,id,m,a,b,prop};
}

export function route(kind,verb,seat=0,settings={}){
  const {aim,defense,observe}=settings;
  const {id,m,a,b,prop}=opening(kind,verb,seat,settings);
  const venue=m.options.venue,held=!!attacks[verb],grip=!kind;
  const hp=b.hp,origin={x:b.x,z:b.z};
  const tick=(cmd={})=>{
    const edge=localCombatCommand(m,a,b,{x:0,z:0,...cmd},venues[venue],rushRoute,canCover,legalLocalSenton);
    step(m,{[seat]:edge,[1-seat]:defense?.(m,a,b)??{}});
    observe?.(m,a,b,prop());
  };
  const wait=n=>{for(let i=0;i<n;i++)tick()};
  if(held){
    tick({act:'prop'});wait(20);tick({...attacks[verb],...aim});
  }else if(!grip&&verb==='slam')tick({act:'kick',x:1});
  else if(verb==='leap')tick({act:'fly',x:1});
  else if(verb==='leg_drag')tick({act:'drag'});
  else {
    tick({act:'grapple'});
    if(verb==='crash'){wait(2);tick({act:'prop'});wait(28);tick({act:'punch'});}
    else {
      wait(24);
      if(verb==='clutch'){tick({act:'dodge'});wait(28);}
      tick({act:verb==='drop'?'throw':'slam',guard:true});
      if(verb==='clutch')for(let i=0;i<125&&m.lock;i++)tick([22,64].includes(m.lock.age)?{act:'action'}:{});
    }
  }
  wait(150);
  return {id,kind,verb,m,a,b,hp,origin,prop:prop(),events:m.events.filter(e=>(e.moveId??e.move)===id)};
}

export const routes=[
  ...grapples.map(id=>[null,id]),
  ...surfaces.flatMap(kind=>['slam','drop','leap','crash'].map(verb=>[kind,verb])),
  ...pieces.flatMap(kind=>Object.keys(attacks).map(verb=>[kind,verb]))
];

const heldPaths={sweep:'Gear > Punch',overhead:'Gear > Guard + Punch',thrust:'Gear > Headbutt',hurl:'Gear > Throw'};
export function describe(kind,verb){
  if(!kind)return {slam:'Grab > Guard + Slam',leg_drag:'Drag at boots on open floor',
    clutch:'Grab > Dodge > Guard + Slam > Action on both beats'}[verb];
  return heldPaths[verb]??{slam:'Right + Kick into fixture',leap:'Right + Fly into fixture',
    drop:'Grab > Guard + Throw onto fixture',crash:'Grab > Gear > Punch onto fixture'}[verb];
}

// One checked row per ID, including contact tick in both seat orders.
// A reach, acquisition, lift, release or unresolved hold is not contact.
export function resolution(run){
  const type=!run.kind?{leg_drag:'grip',slam:'throw',clutch:'squeeze'}[run.verb]:
    attacks[run.verb]?'gear-hit':['drop','crash'].includes(run.verb)?'break':'scenery-hit';
  return run.events.filter(e=>e.type===type && e.slot===run.a.slot && e.target===run.b.slot &&
    (!['throw','squeeze','gear-hit'].includes(type)||e.outcome==='hit'));
}

export function ledger(){
  const lines=['id,venue,piece,command,result,initiatingMove,seat1Tick,seat2Tick'];
  for(const [kind,verb] of routes){
    const pair=[0,1].map(seat=>route(kind,verb,seat));
    const {id,m}=pair[0];
    const samples=pair.map(run=>{
      const events=resolution(run);
      if(events.length!==1 || run.a.mode!=='ready' || run.m.lock)throw Error(id+' contact or recovery');
      return events[0];
    });
    const e=samples[0];
    const source=e.sourceMove??(e.type==='break'?m.events.find(hit=>hit.type==='throw'&&hit.outcome==='hit')?.move:id);
    lines.push([id,m.options.venue,kind??'',describe(kind,verb),e.type,source,...samples.map(s=>s.t)].join(','));
  }
  return lines.join('\n')+'\n';
}
