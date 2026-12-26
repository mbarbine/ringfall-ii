// src/command-queue.js
// Keep a press and its modifiers together while movement continues to update.
import {directActions} from "./roughhouse.js";
import {moveAt} from "./league.js";
import {amendActionInstance} from "./action-state.js";
import {replacesStrikeTail} from "./strike-chain-policy.js";
export const pressLimit=4;
export const intentCaptureLimit=10;
export const continuationLimit=9;
export function enqueuePress(queue,command,at,limit=pressLimit) {
  if(queue.length>=limit)return false;
  queue.push({command:{...command},at});
  return true;
}

const strike=command=>["punch","kick","grapple"].includes(command.act);
const feedback=(f,tick,act,status,reason,pressedAt=tick)=>{
  f.inputFeedback={tick,pressedAt,act,status,...(reason?{reason}:{})};
};

// Rules 21 puts the startup queue in the authority. Local play, recorded
// commands and room packets therefore share the same acceptance window.
export function commandFor(f,input,tick,rules=21,target=null,releaseChoice=false,prepare=null,lifting=false,gripEdges=false,standingReply=false) {
  if(rules>=39)return continuationCommand(f,input,tick,target,releaseChoice,prepare,lifting,gripEdges,standingReply);
  const queue=f.pendingPresses??(f.pendingPresses=[]);
  const controls={...input,act:null};
  const direct=input.act?{...input,pressedAt:tick}:input;
  if(input.guard || (input.act && !strike(input))) {
    queue.length=0;
    return direct;
  }
  if(f.mode!=="attack" || !f.strikeKey) {
    queue.length=0;
    return direct;
  }
  if(input.act) {
    const accepted=enqueuePress(queue,input,tick,pressLimit-1);
    feedback(f,tick,input.act,accepted?"queued":"rejected",accepted?"startup":"queue-full");
  }
  while(queue.length && tick-queue[0].at>32) {
    const old=queue.shift();
    feedback(f,tick,old.command.act,"rejected","expired",old.at);
  }
  if(!queue.length)return controls;
  if(f.buffer?.link===f.action) {
    // A miss permits its already accepted follow-up, but cannot turn a burst
    // into an unattended string after the failed opening.
    if(f.hit && !f.confirmed) {
      const old=queue.shift();queue.length=0;
      feedback(f,tick,old.command.act,"rejected","unconfirmed-string",old.at);
    }
    return controls;
  }
  if(f.age<3)return controls;
  const next=queue.shift();
  return {...next.command,pressedAt:next.at};
}

// Rules 25. The device queue absorbs a stalled frame. The simulation owns
// a separate four-beat tail so a blocked or missed hand can come back.
export const captureLimit=6;
const taps=new Set(["punch","kick"]);
const upright=new Set(["ready","attack","stun","taunt","dodge","jump"]);
export const standingReplyTarget=(f,target)=>!!target && !target.eliminated &&
  target.outside===f.outside && upright.has(target.mode);
