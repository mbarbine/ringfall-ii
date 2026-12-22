// src/ground-strikes.js
// Use the original league contract. The mat clock owns contact, defense and
// release. Old recordings do not opt into the downed-target Throw route.
import {moves} from "./league.js";

export const groundStrikePolicy="throw-mat-v1";

function strike(id,label,kind,zone,reach,impulse,receiver) {
  const move=moves[id],{anticipationDuration:wind,activeDuration:active,recoveryDuration:recover}=move;
  return Object.freeze({
    name:move.displayName,label,kind,zone,reach,impulse,receiver:Object.freeze(receiver),
    event:kind==="heel"?"kick":"punch",cost:move.staminaCost,damage:move.damage,
    range:move.maximumRange,contact:Math.round(60*(wind+active/2)),end:Math.round(60*(wind+active+recover))
  });
}

export const groundStrikes=Object.freeze({
  ground:strike("ground","Heel stomp","heel","body",.59,.76,[.78,3,14,.12,.82]),
  ground_punch:strike("ground_punch","Hammerfist","hammer","body",.68,.66,[.71,2,13,.52,.32]),
  ground_head_bop:strike("ground_head_bop","Double fist","double","head",.72,.91,[.87,3,18,.68,.18])
});

export function groundStrikeChoice(m,f,p,cmd,opt) {
  if(m.options?.groundStrikes!==groundStrikePolicy || m.version!==39 || m.options.mode!=="singles" ||
     m.phase!=="live" || m.result || !opt?.body || f.groundPress || f.wire || p.hp<=0 ||
     cmd.act!=="throw" || cmd.guard || cmd.run || cmd.neutral)return;
  const x=cmd.x??0,z=cmd.z??0;
  if(!Number.isFinite(x)||!Number.isFinite(z))return;
  const id=Math.max(Math.abs(x),Math.abs(z))<.48?"ground_punch":
    Math.abs(x)>=Math.abs(z)?"ground":"ground_head_bop";
  const def=groundStrikes[id],target=opt[def.zone];
  const d=Math.hypot(target.x-f.x,target.z-f.z);
  // Do not slide across a body or chase an opponent who is getting up.
  if(d>=.34 && d<=Math.min(def.range,def.reach+.72) &&
     p.duration-p.age>=def.contact+4 && f.stamina>=def.cost)return id;
}
