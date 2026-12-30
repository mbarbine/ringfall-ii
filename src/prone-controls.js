// src/prone-controls.js
// Project the next legal input from the fallen player's perspective.
// Use native commands so the same recording still works in a room.
import {moves} from './league.js';
import {clutchLayout} from './clutch-controls.js';
import {flightProfile} from './breakaway.js';
import {reachLimit} from './exchange.js';
import {enteringCover} from './pin.js';
import {canDiveRoll,bookDiveRoll} from './crawl.js';
import {bodyOnTable,cutsTable,tableOnFloor} from './table.js';
import {equipped} from './held-combat.js';
import {heldPiece} from './environment.js';
import {sweptMat} from './mat-exchange.js';
import {groundDefenseCalls} from './ground-defense-calls.js';
import {groundedDefenseCue} from './grounded-defense-cue.js';

const call=(name,act,x=0,z=0)=>({name,command:{act,x,z,guard:false,run:false}});
const answers=new Set(['ready','taunt','attack','stun']);
const riseMoves={punch:'spring_uppercut',kick:'backspin_sweep'};

function riseRange(m,f,p){
  if(p.eliminated||p.hp<=0||!answers.has(p.mode)||f.outside!==p.outside||
     f.hp<=5||f.age+1<26||heldPiece(m,f.slot)||
     (tableOnFloor(m,f)&&cutsTable(m.table,f,p)))return Infinity;
  return Math.hypot(f.x-p.x,f.z-p.z);
}

// The shared booking window is wider than the uppercut's step plus reach.
// Offer a credible strike now. A rival can still move or defend after launch.
function riseAttack(f,gap,act){
  const id=riseMoves[act],move=moves[id];
  return gap<1.56 && f.stamina>=move.staminaCost &&
    gap<=flightProfile(id).travel+Math.min(move.maximumRange,reachLimit(move));
}

// Keep the numbered rise attacks in slots one and two even when one is
// unaffordable. Roll + rise uses the same .64 m travel as steered Action.
// A real dive roll stays a Dodge, with its own stamina and clearance rules.
export function proneCalls(m,f,p){
  if(!p||f.mode!=='down'||f.wake||f.cornerLanding||f.matPlay||f.crawl?.roll||
     f.duration-f.age<=1||f.hp<=0||bodyOnTable(m,f)||m.pin||m.standCount||m.lock||m.intermission||
     m.result||m.phase!=='live'||f.eliminated)return [];
  const calls=[];
  const gap=riseRange(m,f,p);
  if(riseAttack(f,gap,'punch'))calls[0]=call('Spring upper','punch');
  if(riseAttack(f,gap,'kick'))calls[1]=call('Scissor','kick');
  if(equipped(m)&&canDiveRoll(m,f,p)){
    for(const side of [1,-1]){
      const option=call('Roll clear','dodge',side*Math.cos(f.angle),-side*Math.sin(f.angle));
      // The booking writes only the new roll and its cost to this preview.
      if(bookDiveRoll(m,{...f},p,option.command)){calls[2]=option;return calls;}
    }
  }
  if(f.duration-Math.max(24,f.age+1)>34){
    const dx=f.x-p.x,dz=f.z-p.z,d=Math.hypot(dx,dz);
    const x=d>.01?dx/d:Math.cos(f.angle),z=d>.01?dz/d:-Math.sin(f.angle);
    for(const [sx,sz] of [[x,z],[-z,x],[z,-x]]){
      if(!sweptMat(m,f,f,{x:f.x+.64*sx,z:f.z+.64*sz}))continue;
      calls[2]=call('Roll + rise','action',sx,sz);
      break;
    }
  }
  return calls;
}

