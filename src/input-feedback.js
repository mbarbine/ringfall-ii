// src/input-feedback.js
import {moves} from "./league.js";

const names={fly:"Fly",kung:"Kung kick",smack:"Smack",slam:"Slam",drag:"Drag",headbutt:"Headbutt",punch:"Punch",kick:"Kick",grapple:"Grab",jump:"Jump",action:"Action",dodge:"Dodge",prop:"Gear",corner:"Climb",taunt:"Taunt"};
export function inputCaption(f,tick,lastEventTick=-1) {
  const decision=f.inputFeedback;
  if(!decision || decision.tick<=lastEventTick || tick<decision.tick || tick-decision.tick>24)return "";
  const name=names[decision.act]??"Move";
  if(decision.reason==="clash")return "Clash · Reset";
  if(decision.reason==="pursuit")return "Pursuit · Step committed";
  if(decision.reason==="knockdown")return "Rival down · Tap for a ground attack";
  if(decision.reason==="target-changed")return "Target moved · Reset";
  if(decision.reason==="interrupted")return "";
  if(decision.status==="queued" && decision.reason==="landing")return "Follow-up queued";
  if(decision.status==="queued")return decision.reason==="grip"?"Release set · Dodge to switch":name+" queued"+(decision.depth>1?" ×"+decision.depth:"");
  if(decision.status==="started")return tick-decision.tick<16?
    moves[decision.move]?.displayName??name:"";
  if(decision.reason==="stamina")return "Catch your breath";
  if(decision.reason==="queue-full")return "Finish the current combination";
  if(decision.reason==="busy")return "Recovering";
  if(decision.reason==="expired")return "Opening passed";
  if(decision.reason==="unconfirmed-string")return "Opening missed";
  return "No opening";
}