const glyph={punch:"P",kick:"K",grapple:"L",headbutt:"H",kung:"V",smack:"B",slam:"N",drag:"M",fly:"U"};
export const beatLabels=f=>f.pendingPresses?.map(e=>glyph[e.command.requestedAct??e.command.act]??"·").join("");
export function sequence(m,f,p,input) {
  const queue=f.pendingPresses??(f.pendingPresses=[]);
  const tick=m.tick;
  const tap=taps.has(input.act);
  const direct=input.act?{...input,pressedAt:tick}:input;
  const playing=f.mode==="attack" && f.strikeKey && !f.flight && !f.airFrom;
  const away=p && input.run && (p.x-f.x)*input.x+(p.z-f.z)*input.z<-.35;
  const interrupted=input.guard || away || (input.act && !tap);
  const abandon=reason=>{
    if(queue.length) {
      const first=queue[0];
      feedback(f,tick,first.command.act,"rejected",reason,first.at);
      queue.length=0;
    }
  };
  if(!playing || interrupted || f.buffer) {
    abandon("interrupted");
    if(input.guard && f.buffer?.link && !f.buffer.guard)f.buffer=null;
    return commandFor(f,input,tick);
  }
  if(!p || f.target!==p.slot || p.outside!==f.outside || !upright.has(p.mode)) {
    abandon("target-changed");
    // A new deliberate mat input can still be made during late recovery.
    return direct;
  }
  const controls={...input,act:null};
  if(queue[0] && queue[0].target!==p.slot)abandon("target-changed");
  while(queue.length && tick>queue[0].until) {
    const old=queue.shift();
    feedback(f,tick,old.command.act,"rejected","expired",old.at);
  }
  if(tap) {
    const accepted=enqueuePress(queue,input,tick,4);
    if(accepted) {
      const next=queue.at(-1);
      next.target=p.slot;
      // Each entry has its own deadline. Further mashing never extends it.
      next.until=tick+Math.max(50,f.duration-f.age+2)+(queue.length-1)*44;
    }
    feedback(f,tick,input.act,accepted?"queued":"rejected",accepted?"startup":"queue-full");
    f.inputFeedback.depth=queue.length;
    f.inputFeedback.beats=beatLabels(f);
  }
  return controls;
}

// Drain only after the current contact has resolved. A miss costs extra
// recovery and cannot award combo credit. Never change target mid-string.
export function takeBeat(m,f,p,move,link) {
  const queue=f.pendingPresses;
  if(!queue?.length || !f.strikeKey || f.mode!=="attack" || f.buffer)return;
  const next=queue[0];
  if(!p || p.slot!==next.target || !upright.has(p.mode) || f.outside!==p.outside) {
    queue.length=0;
    feedback(f,m.tick,next.command.act,"rejected","target-changed",next.at);
    return;
  }
  const recover=move.category==="quick"?4:7;
  const release=Math.min(f.duration,Math.ceil(link*60)+(f.confirmed?0:recover));
  if(f.age<release)return;
  queue.shift();
  return {...next.command,pressedAt:next.at};
}

const offensiveActions=new Set(["punch","kick","grapple","headbutt","throw",...directActions]);
const offense=act=>offensiveActions.has(act);
const ownsPress=(f,id)=>(f.pendingPresses??[]).some(e=>e.command.pressId===id) ||
  [f.buffer,f.commit,f.inside?.next,f.turnStart?.release,f.rack?.press,
    f.mode==="mat"?f.matPlay?.press:null,f.mode==="mat"?f.matPlay?.freeStrike?.press:null,f.groundPress,...(f.groundPress?.ride??[]),
    ...(f.rideInputs??[]),f.afterThrow?.cmd,f.tieFinish,f.wirePress,f.returnPress,f.weaveReply,f.surge?.origin,f.surge?.leap].some(p=>p?.pressId===id);

const suppliedPress=input=>!!input.act && Number.isSafeInteger(input.pressId) && input.pressId>=0;
const repeatedPress=(f,input)=>suppliedPress(input) &&
  (input.pressId<=(f.lastInputPressId??-1) || f.inputReceipts?.some(r=>r.pressId===input.pressId &&
    ["started","rejected","canceled","expired"].includes(r.status)));
function claimPress(f,input,tick) {
  if(input.cpu)return {...input,pressedAt:tick};
  const supplied=suppliedPress(input),id=supplied?input.pressId:(f.pressSerial??0)+1;
  f.pressSerial=Math.max(f.pressSerial??0,id);
  if(supplied)f.lastInputPressId=id;
  return {...input,pressId:id,pressedAt:tick};
}

// A neutral ownership release is not a new aiming or attack intent. Apply
// this after transport cleaning and before the authority's target/read paths.
const neutralControls=()=>({x:0,z:0,guard:false,run:false,act:null,neutral:true});
export function normalizeAuthorityInput(input,rules) {
  return rules>=39 && input.neutral===true?neutralControls():input;
}