export function floorLayout(m,f,target,aim={},fight){
  if(m.version<39||f.eliminated)return;
  if(m.lock)return clutchLayout(m,f,fight);
  // Neither wrestler can start an attack between kick-out and release.
  if(f.mode==='kickout'||f.mode==='peel')return {buttons:{},cue:'Recovering from the cover'};
  if(m.phase!=='live'||m.result||m.intermission)
    return f.mode==='down'||f.mode==='grounded'||f.mode==='cover'||f.mode==='covered'?{buttons:{}}:undefined;
  if(m.pin){
    if(m.pin.attacker===f.slot)return {buttons:{}};
    if(m.pin.defender!==f.slot)return;
    if(enteringCover(m.pin)||fight?.out)return {buttons:{}};
    return {buttons:fight?{punch:'Fight pin',kick:'Kick out',grapple:'Break free',action:'Escape'}:{action:'Kick out'}};
  }
  if(m.standCount)return m.standCount.defender===f.slot?{buttons:{action:'Get up'}}:undefined;
  if(f.mode==='grounded'){
    const calls=groundDefenseCalls(m,f),cue=groundedDefenseCue(m,f,aim.guard);
    const buttons={};
    const mount=f.matPlay?.id==='mount'&&f.matPlay.landed&&!f.matPlay.bridge;
    if(f.stamina>=4 && (mount||cue?.kind==='guard'||cue?.kind==='roll'))buttons.guard='Block';
    for(const {name,command} of calls){
      if(command.act==='kick')buttons.kick=name;
      if(command.act==='grapple'&&!command.guard)buttons.grapple=name;
    }
    return {buttons,stick:cue?.kind==='roll'?'Steer':null,
      cue:cue?.kind==='roll'?'Roll away or hold Block':cue?.label??(f.matPlay?.evade?'Rolling clear':undefined)};
  }
  if(f.mode!=='down')return;
  if(f.crawl?.roll)return {buttons:{},cue:'Rolling clear'};
  const buttons={guard:'Guard on rise'};
  if(f.wake||f.duration-f.age<=1)return {buttons,cue:'Rising · Hold Guard to cover on your feet'};
  buttons.action='Get up';
  const calls=target?proneCalls(m,f,target):[];
  if(calls[0])buttons.punch='Rise punch';
  if(calls[1])buttons.kick='Scissor kick';
  const crawl=m.options.mode!=='training'&&!f.cornerLanding&&!f.matPlay&&f.hp>0&&
    f.age+1>=(f.landed?12:28)&&f.duration-f.age>35&&f.stamina>1&&!bodyOnTable(m,f);
  const cue=[crawl?'Steer to crawl':null,'Get up',calls[0]||calls[1]?'Strike to rise':null];
  return {buttons,stick:crawl?'Crawl':calls[2]?'Steer':null,
    cue:calls[2]?.command.act==='dodge'?'Incoming dive · Roll clear':cue.filter(Boolean).join(' · ')};
}

const controls=['punch','kick','grapple','guard','action','jump'];

// Keep the primary targets fixed under the thumb. Hiding an unused
// button must never move Get up or Guard underneath a different finger.
export function bindFloorPad(game,pad,input){
  const stick=game.querySelector('#stick'),caption=stick.querySelector('span');
  const move=stick.getAttribute('aria-label');
  let active=false;
  return layout=>{
    if(!active&&!layout)return;
    if(!active)input.openTray(false);
    active=!!layout;
    game.toggleAttribute('data-floor',active);
    game.toggleAttribute('data-clutch',!!layout?.clutch);
    const stickLabel=layout?.stick;
    stick.toggleAttribute('data-resting',active&&!stickLabel);
    if(caption.textContent!==(stickLabel??'Move'))caption.textContent=stickLabel??'Move';
    stick.setAttribute('aria-label',stickLabel==='Crawl'?'Drag to crawl':stickLabel?'Steer a ground move':move);
    for(const key of controls){
      // A retained replay passes false while dismissing a live floor
      // layout. Release the old pad without indexing an absent button map.
      const el=pad[key],name=active?layout.buttons[key]:undefined;
      el.toggleAttribute('data-resting',active&&!name);
      if(el.hasAttribute('data-beat-wait') || layout?.clutch){
        const waiting=!!(layout?.clutch&&name&&!layout.clutch.ready);
        el.toggleAttribute('data-beat-wait',waiting);
        if(el.disabled!==waiting)el.disabled=waiting;
      }
      if(!name)continue;
      if(el.textContent!==name)el.textContent=name;
      el.setAttribute('aria-label',name);
    }
  };
}
