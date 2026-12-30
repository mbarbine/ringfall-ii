// src/combat-presentation.js
// Compact public frames omit the authority's clean-hit flag. Reconstruct only the
// visible strike result needed by the rig, without changing match authority.
import {moveAt} from './league.js';

const outcomes=new Set(['hit','block','evade','miss','short']);

function visibleStrikeResult(frame,f){
 if(f.mode!=='attack'||!f.hit||(f.strikeKey!=='P'&&f.strikeKey!=='K')||
    !Number.isSafeInteger(f.actionInstance)||f.actionInstance<1||
    !Number.isFinite(f.actionStartedAt)||f.actionStartedAt>frame.tick||
    !Number.isInteger(f.target)||frame.players[f.target]?.slot!==f.target||
    !['quick','heavy','flight'].includes(moveAt(f.action,frame.version)?.category))return;
 return presentedStrikeEvent(f,frame.events,frame.tick);
}

// Both clean-hit reconstruction and the striker's recoil must see the last
// resolution for the same action and defender, including a miss or an evade.
export function presentedStrikeEvent(f,events,tick){
 const start=f.actionStart??f.actionStartedAt;
 if(!Number.isFinite(start)||start>tick)return;
 const transition=f.actionTransitions?.findLast(row=>{
  const pose=row.pose??row;
  return pose.actionInstance===f.actionInstance&&(row.tick??row.t)<=tick;
 });
 if(transition){
  const pose=transition.pose??transition;
  if(pose.mode!==f.mode||pose.action!==f.action||pose.target!==f.target||
     pose.actionStartedAt!==f.actionStartedAt)return;
 }
 return events.findLast(event=>outcomes.has(event.outcome)&&
  event.t>=Math.max(start,f.actionStartedAt)&&event.t<=tick&&
  event.attacker===f.slot&&event.defender===f.target&&event.move===f.action&&
  (event.actionInstance==null||event.actionInstance===f.actionInstance));
}

export function combatPresentationFrame(frame){
 if(!(frame.version>=39))return frame;
 let players;
 for(const [index,f] of frame.players.entries()){
  const result=visibleStrikeResult(frame,f);
  if(!result)continue;
  const confirmed=result.outcome==='hit';
  if(f.confirmed===confirmed)continue;
  players??=[...frame.players];
  players[index]={...f,confirmed};
 }
 return players?{...frame,players}:frame;
}
