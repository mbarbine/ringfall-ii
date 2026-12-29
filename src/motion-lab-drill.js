// src/motion-lab-drill.js
// Practice the lab's exchange inside the real match. A lesson can advise and
// supply the other seat's input; it cannot alter a pose, a hit or a result.
import {gripDefense} from './grip-defense.js';
import {motionLabAttackInput} from './motion-lab-exchange.js';

export const motionLabLesson=Object.freeze({
  id:'motion-lab',title:'Motion Lab · Save the Slam',seat:1,
  waitForPlayer:true,
  line:'Read the tie-up · Guard + Grab · Recover',
  hint:'You control the second wrestler. Hold Guard and tap Grab when the reversal window opens.',
  script:Object.freeze({}),
});

const matches=new WeakMap(),publishedLabels=new WeakMap();
const sameMatch=(state,match)=>matches.get(state)===match;

export function createMotionLabDrill(match,{seat=1,wait=60}={}){
  if(match?.version!==39||match.options?.mode!=='singles'||match.players?.length!==2||
     ![0,1].includes(seat)||!Number.isInteger(wait)||wait<0||wait>180)
    throw Error('Invalid Motion Lab practice match');
  const state={seat,attacker:1-seat,serial:match.serial,lastTick:match.tick,
    readyAt:match.tick+wait,entryTick:null,gripTick:null,resolved:null,
    recoveredAt:null,receipt:null,held:null};
  matches.set(state,match);
  publishedLabels.set(state,motionLabCue(state,match).label);
  return state;
}

export function motionLabPartner(state,match){
  if(!sameMatch(state,match)||state.held||state.resolved||match.phase!=='live')return {};
  if(state.entryTick!==null)
    return motionLabAttackInput(match.tick-state.entryTick)??{};
  const actor=match.players[state.attacker],player=match.players[state.seat];
  if(match.tick<state.readyAt||actor.mode!=='ready'||player.mode!=='ready'||
     actor.outside!==player.outside||actor.eliminated||player.eliminated)return {};
  const dx=player.x-actor.x,dz=player.z-actor.z,d=Math.hypot(dx,dz);
  if(!Number.isFinite(d))return {};
  if(d>1.1)return {x:dx/d*.65,z:dz/d*.65};
  state.entryTick=match.tick;
  return motionLabAttackInput(0);
}

export function observeMotionLab(state,match){
  if(!sameMatch(state,match)||state.held)return false;
  if(match.tick<state.lastTick||match.serial<state.serial){
    state.held='This practice restarted. Reset the lesson to continue.';
    return true;
  }
  state.lastTick=match.tick;
  const prior=[state.gripTick,state.resolved,state.recoveredAt,state.receipt];
  const fresh=match.events.filter(event=>event.n>state.serial);
  state.serial=match.serial;
  for(const event of fresh){
    if(state.gripTick===null&&state.entryTick!==null&&event.t>state.entryTick&&
       event.type==='grip'&&event.slot===state.attacker&&event.target===state.seat)
      state.gripTick=event.t;
    if(state.gripTick!==null&&event.t>state.gripTick&&!state.resolved){
      if(event.type==='reversal'&&event.slot===state.seat&&event.target===state.attacker)
        state.resolved={type:'reversal',tick:event.t};
      else if(event.type==='throw'&&event.slot===state.attacker&&event.target===state.seat)
        state.resolved={type:'throw',tick:event.t,outcome:event.outcome};
    }
  }
  // Keep command acceptance distinct from the observed exchange outcome.
  const receipt=match.players[state.seat].inputReceipts?.findLast(row=>
    row.act==='grapple'&&state.gripTick!==null&&row.pressedAt>=state.gripTick);
  if(receipt&&(!state.receipt||receipt.seq>state.receipt.seq||receipt.tick>state.receipt.tick||
     receipt.status!==state.receipt.status||receipt.reason!==state.receipt.reason))
    state.receipt={seq:receipt.seq,tick:receipt.tick,pressedAt:receipt.pressedAt,
      status:receipt.status,reason:receipt.reason};
  if(state.resolved&&state.recoveredAt===null&&match.tick>state.resolved.tick&&
     match.players.every(player=>player.mode==='ready'&&!player.eliminated))
    state.recoveredAt=match.tick;
  if(state.entryTick!==null&&!state.resolved&&match.tick-state.entryTick>420)
    state.held='The exchange did not finish. Reset to try the same opening again.';
  if(state.entryTick!==null&&state.gripTick===null&&match.tick-state.entryTick>30&&
     match.players.every(player=>player.mode==='ready'))
    state.held='The grab did not connect. Reset to try the reversal, or keep the distance in a match.';
  // The host paints only on observation changes. Legality can cross a boundary
  // without a new event or receipt, so publish those cue changes as well.
  const label=motionLabCue(state,match).label,cueChanged=label!==publishedLabels.get(state);
  publishedLabels.set(state,label);
  return cueChanged||!!state.held||prior.some((value,index)=>value!==
    [state.gripTick,state.resolved,state.recoveredAt,state.receipt][index]);
}

export function motionLabCue(state,match){
  const complete=state.resolved?.type==='reversal'&&state.recoveredAt!==null;
  const facts={complete,finished:state.recoveredAt!==null,gripTick:state.gripTick,
    receipt:state.receipt&&{...state.receipt},
    outcome:state.resolved&&{...state.resolved},recoveredAt:state.recoveredAt};
  if(!sameMatch(state,match))return {...facts,complete:false,finished:false,
    label:'Reset Motion Lab for this match.'};
  if(state.held)return {...facts,complete:false,label:state.held};
  if(complete)return {...facts,label:'Reversal complete · Both fighters recovered. Reset or take the counter into a match.'};
  if(state.resolved){
    const result=state.resolved.type==='reversal'?'Reversal registered':
      state.resolved.outcome==='hit'?'Slam connected':'Throw missed';
    return {...facts,label:result+(state.recoveredAt===null?
      ' · Wait for both fighters to recover.':' · Reset and try Guard + Grab during the tie-up.')};
  }
  if(state.gripTick!==null){
    const player=match.players[state.seat],advice=gripDefense(match,player);
    if(advice.reverse)return {...facts,label:'Counter window open · Hold Guard and tap Grab.'};
    const accepted=state.receipt?.status==='started';
    return {...facts,label:accepted?'Grab accepted · Waiting for the actual outcome.':
      player.mode==='held'?'Read the tie-up · Watch for Guard + Grab.':'The lift committed · Watch the landing, then Reset.'};
  }
  return {...facts,label:match.tick===0?
    'Hold Guard to begin · You control the '+(state.seat===1?'second':'first')+' wrestler.':match.tick<state.readyAt?
    'You control the '+(state.seat===1?'second':'first')+' wrestler · Let the partner enter, then Guard + Grab.':
    'Watch the approach · The counter starts only after the grab connects.'};
}
