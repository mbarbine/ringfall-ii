// Live grounded-defense readout. The same mat clock and clearance query
// drive the authority; this supplies words, never a command.
import {actions,matKick,sweptMat,clearsMatContact as clears} from "./mat-exchange.js";
import {groundStrikes} from "./ground-strikes.js";
import {groundMoves} from "./ground-move-catalog.js";
// Roll travels .92m over 15 ticks with smoothstep; the contact test
// needs more than .28m. Five ticks (~.193m) are short; six clear it.
const drops=new Set([...Object.keys(groundMoves),...Object.keys(groundStrikes),"elbow_drop","leg_drop","head_plunge","senton","mount"]);

export function groundedDefenseCue(m,p,holdingGuard=false) {
  if(m?.version<39 || m?.phase!=="live" || m.pin || m.lock || m.standCount ||
      m.intermission || m.result || p?.mode!=="grounded" || p.eliminated)return null;
  const g=p.matPlay, f=m.players[p.target];
  if(!drops.has(g?.id) || f?.mode!=="mat" || f.eliminated || f.target!==p.slot ||
      f.action!==g.id || f.matPlay?.t!==g.t || f.outside!==p.outside)return null;
  const def=actions[g.id];
  // The defender is already rolling. Stop inviting a second press.
  if(g.evade && clears(def.contact-g.evade))
    return p.age<def.contact?{kind:"rolling",label:"Rolling away"}:null;
  const until=def.contact-(Math.floor(p.age)+1);
  if(until<0)return null;
  if(clears(until) && matKick(m,p)==="Roll"){
    const y=p.angle, x=Math.cos(y)*.92,z=-Math.sin(y)*.92;
    if([-1,1].some(side=>sweptMat(m,p,g.origin,{x:g.origin.x+x*side,z:g.origin.z+z*side})))
      return {kind:"roll",label:"Release steer + Kick to roll · or Hold Guard"};
  }
  if(p.stamina<4)return {kind:"spent",label:"Too tired to roll or block"};
  if(clears(until) && !g.evade)return {kind:"guard",label:p.stamina<5?"Hold Guard · Too tired to roll":"Hold Guard · No room to roll"};
  return {kind:"guard",label:holdingGuard?"Keep holding Guard":"Hold Guard · Too late to roll clear"};
}
