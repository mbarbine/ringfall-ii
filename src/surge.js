// src/surge.js
// Record ordinary controls. Current rules own assist choices and every
// dated press in the authority; published rules keep the local wrapper.
import {cleanInput} from "./simulation.js";
import {sample} from "./initiative.js";
import {heldPiece} from "./environment.js";
import {inStride} from "./running.js";
import {rushBook, rushRoute} from "./breakneck.js";
import {actions, matChoice, matTargets} from "./mat-exchange.js";
import {cancelPresses,enqueuePress,inputReceipt,intentCaptureLimit} from "./command-queue.js";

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

// Only the stationary opener gets a run-in. The authority has already
// incremented the tick when scheduling the same physical edge.
function openingStrike(m,input,firstTick) {
  return m.tick===firstTick && m.options.closeStart && m.options.opening==="rush" &&
    !input.run && !input.x && !input.z && ["punch","kick","smack","kung"].includes(input.act);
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
  // Current recordings keep the physical edge. Only the authority expands
  // the assist, so a replay sees the same ownership and cancellation path.
  if(m.version>=39)return enabled && eligible(m,f,p)?{...input,surge:true}:input;
  let s=controllers.get(m);
  if(!enabled || input.neutral || !eligible(m,f,p)) {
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
    const bell=openingStrike(m,input,0);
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

// A Surge owns ordinary dated commands, not another input buffer. The
// approach may hold the existing FIFO for at most 66 ticks; after takeoff
// its remaining presses obey the ordinary contact/recovery scheduler.
function reserve(m,f,p,play,input,reason) {
  const queue=f.pendingPresses??(f.pendingPresses=[]);
  const held=Number(!!play.origin)+Number(!!play.leap);
  if(!enqueuePress(queue,input,m.tick,intentCaptureLimit-held)) {
    inputReceipt(f,m.tick,input,"rejected","queue-full");return false;
  }
  Object.assign(queue.at(-1),{budget:48,target:p.slot,
    deadline:play.until+queue.length*48+12});
  inputReceipt(f,m.tick,input,"queued",reason,{depth:queue.length});
  return true;
}
const quiet=input=>({...input,act:null});
const released=command=>({...command,surgeRelease:true});

export function surgeCommand(m,f,p,input) {
  if(m.version<39)return input;
  let play=f.surge;
  const stop=reason=>{
    if(play)cancelPresses(f,m.tick,reason);
    return input;
  };
  if(!input.surge || !p || !eligible(m,f,p))return stop("ownership");
  const d=range(f,p)||.001,x=(p.x-f.x)/d,z=(p.z-f.z)/d;
  if(input.neutral || input.guard || input.x*x+input.z*z<-.42)
    return stop(input.neutral?"ownership":input.guard?"defense":"retreat");
  if(play && play.target!==p.slot)return stop("target-changed");
  const memory=f.surgeBook??{count:0,cooldown:0};
  if(!play) {
    const bell=openingStrike(m,input,1);
    if((!bell && (input.act!=="action" || !input.run)) || !available(f,p,d) || m.tick<memory.cooldown)return input;
    f.surgeBook=memory;
    play=f.surge={phase:"approach",start:m.tick,until:m.tick+66,target:p.slot,
      default:neutral(m,f,p,memory)};
    // The bell strike is itself the first branch. Reserve it once below
    // instead of issuing two receipts for the same physical button.
    if(!bell) {
      play.origin={...input};
      inputReceipt(f,m.tick,input,"queued","surge-approach");
    }
  } else if(play.phase==="follow") {
    if(f.mode==="attack" && f.action===play.id && f.confirmed && p.mode==="down")
      play.impact??=m.tick;
    if(play.impact===undefined) {
      if(f.mode!=="attack" || f.action!==play.id){delete f.surge;return input;}
      return input;
    }
    const age=m.tick-play.impact;
    if(age>40 || p.mode!=="down" || p.wake || p.duration-p.age<24) {
      delete f.surge;return input;
    }
    if(input.act && age<=28 && input.act==="jump")
      return {...input,act:"punch",guard:true,run:false,requestedAct:"jump"};
    if(input.act==="grapple" && age<=28 && !input.x && !input.z &&
       !matChoice(m,{...f,mode:"ready"},p,input)) {
      const head=matTargets(p).head,gap=range(f,head);
      if(gap>2.11 && gap<=2.6) {
        play.phase="landing";play.until=play.impact+40;
        play.landingFrom={x:f.x,z:f.z};
        reserve(m,f,p,play,input,"landing-approach");
        return quiet(input);
      }
    }
    return input;
  }
  if(play.phase==="landing") {
    if(m.tick>play.until || p.mode!=="down" || p.wake ||
       !["ready","attack"].includes(f.mode))return stop("landing-unavailable");
    if(input.x || input.z)return stop("steering");
    if(input.act) {
      if(!Object.hasOwn(ground,input.act))return stop("changed-move");
      reserve(m,f,p,play,input,"landing-approach");
    }
    const queue=f.pendingPresses??[],next=queue[0]?.command;
    if(!next){delete f.surge;return input;}
    if(f.mode!=="ready")return quiet(input);
    const id=matChoice(m,f,p,next);
    if(id) {
      queue.shift();play.phase="follow";
      return released({...next,surge:true,run:false});
    }
    const head=matTargets(p).head,gap=range(f,head);
    // A landing can settle away during attack recovery. Permit one actual
    // step from the booked position, never an expanding chase or reach.
    if(range(f,play.landingFrom)>=.8)return stop("landing-unavailable");
    return cleanInput({x:(head.x-f.x)/gap,z:(head.z-f.z)/gap,run:true},m.version);
  }
  const air=f.mode==="jump" && f.jumpRun;
  if(m.tick>play.until || (!air && f.mode!=="ready") ||
     !["ready","attack","stun","taunt"].includes(p.mode))return stop("interrupted");
  if(input.act==="jump") {
    if(air || play.leap)inputReceipt(f,m.tick,input,"rejected",air?"airborne":"jump-queued");
    else if((f.pendingPresses?.length??0)+Number(!!play.origin)>=intentCaptureLimit)
      inputReceipt(f,m.tick,input,"rejected","queue-full");
    else {
      play.leap={...input};
      inputReceipt(f,m.tick,input,"queued","surge-jump");
    }
  } else if(Object.hasOwn(branches,input.act)) {
    if(play.origin) {
      inputReceipt(f,m.tick,play.origin,"started","surge-approach",{move:"run",target:p.slot});
      delete play.origin;
    }
    reserve(m,f,p,play,input,"surge-branch");
  } else if(input.act && input.act!=="action")return stop("changed-move");
  const lateral=input.z*x-input.x*z;
  if(Math.abs(lateral)>.42)play.side=Math.sign(lateral);
  else if(input.x*x+input.z*z>.65)play.side=0;
  const run=cleanInput({x,z,run:true},m.version);
  if(!air && play.leap) {
    if(!inStride(f) || d>2.35)return run;
    const leap=play.leap;delete play.leap;
    play.jumpPressId=leap.pressId;play.leaped=true;
    return released({...leap,...run,act:"jump",surge:true});
  }
  const queue=f.pendingPresses??[],branch=queue[0]?.command;
  if((air && f.age<5) || (!air && f.runTicks<9) || d>1.82 ||
     (!branch && (air?f.age<12:m.tick-play.start<17)))return run;
  const original=branch??play.origin;
  if(!original)return stop("interrupted");
  const act=branch?branches[branch.act]:play.default;
  const aim=play.side?cleanInput({x:-z*play.side,z:x*play.side,run:true},m.version):run;
  const command={...original,...aim,act,surge:true,requestedAct:original.requestedAct??original.act};
  const id=rushRoute(m,f,p,command);
  if(!id)return stop("unavailable");
  if(branch)queue.shift();else delete play.origin;
  memory.last=act;memory.count++;memory.cooldown=m.tick+120;
  play.phase="follow";play.id=id;
  return released(command);
}

function authorityHint(m,f,p) {
  const play=f.surge;
  if(!play) {
    if(!available(f,p,range(f,p)))return "";
    const remaining=(f.surgeBook?.cooldown??0)-m.tick;
    return remaining>0?"Surge · "+(remaining/60).toFixed(1)+"s":"Run + Action · Surge";
  }
  if(play.phase==="landing" || f.groundPress)
    return "Surge · "+(ground[f.groundPress?.requestedAct??f.pendingPresses?.[0]?.command.act]??"Landing")+" queued";
  if(play.phase==="follow") {
    if(play.impact!==undefined && m.tick-play.impact<=28)return "Surge · Punch / Kick / Grab / Jump / Fly to follow";
    return f.action===play.id?rushBook[play.id][0]:"";
  }
  const branch=f.pendingPresses?.[0]?.command;
  return (play.leap || play.leaped?"Air surge":"Surge")+(play.side?" · Cross":"")+" · "+
    labels[branch?branches[branch.act]:play.default]+" · Punch / Kick / Grab / Fly"+(play.leap || play.leaped?"":" / Jump");
}

export function surgeHint(m,enabled) {
  if(!enabled || !m)return "";
  const [f,p]=m.players;
  if(!eligible(m,f,p))return "";
  if(m.version>=39)return authorityHint(m,f,p);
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
