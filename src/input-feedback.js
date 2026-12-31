// src/input-feedback.js
import {moves,moveAt} from "./league.js";
import {canGuard} from "./kinetic-recovery.js";
import {inputEffect} from "./input-effect.js";
import {gripDefense} from "./grip-defense.js";
import {gripTicks} from "./chain.js";

// Label the visible command group without changing individual controls.
// A grip can become a submission on the next tick, and a lift can turn
// into a landing or an escape. Name only the pair that already exists.
const pairedActions=new Map([
  ["grip",["held","Grapple actions"]],
  ["held",["grip","Grapple defense"]],
  ["carrier",["carried","Carry actions"]],
  ["carried",["carrier","Carry defense"]],
  ["throw",["thrown","Throw actions"]],
  ["thrown",["throw","Throw defense"]]
]);
export function bindPrimaryContext(game,buttons){
  const base=buttons.getAttribute("aria-label");
  return (m,f,floor)=>{
    const live=m.version===39 && m.phase==="live" && !m.result && !m.intermission && !f.eliminated;
    const pair=live && !floor && !m.pin && !m.lock && !m.standCount && pairedActions.get(f.mode);
    const rival=pair && m.players[f.target];
    const linked=rival && !rival.eliminated && rival.target===f.slot && rival.mode===pair[0];
    const name=linked?pair[1]:live && floor?
      (floor.clutch?"Submission actions":m.pin?"Pin actions":"Ground actions"):base;
    if(linked){
      if(game.dataset.pair!==f.mode)game.dataset.pair=f.mode;
    }else if(game.hasAttribute("data-pair"))game.removeAttribute("data-pair");
    if(buttons.getAttribute("aria-label")!==name)buttons.setAttribute("aria-label",name);
  };
}

// A new tie settles over the first ten ticks. The defender can begin
// fighting it immediately. Keep the initial cue separate from a late
// counter, and never paint a paced bonus as a disabled physical button.
export function gripTap(m,f,battle,paced=false){
  if(m.version!==39||m.phase!=="live"||m.result||m.intermission||m.lock||m.pin||m.standCount||
     f.mode!=="held"||battle?.kind!=="grip"||battle.out)return "";
  const defense=gripDefense(m,f);
  if(!defense.tap)return "";
  // Check both the fighter's escape and the meter being shown. The
  // next whole tick must satisfy the ordinary or paced tap interval.
  if(!Number.isSafeInteger(battle.last))return "";
  const elapsed=Math.floor(m.tick)+1-battle.last;
  if(!defense.escape||elapsed<(paced?6:3))return "release";
  const remaining=battle.remaining;
  return Number.isFinite(remaining)&&remaining<=gripTicks(m)&&remaining>gripTicks(m)-10?"opening":"tap";
}

// Show pressure only for an attack already being performed in local Singles.
// This never looks at the CPU's choice, predicts a hit or reserves a counter.
export function visibleWindup(m,f) {
  if(m.version!==39 || m.phase!=="live" || m.options.mode!=="singles" || m.players.length!==2 ||
     m.pin || m.lock || m.standCount || m.result || m.intermission || f.eliminated)return "";
  const rival=m.players[1-f.slot];
  if(!rival || rival.eliminated || rival.mode!=="attack" || rival.target!==f.slot ||
     rival.outside!==f.outside || rival.hit || !(rival.age>=0))return "";
  const contact=Math.ceil(moveAt(rival.action,m.version)?.anticipationDuration*60);
  if(!(rival.age<contact))return "";
  return f.mode==="ready" && !f.guard && !f.launch && !f.flight && !f.rebound && !f.wire &&
    !f.climb && !f.commit && canGuard(m,f) ? "guard" : "committed";
}

const names={fly:"Fly",kung:"Kung kick",smack:"Smack",slam:"Slam",drag:"Drag",headbutt:"Headbutt",throw:"Throw",punch:"Punch",kick:"Kick",grapple:"Grab",jump:"Jump",action:"Action",dodge:"Dodge",prop:"Gear",corner:"Climb",taunt:"Taunt"};
export function inputCaption(f,tick,lastEventTick=-1) {
  const decision=f.inputFeedback;
  if(!decision || decision.tick<=lastEventTick || tick<decision.tick || tick-decision.tick>24)return "";
  const name=names[decision.act]??"Move";
  if(decision.reason==="hands-full")return "Drop the object to wrestle";
  if(decision.reason==="obstruction")return "Path blocked · Move around the obstacle";
  if(decision.reason==="pursuit")return "Pursuit · Step committed";
  if(decision.reason==="beat-taken")return "Wait for the next beat";
  if(decision.reason==="timing")return "Watch the beat";
  if(decision.reason==="too-fast")return "Space your taps";
  if(decision.reason==="choice-locked")return "Choice already made";
  if(decision.reason==="knockdown")return "Rival down · Tap for a ground attack";
  if(decision.reason==="target-changed")return "Target moved · Reset";
  if(decision.status==="canceled")return name+" canceled";
  if(decision.status==="expired")return name+" expired";
  if(decision.reason==="duplicate")return "";
  if(decision.reason==="interrupted")return "";
  if(decision.status==="queued" && decision.reason==="landing")return "Follow-up queued";
  if(decision.status==="queued")return decision.reason==="grip"?"Release set · Dodge to switch":name+" queued"+(decision.depth>1?" ×"+decision.depth:"");
  if(decision.status==="started"){
    if(tick-decision.tick>=16)return "";
    const effect=inputEffect(decision);
    if(effect&&decision.reason==="struggle"&&Number.isSafeInteger(decision.points)&&Number.isSafeInteger(decision.required))
      return effect+" · "+decision.points+"/"+decision.required;
    return effect||moves[decision.move]?.displayName||name;
  }
  if(decision.reason==="stamina")return "Catch your breath";
  if(decision.reason==="queue-full")return "Finish the current combination";
  if(decision.reason==="busy")return "Recovering";
  if(decision.reason==="expired")return "Opening passed";
  if(decision.reason==="unconfirmed-string")return "Opening missed";
  return "No opening";
}

// Keep a lost wind-up legible through hit stun. The other wrestler's hit
// still has its own feed line. Never infer an interruption from HP alone.
export function interruptedStrike(m,f) {
  const press=f.inputFeedback;
  if(m.version<39 || m.phase!=="live" || (f.mode!=="stun" && f.mode!=="down") || press?.status!=="started" ||
    !["kick","punch","kung","smack","headbutt"].includes(press.act) ||
    press.tick>m.tick || m.tick-press.tick>42)return "";
  const move=moves[press.move];
  if(!move)return "";
  const deadline=press.tick+Math.ceil(move.anticipationDuration*60);
  let stopped=false;
  for(const event of m.events) {
    if(!event.outcome || event.t<press.tick || event.t>m.tick)continue;
    if(event.attacker===f.slot && event.move===press.move)return "";
    if(event.defender===f.slot && event.outcome==="hit" && event.t<=deadline)stopped=true;
  }
  return stopped?names[press.act]+" interrupted"+(f.mode==="stun"?" · Guard, then counter":""):"";
}
