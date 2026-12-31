// Convert a verified, ordinary context route into attainable keyboard
// strokes. A missing key, analogue axis or simultaneous second controller
// is a measured gap. Never round the command or overwrite the actor.
import {isDeepStrictEqual as same} from 'node:util';
import {actionKeys} from './context-keys.mjs';
import {throwStage} from '../../src/performance.js';
import {venues} from '../../src/league.js';
import {canCover} from '../../src/simulation.js';
import {localCombatCommand} from '../../src/local-combat-context.js';
import {rushRoute} from '../../src/breakneck.js';
import {legalLocalSenton} from '../../src/mat-exchange.js';
import {openContext} from './routes-context-cards.mjs';
import {verifyContext,verifyKeyboardContext} from './routes-context-drive.mjs';
import {decisionClock} from './standing-play-clock.mjs';
import {appendRun,delivery,digest,stickAim} from './standing-play-plan.mjs';

const blank=()=>({x:0,z:0,guard:false,run:false,act:null});
const active=c=>c.x||c.z||c.guard||c.run||c.act;
const held=reason=>({status:'held',reason});

export function contextChord(input){
  const {x,z,act,guard,run}={...blank(),...input};
  if(![0,1,-1].includes(x)||![0,1,-1].includes(z)||typeof guard!=='boolean'||typeof run!=='boolean'||
    act!==null&&!Object.hasOwn(actionKeys,act))return null;
  return [x<0?'KeyA':x>0?'KeyD':null,z<0?'KeyW':z>0?'KeyS':null,run?'ShiftLeft':null,
    guard?'KeyI':null,act?actionKeys[act]:null].filter(Boolean);
}

export const contextDelivery=strokes=>delivery(strokes,actionKeys);

export function keyboardPlan(card,result,audit){
  if(card.origin!=='native'||card.role==='comparison')return held('separate-origin');
  if(audit.issues.length||!result.recovered||!result.next||!audit.contact)return held('authority');
  const {m,advance}=openContext(card),strokes=[],tape=[],states=[],decisions=[];
  const ref=[],seq=[0,0];
  const portions={};
  let actual=null;
  const verify=result.controls?verifyKeyboardContext:verifyContext;
  verify(card,result,state=>{
    ref.push(digest(state));
    const f=state.players[card.seat];
    if(result.start&&state.tick>=result.start.tick&&state.tick<audit.contact.tick&&
        f.mode==='throw'&&f.actionInstance===result.start.a.instance){
      const stage=throwStage(f);
      if(stage>=.32)portions.load??=state.tick;
      if(stage>=.51)portions.apex??=state.tick;
      if(stage>=.72)portions.descent??=state.tick;
    }
    if(state.tick===audit.contact.tick){
      const event=state.events.find(e=>e.n===audit.contact.n&&e.t===state.tick);
      if(event)actual={event:JSON.parse(JSON.stringify(event)),hp:state.players.map(p=>p.hp),
        ...(event.type==='throw'?{floor:state.players[1-card.seat].outside?-.67:0}:{})};
    }
  });
  if(!actual)return held('missing-event');
  let slot=card.seat;
  const start=result.start?.tick??result.replyTick,at=audit.contact.tick;
  const first=Math.max(1,Math.min(result.grip?.tick??start,result.before?.tick??start,start,at)-3);
  const ready=result.recovered.tick,next=result.next.tick;
  if(![first,start,at,ready,next].every(Number.isSafeInteger)||at<start||at>=ready||ready+2!==next)
    return held('phase-order');
  const marks={contact:at,start,ready,next,grip:result.grip?.tick,approach:first,
    ...portions,response:Math.min(at+3,ready-1)};
  const shots=[];
  for(const [phase,tick] of Object.entries(marks)){
    if(!Number.isSafeInteger(tick)||tick<first||shots.some(s=>s.tick===tick))continue;
    shots.push({phase,tick});
  }
  shots.sort((a,b)=>a.tick-b.tick);
  for(const row of result.tape)for(let n=0;n<row.count;n++){
    const tick=row.tick+n;
    const raw={},packet={};
    let stick;
    for(const i of [0,1]){
      const source=row.packet[i],edge=result.edges.find(e=>e.tick===tick&&e.slot===i);
      if(source.act&&!edge)throw Error('Unowned context packet.');
      const c=raw[i]={...blank(),...(edge?edge.raw:source)};
      if(!contextChord(c)){
        const sign=Math.sign(c.x);
        if(result.controls!=='keyboard-v1'||i!==card.seat||!sign||c.act!=='kick'||c.z||!c.run||c.guard||
          c.x!==stickAim(sign).x)return held('analog-or-unmapped');
        stick=sign;
      }
      if(edge)c.pressId=++seq[i];
      // A pass-through movement still needs two independent observations.
      // Preserve the raw side when inspecting or mutating a delivered packet.
      const command=packet[i]=edge?localCombatCommand(m,m.players[i],m.players[1-i],{...c},
        venues[m.options.venue],rushRoute,canCover,legalLocalSenton):{...c};
      if(edge&&!same(JSON.parse(JSON.stringify(command)),source))return held('command');
    }
    const players=[0,1].filter(i=>active(raw[i]));
    if(players.length===2)return held('simultaneous');
    if(players.length)slot=players[0];
    const keys=contextChord(stick?{...raw[slot],x:0}:raw[slot]);
    appendRun(strokes,tick,{slot,keys,...(stick?{stick}:{})});
    appendRun(tape,tick,{raw,packet});
    advance(m,packet);
    if(m.tick!==tick||digest(m)!==ref[tick])return held('authority-state');
    states.push(ref[tick]);
    decisions.push(digest(decisionClock(m)));
  }
  if(m.tick!==next||ref.length!==m.tick+1)throw Error('Incomplete context tape.');
  const {edges}=contextDelivery(strokes);
  if(edges.length>512)return held('event-limit');
  return {status:'planned',pointer:strokes.some(r=>r.value.stick!==undefined),options:card.opts,seat:card.seat,local:!!card.exhibition,reply:result.reply,
    first,start,at,ready,next,shots,actual,origin:ref[0],strokes,tape,states,decisions};
}