// Immediate authority paths must share the scheduler's physical-edge ownership.
// An unsuccessful attempt leaves the edge available to the ordinary scheduler.
export function consumeImmediatePress(f,input,tick,attempt,status,reason,details={}) {
  if(input.neutral || repeatedPress(f,input) || !attempt())return false;
  inputReceipt(f,tick,claimPress(f,input,tick),status,reason,details);
  return true;
}

// Inside strikes need settled hands; a release retains the full grip contest.
export const gripActionAt=(f,act)=>act==="drag"?f.claspAt??0:["punch","kick"].includes(act)?
  f.claspAt==null?0:f.claspAt+10:f.gripReadyAt??0;

function continuationAt(f) {
  if(f.rules>=39 && f.flight && !f.flight.finish)return f.duration-(f.confirmed?3:0);
  const move=moveAt(f.action,f.rules);
  const recover=f.rules>=39 && f.hit?(move?.category==="quick"?1:3):f.continueRecovery??0;
  const release=Math.min(f.duration,(f.continueAt??f.duration)+(f.confirmed?0:recover));
  if(f.rules<39 || !f.hit || !["quick","heavy"].includes(move?.category) ||
     /jump|running|spear|spinning|tornado|diving|flying/.test(move.id))return release;
  const earliest=Math.ceil(move.anticipationDuration*60)+(move.animationKey==="kick"?5:4)+
    (f.confirmed?0:2)+(move.damage>=14?2:0);
  return Math.min(release,earliest);
}

// A receipt belongs to a physical press. Later queue decisions cannot erase it.
export function inputReceipt(f,tick,command,status,reason,details={}) {
  if(command.cpu)return null;
  const terminal=["started","rejected","canceled","expired"];
  const closed=command.pressId!=null && f.inputReceipts?.findLast(r=>
    r.pressId===command.pressId && terminal.includes(r.status));
  if(closed && terminal.includes(status))return closed;
  const receipt={seq:(f.inputReceiptSeq??0)+1,tick,pressedAt:command.pressedAt??tick,
    pressId:command.pressId??null,act:command.requestedAct??command.act,status,
    ...(reason?{reason}:{}),...details};
  f.inputReceiptSeq=receipt.seq;
  f.inputReceipts=[...(f.inputReceipts??[]).slice(-15),receipt];
  f.inputFeedback=receipt;
  return receipt;
}

