// Local presentation only. A physical control never reads the opponent's
// intentions or invents a hit because a button went down.
import {groundEventFeedback} from "./ground-move-catalog.js";
import {cueOutcome} from "./phase-maturity.js";
const fit=(n,lower=0,upper=1)=>Math.min(upper,Math.max(lower,n));
const num=(n,fallback)=>Number.isFinite(n)?n:fallback;
const heavy=new Set(["throw","signature","dive-hit","team-finish"]);
const rejected=new Set(["miss","short","evade","evaded","dodge","whiff"]);

function classify(e) {
  if(!e||e.pairRecovery||e.breakfall||e.type==="chain-slam")return null;
  // A nested contact can reject a generic heavy-impact envelope.
  const outer=cueOutcome(e),inner=e.contact?cueOutcome(e.contact):null;
  if(outer==="miss"||inner==="miss"||rejected.has(e.outcome)||rejected.has(e.contact?.outcome))return null;
  const force=fit(num(e.impulse,.78),.2,1);
  const load=fit(num(e.slamPower,num(e.deck?.[2],1.15))/1.6,.35,1);
  if(e.type==="ledge-counter")return ["counter",4.3,54,.29,.65];
  if(e.type==="ledge-check")return ["shoulder",4.2,64,.39,.53];
  if(e.type==="parry")return ["parry",4,27,.13,.82];
  if(e.type==="reversal")return ["reversal",4.3,52,.23,.67];
  if(outer==="block"||inner==="block")return ["guard",2.4,31,.10,.39+.09*force];
  // Only a recorded string move ID can select an authored ground profile.
  const ground=typeof e.move==="string"?groundEventFeedback(e):null;
  if(ground){const [duration,strong,weak]=ground.haptic;return ["ground-"+e.move,4.5+force,duration,fit(strong*(.5+.5*force)),fit(weak*(.6+.4*force))];}
  if(heavy.has(e.type)||num(e.slamPower,0)>0)return ["landing",6+load,Math.round(77+91*load),.49+.48*load,.40+.37*load];
  if(e.outcome!=="hit")return null;
  if(e.mountFinish)return ["ground-finish",5,94,.62+.29*force,.40+.34*force];
  if(e.mat)return ["ground",3.9,43,.39+.38*force,.28+.28*force];
  if(e.flight)return ["moving-impact",5.1,77,.36+.5*force,.31+.39*force];
  if(e.type==="kick")return ["kick",3.85,64,.29+.52*force,.39+.30*force];
  return ["punch",3.7,42,.21+.36*force,.50+.32*force];
}

export function impactPulse(event) {
  const cue=classify(event);
  if(!cue)return null;
  const [kind,,duration,strongMagnitude,weakMagnitude]=cue;
  return {kind,parameters:{startDelay:0,duration,strongMagnitude,weakMagnitude}};
}

// One recent contact per draw. A confirmed slam wins over a simultaneous
// ordinary strike; an unrelated tag or spectator moment cannot shake this pad.
export function chooseImpactHaptic(events,seat,tick) {
  if(!Number.isSafeInteger(seat)||!Number.isFinite(tick))return null;
  let best=null,rank=-Infinity;
  for(const event of events){
    // Recorded authority ticks are nonnegative integers; presentation time
    // may still be fractional during interpolation.
    if(!event||!Number.isSafeInteger(event.t)||event.t<0)continue;
    const age=tick-event.t;
    if(!Number.isFinite(age)||age<0||age>6||
       ((event.attacker??event.slot)!==seat&&(event.defender??event.target)!==seat))continue;
    const cue=classify(event);
    if(cue&&cue[1]>=rank){rank=cue[1];best=event;}
  }
  return best;
}
