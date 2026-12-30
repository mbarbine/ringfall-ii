// Frozen schedule of ordinary local calls. IDs are goals, never command fields.
// Selectors may suggest a search seed, but only the observed branch can credit it.
import {createMatch,step,enableOpenRulesExhibition,stepOpenRulesExhibition} from '../../src/simulation.js';
import {currentRules,roster} from '../../src/league.js';
import {throwChoice} from '../../src/movebook.js';
import {gripThrow} from '../../src/grip-intent.js';
import {gripPolicy} from '../../src/grip-policy.js';
import {throws} from '../../src/spotbook.js';
import {slamCall} from '../../src/roughhouse.js';
import {groundMoves} from '../../src/ground-move-catalog.js';
import {groundStrikePolicy} from '../../src/ground-strikes.js';
import {surfaceImpactPolicy} from '../../src/surface-impact.js';
import {floorStrikePolicy} from '../../src/strike-context.js';
import {kineticPolicy} from '../../src/kinetic-recovery.js';
import {guardPolicy} from '../../src/guard-response.js';
import {ringsidePolicy,gearFamily} from '../../src/ringside-kit.js';
import {routes as flights} from '../flight-sequence.js';
import {calls as dives} from '../aerial-sequence.js';
import {calls as clinches,rosterFor} from '../clinch-sequence.js';
import {routes as floor} from '../ground-sequence.js';
import {routes as hardware,opening} from '../ringside-routes.mjs';
import {currentCatalog} from '../combat-motion-review.mjs';
import {inventory,standing} from './routes-input.mjs';

const catalog=currentCatalog();
export const contextIds=inventory.filter(id=>!standing.includes(id));
if(currentRules!==39||contextIds.length!==286)throw Error('Requalify non-standing inventory.');
const surfaces={slam:'side_kick',leap:'split_boot_kick',drop:'takedown',crash:'powerbomb'};
const held={sweep:{act:'punch'},overhead:{act:'punch',guard:true},thrust:{act:'headbutt'},hurl:{act:'throw'}};
const objects=new Map(hardware.filter(([kind])=>kind).map(([piece,verb])=>
  ['env_'+gearFamily(piece).replace(/(Left|Right)$/,'')+'_'+verb,{piece,verb}]));
if(objects.size!==76)throw Error('Ringside ledger changed.');

const pair=(seat,a,b=a==='dale'?'chad':'dale')=>seat?[b,a]:[a,b];
const options=(ids,seed=17,closeStart=true)=>({rules:39,mode:'singles',format:'standard',venue:'dome',ids,seed,
  ...(closeStart?{closeStart:true}:{}),spacing:'footwork-v3',directRoutes:'ring-v2',gripPolicy,kineticPolicy,
  guardPolicy,groundStrikes:groundStrikePolicy,strikeFalls:true,strikeContact:floorStrikePolicy,
  impactPolicy:surfaceImpactPolicy,ringside:ringsidePolicy});

// Prefer one of the four authored Throw directions. The remaining power-bank
// indices are earned by real whiffs and two confirmed hands before the tie.
function styleRoute(id){
  let best;
  for(const f of roster){
    const bank=f.style.powerMoves,index=bank.indexOf(id);
    if(index<0)continue;
    for(const [x,z] of [[0,-1],[1,0],[0,1],[-1,0]]){
      const call={act:'throw',x,z};
      if(throwChoice(f.id,call)===id)return {fighter:f.id,call,links:0};
    }
    const links=index<2?index+bank.length:index;
    if(!best||best.links>links)best={fighter:f.id,links,call:{act:'throw'}};
  }
  return best;
}

// Search the actual public preview on unmodified fresh cards. Never restore a
// preview or pass its result to step. The release still has to select this ID
// after approach, grip and the complete contest window from the original bell.
const plans=new Map();
function neutralRoute(id,seat){
  if(!plans.has(seat))plans.set(seat,{seed:0,found:new Map()});
  const plan=plans.get(seat);
  while(!plan.found.has(id)&&plan.seed<1024){
    const seed=++plan.seed;
    const fighter=['chad','chelsea','vex','wrecking_ball'][seed%4];
    const opts=options(pair(seat,fighter),seed,false);
    const m=createMatch(opts),a=m.players[seat],b=m.players[1-seat];
    for(const act of ['slam','throw']){
      const call={act,x:0,z:0};
      const name=act==='slam'?slamCall(m,a,call):gripThrow(m,a,b,call);
      if(!plan.found.has(name))plan.found.set(name,{opts,call});
    }
  }
  return plan.found.get(id);
}

