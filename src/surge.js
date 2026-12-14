// src/surge.js
// Local player assist. Record its normal, quantized controls so replays need
// neither this state nor the player's current accessibility settings.
import {cleanInput} from "./simulation.js";
import {sample} from "./initiative.js";
import {heldPiece} from "./environment.js";
import {inStride} from "./running.js";
import {rushBook, rushRoute} from "./breakneck.js";
import {actions, matChoice, matTargets} from "./mat-exchange.js";

const controllers=new WeakMap();
const branches={punch:"smack",kick:"kung",grapple:"headbutt",smack:"smack",kung:"kung",headbutt:"headbutt",fly:"fly"};
const labels={smack:"Punch",kung:"Kick",headbutt:"Crossbody",fly:"Fly"};
const ground={punch:"Elbow",kick:"Leg drop",jump:"Mount",fly:"Senton",grapple:"Hair drag"};
const range=(f,p)=>Math.hypot(p.x-f.x,p.z-f.z);
const eligible=(m,f,p)=>m.version>=38 && m.options.mode==="singles" && m.phase==="live" &&
  m.players.length===2 && !m.lock && !m.pin && !m.intermission && !m.standCount &&
  f.outside===p.outside && !heldPiece(m,f.slot) && !f.eliminated && !p.eliminated;
const available=(f,p,d)=>f.mode==="ready" && f.stamina>=23 && d>=2.2 && d<=5.4 &&
  !f.pendingPresses?.length && !f.buffer && ["ready","attack","stun","taunt"].includes(p.mode);

// A neutral call varies by seed and previous launches. Never spend hype on
// autopilot. Prefer a low attack into a guard or a quick hit into a windup.
function neutral(m,f,p,s) {
  const choices=["smack","kung","headbutt"].filter(act=>act!==s.last);
  const counter=p.guard?"kung":p.mode==="attack"?"smack":null;
  return choices.includes(counter)?counter:choices[Math.floor(sample(m,f,s.count,4812)*choices.length)];
}

function stop(s,input) {
  s.play=null;
  return input;
}

function follow(m,f,p,s,input) {
  const play=s.play;
  if(f.mode==="attack" && f.action===play.id && f.confirmed && p.mode==="down")
    play.impact??=m.tick;
  if(play.impact===undefined)
    return f.mode==="attack" && f.action===play.id && !input.act ? input : stop(s,input);
  const age=m.tick-play.impact;
  if(age>40 || p.mode!=="down" || p.wake || p.duration-p.age<24 ||
     !(f.mode==="ready" || (f.mode==="attack" && f.action===play.id)))return stop(s,input);

  // Let the player call one landing during recovery. A roll, reversal,
  // insufficient stamina or a wake-up can still deny it.
  if(input.act) {
    if(age>28 || !Object.hasOwn(ground,input.act))return stop(s,input);
    play.next=input.act;
  }
  if(!play.next)return input;
  // An ordinary Jump can mean Pin. Guard + Punch always means Mount here.
  const cmd=cleanInput(play.next==="jump"?{act:"punch",guard:true}:{act:play.next});
  const id=matChoice(m,f,p,cmd);
  if(id && f.stamina>=actions[id].cost)return stop(s,cmd);
  // Hair drags have shorter reach than drops. Close the last step on foot
  // only if the player has left the stick neutral.
  if(play.next==="grapple" && f.mode==="ready" && !input.x && !input.z) {
    const {head}=matTargets(p), d=range(f,head);
    if(d>2.11)return cleanInput({x:(head.x-f.x)/d,z:(head.z-f.z)/d,run:true});
  }
  return cleanInput({...input,act:null});
}

export function surgeInput(m,input,enabled) {
  const [f,p]=m.players;
  let s=controllers.get(m);
  if(!enabled || !eligible(m,f,p)) {
    if(s)s.play=null;
    return input;
  }
  const d=range(f,p)||.001,x=(p.x-f.x)/d,z=(p.z-f.z)/d;
  if(input.guard || input.x*x+input.z*z<-.42) {
    if(s)s.play=null;
    return input;
  }
  if(!s?.play) {
    // The wide Rush bell puts a stationary opener out of reach. Carry only
    // a neutral first strike into a running route. A direction, guard or
    // manual run still means the player owns their footwork.
    const bell=m.tick===0 && m.options.closeStart && m.options.opening==="rush" &&
      !input.run && !input.x && !input.z && ["punch","kick","smack","kung"].includes(input.act);
    if(!bell && (input.act!=="action" || !input.run))return input;
    if(!available(f,p,d) || m.tick<s?.cooldown)return input;
    if(!s) {
      s={count:0,cooldown:0};
      controllers.set(m,s);
    }
    s.play={start:m.tick,default:neutral(m,f,p,s),bell};
  }
  const play=s.play;
  if(play.id)return follow(m,f,p,s,input);
  const air=f.mode==="jump" && f.jumpRun;
  if(m.tick-play.start>66 || (!air && f.mode!=="ready") ||
     !["ready","attack","stun","taunt"].includes(p.mode))return stop(s,input);
  if(input.act==="jump")play.leap=true;
  else if(Object.hasOwn(branches,input.act))play.branch=branches[input.act];
  else if(input.act && input.act!=="action")return stop(s,input);
  const lateral=input.z*x-input.x*z;
  if(Math.abs(lateral)>.42)play.side=Math.sign(lateral);
  else if(input.x*x+input.z*z>.65)play.side=0;

  const run=cleanInput({x,z,run:true});
  if(!air && play.leap)
    return inStride(f) && d<=2.35 ? {...run,act:"jump"} : run;
  if((air && f.age<5) || (!air && f.runTicks<9) || d>1.82 ||
     (!play.branch && (air?f.age<12:m.tick-play.start<17)))return run;

  const act=play.branch||play.default;
  const cmd=play.side?cleanInput({x:-z*play.side,z:x*play.side,run:true,act}):{...run,act};
  const id=rushRoute(m,f,p,cmd);
  if(!id)return stop(s,play.bell && !input.act?{...run,act}:input);
  s.last=act;
  s.count++;
  s.cooldown=m.tick+120;
  s.play={id};
  return cmd;
}

export function surgeHint(m,enabled) {
  if(!enabled || !m)return "";
  const [f,p]=m.players;
  if(!eligible(m,f,p))return "";
  const s=controllers.get(m),play=s?.play;
  if(!play) {
    if(!available(f,p,range(f,p)))return "";
    if(m.tick<s?.cooldown)return "Surge · "+((s.cooldown-m.tick)/60).toFixed(1)+"s";
    return "Run + Action · Surge";
  }
  if(play.id) {
    if(play.next)return "Surge · "+ground[play.next]+" queued";
    if(play.impact!==undefined && m.tick-play.impact<=28)
      return "Surge · Punch / Kick / Grab / Jump / Fly to follow";
    return f.action===play.id ? rushBook[play.id][0] : "";
  }
  return (play.leap?"Air surge":"Surge")+(play.side?" · Cross":"")+" · "+
    labels[play.branch||play.default]+" · Punch / Kick / Grab / Fly"+(play.leap?"":" / Jump");
}
