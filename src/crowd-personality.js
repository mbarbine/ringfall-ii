// src/crowd-personality.js
import {spectator} from "./audience.js";

const clamp=(value,low=0,high=1)=>Math.max(low,Math.min(high,value));
const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;

// A booking fills four supporter sections without making every neighbour
// identical. These cosmetic identities never draw from the match RNG.
export function crowdIdentity(seed,index,count,seat={}) {
  const fan=spectator(seed,index,Math.max(1,count));
  const x=seat.x??0,z=seat.z??0;
  const section=seat.section??(Math.abs(x)>Math.abs(z)?(x<0?0:1):(z<0?2:3));
  const booking=(Math.imul((seed??0)>>>0,0x45d9f3b)^Math.imul(section+1,0x27d4eb2d))>>>0;
  if(fan.outfit<.58)fan.favorite=booking%Math.max(1,count);
  return {...fan,section,loyalty:.5+.5*fan.look,taste:Math.floor(fan.tint*4),
    patience:.48+.52*fan.outfit,sectionTempo:.145+.009*(section%3)};
}

// The meaning of a reaction follows the resolved participant, not the latest
// attacker. A near fall belongs to the wrestler who actually escaped.
export function crowdSupports(favorite,slot,tag=false) {
  return Number.isInteger(favorite) && favorite>=0 && Number.isInteger(slot) && slot>=0 &&
    (favorite===slot || tag && favorite%2===slot%2);
}

export function crowdMood(cue,fan,tag=false) {
  if(!cue)return "watch";
  const favorite=fan?.favorite;
  const backing=crowdSupports(favorite,cue.supportSlot,tag);
  const opposing=crowdSupports(favorite,cue.opposedSlot,tag);
  if(cue.kind==="miss")return opposing?"relief":backing?"frustration":"gasp";
  if(cue.kind==="block")return backing?"applaud":opposing?"frustration":"respect";
  if(cue.kind==="nearfall")return backing?"relief":opposing?"disbelief":"gasp";
  if(cue.kind==="count")return backing?"count":opposing?"worry":"count";
  if(cue.kind==="rally")return backing?"rally":opposing?"disbelief":"applaud";
  if(cue.kind==="setup" || cue.kind==="flight")return "anticipate";
  if(cue.comeback>.15)return backing?"rally":opposing?"worry":"applaud";
  if(opposing)return "worry";
  if(backing)return "applaud";
  return cue.kind==="gear" || cue.kind==="impact"?"gasp":"watch";
}

// Apply small recognisable poses after the general terrace animation, with
// final joint limits after all idle, impact and allegiance contributions.
export function applyFanEmotion(pose,read,amount=1,reduced=false) {
  if(!read || reduced)return pose;
  // Reject invalid cosmetic scalars independently; preserve other authored cues.
  const gain=clamp(finite(amount),0,1.4),strength=clamp(finite(read.strength)*gain);
  const beat=finite(read.rhythm,.5);
  const mood=read.mood;
  if(mood==="applaud" || mood==="respect" || mood==="relief") {
    const praise=strength*(mood==="respect"?.46:1);
    pose.leftForward+=.29*praise;pose.rightForward+=.32*praise;
    pose.leftYaw+=(.13+.18*beat)*praise;pose.rightYaw-=(.13+.18*beat)*praise;
    pose.leftElbow+=.16*praise;pose.rightElbow+=.19*praise;
    if(mood==="relief")pose.lean+=.12*praise;
  } else if(mood==="rally" || mood==="celebrate") {
    const lift=Math.max(strength,finite(read.celebrate))*(.66+.34*beat);
    pose.right+=.55*lift;pose.rightForward+=.69*lift;
    pose.rightElbow+=.24*lift;pose.lean-=.08*lift;
    pose.leftForward+=.24*lift;pose.leftElbow+=.27*lift;
  } else if(mood==="worry" || mood==="disbelief" || mood==="frustration") {
    const shock=strength*(mood==="worry"?.68:1);
    pose.leftForward+=.67*shock;pose.rightForward+=.74*shock;
    pose.leftElbow+=.68*shock;pose.rightElbow+=.63*shock;
    pose.leftYaw+=.12*shock;pose.rightYaw-=.12*shock;
    pose.lean-=.15*shock;
  } else if(mood==="count") {
    pose.rightForward+=.43*strength;
    pose.rightElbow+=.22*strength;pose.lean+=.08*strength;
  } else if(mood==="anticipate") {
    const anticipation=finite(read.anticipation);
    pose.lean+=.045*anticipation;pose.crouch+=.018*anticipation;
  }
  pose.left=clamp(pose.left,-1.45,1.45);pose.right=clamp(pose.right,-1.45,1.45);
  pose.leftForward=clamp(pose.leftForward,0,2.75);pose.rightForward=clamp(pose.rightForward,0,2.75);
  pose.leftElbow=clamp(pose.leftElbow,0,2);pose.rightElbow=clamp(pose.rightElbow,0,2);
  pose.leftYaw=clamp(pose.leftYaw,-1.1,1.1);pose.rightYaw=clamp(pose.rightYaw,-1.1,1.1);
  pose.lean=clamp(pose.lean,-.48,.44);pose.crouch=clamp(pose.crouch,0,.24);
  pose.rock=clamp(pose.rock,-.22,.22);
  return pose;
}