export function contextCard(id,seat){
  if(!contextIds.includes(id)||![0,1].includes(seat))throw Error('Choose a non-standing ID and seat 0 or 1.');
  const {category}=catalog.get(id);
  const base={id,seat,category,origin:'native',role:'action',source:id,opts:options(pair(seat,'chad'))};
  if(category==='flight'){
    const route=flights[id];
    return {...base,kind:route.rise?'rise':'flight',route,
      ...(route.run?{opts:options(pair(seat,'chad'),17,false)}:{}),
      ...(route.auto?{role:'automatic'}:{}),...(id==='flying_clinch'?{role:'transfer'}:{})};
  }
  if(category==='clinch'){
    const [act,dir]=clinches[id].split(' ').reverse(),sign=seat?-1:1;
    const [a,b]=rosterFor(id);
    return {...base,kind:'inside',opts:options(pair(seat,a,b),17,false),
      call:{act,x:dir==='forward'?sign:dir==='back'?-sign:0,z:dir==='side'?-1:0}};
  }
  if(category==='aerial')return {...base,kind:'perch',call:{act:dives[id]}};
  if(category==='finisher'){
    const owner=id==='finisher'?'chad':id.slice(10);
    return {...base,kind:'signature',opts:options(pair(seat,owner,owner==='wrecking_ball'?'chelsea':'wrecking_ball')),
      ...(id==='finisher'?{role:'comparison',reason:'The Action selector resolves a named signature.'}:{})};
  }
  if(floor[id]){
    return {...base,kind:'mat',call:floor[id],exhibition:Object.hasOwn(groundMoves,id),
      ...(id==='leg_drag'?{opts:{...base.opts,venue:'yard'}}:{}),
      ...(id==='pull_out'?{opts:{...base.opts,format:'brawl'}}:{})};
  }
  if(objects.has(id)){
    const {piece,verb}=objects.get(id),source=surfaces[verb];
    if(source)return {...base,opts:null,kind:'surface',origin:'arranged-piece',piece,verb,role:'conditional',source};
    return {...base,opts:{...options(pair(seat,'chad'),17,false),venue:'yard'},kind:'held',piece,verb,
      call:held[verb],...(verb==='hurl'?{role:'implement'}:{})};
  }
  if(['prop','prop_throw','prop_pickup','prop_drop'].includes(id)){
    const reason={prop:'A named swing supersedes the generic prop action.',
      prop_pickup:'Reach and custody are recorded separately from a named pickup action.',
      prop_drop:'Dropping gear is a custody event.'}[id];
    return {...base,opts:{...options(pair(seat,'chad'),17,false),venue:'yard'},kind:'gear',piece:'chair',verb:'hurl',
      ...(reason?{role:'comparison',reason}:{role:'carrier'})};
  }
  if(['counter','taunt','kick_up','grapple_miss'].includes(id)){
    const reason={counter:'A reversal event alone has no counter ID.',
      taunt:'The taunt state can start without a named action.',
      kick_up:'The recovery command records get-up or roll-rise.'}[id];
    return {...base,kind:id==='kick_up'?'rise':'utility',...(reason?{role:'comparison',reason}:{}),
      ...(id==='grapple_miss'?{role:'miss',opts:options(pair(seat,'chad'),17,false)}:{})};
  }
  if(['corner_smash','clutch','whip'].includes(id))return {...base,kind:id};
  if(['arm_drag','takedown','slam'].includes(id))
    return {...base,kind:'cast',call:{act:id==='slam'?'slam':'throw',guard:true,z:id==='arm_drag'?1:0}};
  if(Object.hasOwn(throws,id)){
    const r=neutralRoute(id,seat);
    return r?{...base,kind:'cast',...r}:{...base,kind:'hold',reason:'No selector hint in 1,024 fresh seeds.'};
  }
  const path=styleRoute(id);
  if(path)return {...base,kind:'cast',opts:options(pair(seat,path.fighter),17,!path.links),
    call:path.call,links:path.links};
  return {...base,kind:'hold',reason:'No legal route mapped.'};
}

export function openContext(card){
  const {seat,origin,piece,verb}=card;
  if(origin==='arranged-piece'){
    // Existing fixture positions both wrestlers around equipment created by the
    // real card. The source attack, collision and damage still run in step.
    const {m}=opening(piece,verb,seat);
    return {m,advance:step};
  }
  const m=createMatch(card.opts);
  if(card.exhibition)enableOpenRulesExhibition(m);
  return {m,advance:card.exhibition?stepOpenRulesExhibition:step};
}