export function cancelPresses(f,tick,reason="interrupted") {
  for(const press of [f.surge?.origin,f.surge?.leap])
    if(press)inputReceipt(f,tick,press,"canceled",reason);
  if(f.surge)delete f.surge;
  for(const entry of f.pendingPresses??[])inputReceipt(f,tick,entry.command,"canceled",reason);
  if(f.pendingPresses)f.pendingPresses.length=0;else f.pendingPresses=[];
  if(f.buffer?.pressId!=null)inputReceipt(f,tick,f.buffer,"canceled",reason);
  f.buffer=null;
  if(f.commit?.pressId!=null)inputReceipt(f,tick,f.commit,"canceled",reason);
  if(f.commit)delete f.commit;
  if(f.turnStart?.release?.pressId!=null)inputReceipt(f,tick,f.turnStart.release,"canceled",reason);
  if(f.turnStart?.release)delete f.turnStart.release;
  if(f.inside?.next?.pressId!=null)inputReceipt(f,tick,f.inside.next,"canceled",reason);
  if(f.inside?.next)f.inside={...f.inside,next:null};
  if(f.rack?.press) {
    inputReceipt(f,tick,f.rack.press,"canceled",reason);
    f.rack={};
  }
  if(f.mode==="mat" && f.matPlay?.press) {
    inputReceipt(f,tick,f.matPlay.press,"canceled",reason);
    f.matPlay={...f.matPlay,press:null,queued:null};
  }
  if(f.mode==="mat" && f.matPlay?.freeStrike && reason!=="defense") {
    inputReceipt(f,tick,f.matPlay.freeStrike.press,"canceled",reason);
    f.matPlay={...f.matPlay,freeStrike:null};
  }
  for(const press of [f.weaveReply,f.tieQueue,f.groundPress,...(f.groundPress?.ride??[]),...(f.rideInputs??[])])
    if(press)inputReceipt(f,tick,press,"canceled",reason);
  for(const press of [f.afterThrow?.cmd,f.tieFinish,f.wirePress,f.returnPress])
    if(press)inputReceipt(f,tick,press,"canceled",reason);
  if(f.weaveReply)f.weaveReply=null;
  if(f.tieQueue)delete f.tieQueue;
  if(f.groundPress)delete f.groundPress;
  if(f.rideInputs)delete f.rideInputs;
  if(f.afterThrow)delete f.afterThrow;
  if(f.tieFinish)delete f.tieFinish;
  if(f.wirePress)delete f.wirePress;
  if(f.returnPress)delete f.returnPress;
  if(f.wire?.reply) {
    f.wire={...f.wire};delete f.wire.reply;amendActionInstance(f);
  }
  if(f.releaseMove?.pending){delete f.releaseMove;amendActionInstance(f);}
  if(f.haul){delete f.haul;amendActionInstance(f);}
}