// Keep the ordinary Node state sequence as the reference. A second
// engine that agrees with its own browser can still depart from that
// sequence. Preserve the first difference and the exact source plan.
export function referenceContextPlan(p,bundle){
  if(p.status!=='planned'||p.arithmetic!==undefined||bundle?.pin.profile!=='arm-reference-v1'||
     !/^[a-f0-9]{64}$/.test(bundle.pin.sha256)||bundle.engine.arithmetic!==bundle.pin.profile)
    throw Error('Expected an unmodified context plan and fixed reference bundle.');
  const comparison=compareForecast(p,bundle.engine);
  return {...p,arithmetic:bundle.pin.sha256,comparison};
}

export function compareForecast(p,engine){
  const {open,advance,send}=engine,m=open(p.options,p.local);
  const comparison={origin:digest(m)===p.origin,command:null,state:null,decision:null};
  for(const {tick,count,value} of p.tape){
    if(m.tick!==tick-1||!Number.isSafeInteger(count)||count<=0||m.tick+count>p.next)
      throw Error('Non-contiguous reference commands.');
    for(let j=0;j<count;j++){
      const packet={};
      for(const slot of [0,1]){
        const raw=structuredClone(value.raw[slot]);
        packet[slot]=raw.act?send(m,slot,raw):raw;
      }
      if(!same(packet,value.packet))comparison.command??=m.tick+1;
      advance(m,packet);
      if(digest(m)!==p.states[m.tick-1])comparison.state??=m.tick;
      if(digest(decisionClock(m))!==p.decisions[m.tick-1])comparison.decision??=m.tick;
    }
  }
  if(m.tick!==p.next||p.states.length!==m.tick||p.decisions.length!==m.tick)
    throw Error('Incomplete reference commands.');
  return comparison;
}
