import {rearControl,engaged,gripSelection,linkedClinch} from "./grip-policy.js";
// src/inside.js
import { stressKit,leaveMark } from "./wear.js";
import { resolveStrike } from "./exchange.js";
import { moves } from "./league.js";
import {cancelPresses,inputReceipt} from "./command-queue.js";

import { arcs, insideChoice, pressureInside, insideInput } from "./infighting.js";

export const insideTiming=arcs;
export const releaseAt=(m,beat)=>beat.t+(m.version>=23 && beat.outcome==="block" ?
  arcs[beat.id].contact+17 : arcs[beat.id].release);

// A link is a fresh press, never an automatic hit. Keep one replaceable
// command inside the tie so an escape cancels the whole sequence.
export function insideCommand(m,f,p,input) {
  const modern=m.version>=23;
  const previous=f.inside;
  if(previous && m.tick<releaseAt(m,previous)) {
    if(m.version>=31)return true;
    if(input.act && (!insideInput(input) || (modern && previous.chain<3 &&
        m.tick-previous.t>=4 && (!previous.outcome || previous.outcome==="hit"))))
      f.inside={...previous,next:input};
    return true;
  }
  if(f.rear && m.version<31 || !insideInput(input))return false;
  if(!modern && (f.gripSpent || Math.hypot(input.x,input.z)>=.48))return false;
  // After three hits a fresh strike opens a new string. Reserve link
  // four for a release and keep the previous tapes' rhythm intact.
  const restart=linkedClinch(m) && f.insideLink?.chain>=3;
  const link=modern && !restart && f.insideLink;
  // A blocked string must never fall through to an unintended throw.
  if(modern && m.version<31 && f.gripSpent && (!link || link.until<m.tick || link.chain>=3))return true;
  const choice=m.version>=27?pressureInside(m,gripSelection(m,f,p),p,input,link):insideChoice(f,modern?input:{act:input.act},link);
  const id=m.version>=33 && Object.hasOwn(arcs,input.clinch)?input.clinch:choice.id,side=choice.side;
  const timing=arcs[id];
  const cost=engaged(m,f,p)?0:timing.cost;
  if(f.stamina<cost || p.mode!=="held" || f.target!==p.slot) {
    if(m.version>=31)f.actionRefusal={reason:f.stamina<cost?"stamina":"target-changed",
      required:timing.cost,available:f.stamina};
    return modern;
  }
  f.stamina-=cost;
  if(restart && f.gripLink==="inside")f.gripLink=null;
  f.gripSpent=true;
  f.inside={id,t:m.tick,side};
  if(m.version>=31)f.inside.readyAt=m.tick+timing.release;
  if(modern) {
    f.inside.chain=(link?.chain??0)+1;
    f.insideLink=null;
  }
  const time=timing.release+(modern?34:23);
  f.duration=Math.max(f.duration,f.age+time);
  p.duration=Math.max(p.duration,p.age+time);
  return true;
}

export function finishBeat(m,f,input) {
  const beat=f.inside;
  if(m.tick<releaseAt(m,beat))return input;
  f.inside=null;
  if(m.version>=23 && beat.outcome==="hit")
    f.insideLink={id:beat.id,side:beat.side,chain:beat.chain,until:m.tick+(m.options.mode==="training"?72:18)};
  if(m.version>=31)return input;
  if(input.act || !beat.next)return input;
  if(m.version>=23 && insideInput(beat.next) && beat.outcome!=="hit")return input;
  return beat.next;
}

export function resolveInside(m,inputs,emit,damage) {
  for (const f of m.players) {
    const beat = f.inside;
    if (!beat || f.mode !== "grip") continue;
    const p = m.players[f.target];
    if (!p || p.mode !== "held" || p.target !== f.slot) continue;
    const guard = inputs[p.slot].guard && p.stamina>=4;
    if (beat.outcome) continue;
    if (beat.cover !== guard) f.inside = {...beat, cover:guard};
    if (m.tick-beat.t !== insideTiming[beat.id].contact) continue;
    const {knee,zone,power}=arcs[beat.id];
    const move = moves[beat.id];
    const before = p.hp;
    const gap = Math.hypot(f.x-p.x,f.z-p.z);
    const out = gap > 1.41 || f.outside !== p.outside;
    const kind = out ? "miss" : guard ? "block" : knee ? "kick" : "punch";
    if (!out && guard) {
      p.blocks++;
      p.stamina -= 4;
    } else if (!out) {
      p.hp = Math.max(1,p.hp-damage(m,f,p,move,kind));
      p.poise = Math.max(4,p.poise-(knee?13:9));
      if(m.version>=11) stressKit(p,knee?.115:.074);
      f.hits++;
      f.hype = Math.min(100,f.hype+6);
    }
    const event = guard && !out ? emit(m,kind,p,f,move.displayName) : emit(m,kind,f,p,move.displayName);
    resolveStrike(event,f,p,out ? "short" : guard ? "block" : "hit",before);
    Object.assign(event,{move:beat.id,zone:guard?"guard":zone,side:beat.side,impulse:guard?.43:power});
    if(m.version>=23) {
      event.inside=beat.chain;
      if(!out && !guard && zone==="head") {
        const wear=[...(p.wear??[0,0])],i=beat.side>0?1:0;
        const cut=beat.id==="tie_headbutt"?.21:beat.id==="collar_slap"?.086:0;
        wear[i]=Math.min(1,wear[i]+.14+.12*power+cut);
        p.wear=wear;
        if(wear[i]>=.48) {
          event.mark=true;
          leaveMark(m,p,beat.side,wear[i]);
        }
      }
      if(!out && !guard && beat.chain===3) {
        f.gripLink="inside";
        f.hype=Math.min(100,f.hype+8);
        event.label+=" · Chain finish ready";
      }
    }
    if(m.version>=30 && event.outcome!=="hit") {
      delete f.tieQueue;
      delete f.tieFinish;
      if(rearControl(m)){
        // Discard only the old sequence. A new press can start the next exchange.
        cancelPresses(f,m.tick,out?"missed":"blocked");
        f.gripLink=null;
        f.insideLink=null;
      } else if(m.version>=39 && f.pendingPresses)f.pendingPresses=f.pendingPresses.filter(entry=>{
        if((entry.command.requestedAct??entry.command.act)!=="slam")return true;
        inputReceipt(f,m.tick,entry.command,"canceled","blocked");return false;
      });
    }
    f.inside = {...beat,cover:guard,outcome:event.outcome,
      ...(m.version>=31?{readyAt:releaseAt(m,{...beat,outcome:event.outcome})}:{})};
  }
}
