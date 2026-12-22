// tools/climb-sequence.mjs
import {opening} from './ringside-routes.mjs';
import {createMatch,step,canCover} from '../src/simulation.js';
import {venues} from '../src/league.js';
import {chainOptions,climbOffer,traversalPolicy,fixtures} from '../src/climb.js';
import {equipmentPolicy} from '../src/held-combat.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {legalLocalSenton} from '../src/mat-exchange.js';
import {rushRoute} from '../src/breakneck.js';
import {kineticPolicy} from '../src/kinetic-recovery.js';
import {gripPolicy} from '../src/grip-policy.js';
import {ringsidePolicy} from '../src/ringside-kit.js';

export const options={mode:'singles',format:'standard',seed:37,ids:['holly_claw','wrecking_ball'],
  traversal:traversalPolicy,equipmentPolicy,kineticPolicy,gripPolicy,ringside:ringsidePolicy,
  spacing:'footwork-v3',directRoutes:'ring-v2'};
export function scene(venue,kind,slot=0,close=false,override={}){
  const m=createMatch({...options,venue,...override});
  const a=m.players[slot],b=m.players[1-slot];
  const site=kind==='table'?m.table:fixtures(venue).find(s=>s.kind===kind);
  const outside=venues[venue].ring;
  Object.assign(a,{x:site.x,z:site.z+1.05,outside,angle:Math.PI});
  Object.assign(b,{x:site.x+(!close&&outside&&kind!=='table'?3:0),z:site.z+(close?1.48:outside&&kind!=='table'?1.05:3.45),angle:Math.PI,outside});
  const initial=structuredClone(m),commands=[],frames=[];
  function play(first={},second={}){
    const pair={};
    for(const [f,p,edge] of [[a,b,first],[b,a,second]])pair[f.slot]=localCombatCommand(m,f,p,
      {x:0,z:0,...edge,...(edge.act?{pressId:m.tick+1}:{})},venues[venue],rushRoute,canCover,legalLocalSenton);
    commands.push(structuredClone(pair));step(m,pair);
    frames.push(structuredClone(m));
  }
  return {a,b,m,site,initial,play,commands,frames,offer:()=>climbOffer(m,a)};
}
export function take(venue,kind,slot=0,action='jump'){
  const s=scene(venue,kind,slot,action==='pull');
  const ticks=s.offer().ticks;
  for(let t=0;t<ticks+133;t++){
    s.play(t===0?{act:'corner'}:t===ticks+9 && action!=='pull'?{act:action}:{},
      action==='pull'&&t===ticks+5?{act:'grapple'}:{});
  }
  return s;
}

export function slamTake(slot=0,sequence={2:'slam'},override={}){
  const s=scene('turkey_dome','table',slot,false,override);
  Object.assign(s.a,{x:0,z:0,outside:false,angle:Math.PI/2});
  Object.assign(s.b,{x:1,z:0,outside:false,angle:-Math.PI/2});
  s.initial=structuredClone(s.m);
  for(let t=0;t<155;t++){
    const input=t===0?'grapple':sequence[t];
    s.play(typeof input==='string'?{act:input}:input??{});
  }
  return s;
}

export function comboTake(slot=0,defense='none',kind='chair',finish='headbutt',override={}){
  const {m,a,b,prop}=opening(kind,'sweep',slot,{options:{...options,...override},spacing:1.02});
  const initial=structuredClone(m),commands=[],frames=[];
  let link=null;
  for(let t=0;t<127;t++){
    if(link===null && chainOptions(m,a,b,prop()))link=t;
    const edge=t===0?'prop':t===21?'punch':t===link?finish:null;
    const second=defense==='guard'&&link!==null?{guard:true}:
      defense!=='none'&&t===link?{act:defense,pressId:t+1}:{};
    const first=localCombatCommand(m,a,b,{x:0,z:0,...(edge?{act:edge,pressId:t+1}:{})},
      venues[m.options.venue],rushRoute,canCover,legalLocalSenton);
    const pair={[slot]:first,[1-slot]:second};
    commands.push(structuredClone(pair));
    step(m,pair);frames.push(structuredClone(m));
  }
  return {a,b,m,initial,commands,frames,link};
}

export function reboundTake(venue,kind,slot=0,guard=false,continueChain=true){
  const s=scene(venue,kind,slot);
  Object.assign(s.a,{z:s.site.z+1.89,angle:Math.PI});
  Object.assign(s.b,{z:s.site.z+.79,angle:0});
  s.initial=structuredClone(s.m);
  for(let t=0;t<158;t++){
    const act=t===0?'punch':!continueChain?null:t===28?'grapple':t===30?'slam':null;
    s.play(act?{act}:{},{guard});
  }
  return s;
}