function continuationCommand(f,input,tick,target,releaseChoice,prepare,lifting,gripEdges,standingReply) {
  const attack=act=>offense(act)||(lifting && act==="action")||
    (gripEdges && (act==="action" || act==="corner" || act==="prop" && f.rear && f.inside));
  if(input.neutral) {
    cancelPresses(f,tick,"ownership");f.inputGuard=false;
    return neutralControls();
  }
  // A retransmission may update continuous controls, but cannot issue a new
  // defensive edge or prevent an already booked ordinary strike from releasing.
  const duplicate=repeatedPress(f,input);
  const risingGuard=input.guard && !f.inputGuard;
  f.inputGuard=!!input.guard;
  // Guard on its own cancels offense. With a simultaneous attack it is a
  // move modifier, so repeated Guard+Punch taps retain their booked beats.
  const assistJump=f.surge && input.act==="jump" && !input.guard;
  if(!duplicate && ((risingGuard && !input.act) || (input.act && !attack(input.act) && !assistJump)))cancelPresses(f,tick,"defense");
  const queue=f.pendingPresses??(f.pendingPresses=[]);
  let direct=input;
  if(input.act) {
    if(duplicate) {
      if(!ownsPress(f,input.pressId))inputReceipt(f,tick,input,"rejected","duplicate");
      direct={...input,act:null};
      if(!standingReply && !queue.length && !f.surge)return direct;
    }else direct=claimPress(f,input,tick);
  }
  // An existing Surge must advance even when the new physical edge is a retry.
  // Its input is already quiet, so the original reservation is not booked again.
  if(prepare && (!duplicate || standingReply || f.surge))direct=prepare(direct);
  if(direct.surgeRelease) {
    const {surgeRelease,...command}=direct;
    return command;
  }
  if(f.surge && ["approach","landing"].includes(f.surge.phase))return {...direct,act:null};
  // A rope reply and a visible Sling/Drive choice own this physical edge;
  // neither is a standing recovery strike waiting behind the normal FIFO.
  if(f.wire || releaseChoice && f.mode==="grip" && f.commit?.act==="slam" &&
     !f.rear && !f.inside && !f.haul && !direct.guard && taps.has(direct.act))return direct;
  // Only one plain follow-up can wait behind a retreat or missed grab. Keep the press
  // identity and target, and relinquish it immediately on a new defense.
  if(standingReply && (direct.guard || direct.run || direct.act && !taps.has(direct.act) ||
      !standingReplyTarget(f,target))){
    if(queue.length)cancelPresses(f,tick,direct.guard || direct.run?"defense":"target-changed");
    return direct;
  }
  const recovering=standingReply || f.mode==="stun" && f.duration-f.age<=(f.rules>=39?16:12);
  const striking=f.mode==="attack" && f.strikeKey && (!f.flight || !f.flight.finish) && !f.airFrom;
  const tying=f.mode==="grip";
  const canContinue=f.mode==="ready" || recovering || striking || tying;
  if(!canContinue) {
    if(queue.length)cancelPresses(f,tick,"interrupted");
    return direct;
  }
  const controls={...direct,act:null};
  if(queue.length && (!target && queue[0].target!=null || target &&
      (queue[0].target!==target.slot || target.eliminated ||
       target.outside!==f.outside || !upright.has(target.mode) && !tying)))
    cancelPresses(f,tick,target?.mode==="down"?"knockdown":"target-changed");
  // A new edge may reserve the falling opponent's landing. An older strike
  // tail was cancelled above and can never become an automatic ground move.
  if(target?.mode==="down" && ["punch","kick","grapple","fly"].includes(direct.act))return direct;
  // Expired reservations cannot block a new press or set its grip gate/deadline.
  while(queue.length && tick>queue[0].deadline) {
    inputReceipt(f,tick,queue.shift().command,"expired","interrupted");
  }
  const releaseAge=striking?continuationAt(f):f.duration;
  const gripAt=gripActionAt(f,queue[0]?.command.act??direct.act);
  // advance increments age before releasing stun; dispatch on that same
  // legal tick rather than waiting another fixed simulation step.
  const recoveryEnds=recovering && f.duration>0 && f.age+1>=f.duration;
  const released=!f.commit && (f.mode==="ready" || recoveryEnds || striking && f.age+1>=releaseAge ||
    tying && tick>=gripAt && (!f.rear || !f.turnStart || f.age+1>=19) &&
      (!f.inside || tick>=(f.inside.readyAt??Infinity)));
  if(direct.act && attack(direct.act)) {
    // A different deliberate strike remains an ordered beat even when
    // the current attack has a physical press identity. Only explicit
    // contextual lift/drag choices may replace a homogeneous waiting tail.
    const special=replacesStrikeTail(direct);
    // A named rear release finishes an ordered string, including repeated hands.
    if(special && !(gripEdges && f.rear) && queue.length>1 && taps.has(queue[0].command.act) &&
       queue.every(entry=>entry.command.act===queue[0].command.act)) {
      for(const entry of queue)inputReceipt(f,tick,entry.command,"canceled","changed-move");
      queue.length=0;
    }
    // Recovery may reserve ten attempts; an active attack leaves nine slots.
    const active=striking || f.inside;
    const limit=standingReply?1:continuationLimit+(active?released?1:0:1);
    if(queue.length>=limit)inputReceipt(f,tick,direct,"rejected","queue-full");
    else {
      // This is a bounded safety deadline for an interrupted scheduler, not
      // an expiry while ordinary authored recovery consumes its own budget.
      const ahead=queue.reduce((total,e)=>total+e.budget,0);
      const remaining=striking?Math.max(0,releaseAge-f.age):
        recovering?f.duration-f.age:tying?Math.max(0,(f.inside?.readyAt??gripAt)-tick):0;
      const budget=["grapple","throw","slam","drag"].includes(direct.act)?65:48;
      queue.push({command:direct,at:tick,budget,target:target?.slot??f.target,
        deadline:tick+remaining+ahead+budget+12});
      if(!released || queue.length>1)inputReceipt(f,tick,direct,"queued",striking?"continuation":tying?"grip":"recovery");
    }
    direct=controls;
  }else if(direct.act)return direct;
  if(!released || !queue.length)return controls;
  const next=queue.shift();
  return {...next.command,continuation:striking};
}
