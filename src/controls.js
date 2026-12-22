import {guardStatus} from "./guard-response.js";
import {responsive,canGuard,standingReplyWindow} from "./kinetic-recovery.js";
import {standingReplyTarget} from "./command-queue.js";
import {liftCounter,signatureCue} from './signature-cue.js';
import {freeMountCue,recoveryLink,mountBudget,mountCosts,freeEscapeOpen,freeMountReversalOpen} from "./free-mount.js";
// src/controls.js
import {ropeAdvice} from "./rope-exchange.js";
import {archivedGuidance} from "./archive/guidance.js";
import {airChoice,canFlyGrab,flightProfile,sprintKick} from "./breakaway.js";
import {liveStruggle} from "./struggle.js";
import {canRearHold} from "./grip-control-labels.js";
import {gripDefense} from "./grip-defense.js";
import { counterWindow } from "./infighting.js";
import { canKickOut, kickWindow, kicksRequired } from "./pin.js";
import { canWriggle, landings, releaseTick } from "./carry.js";
import { equipment, heldPiece } from "./environment.js";
import { hasReserve } from "./endurance.js";
import { runningPunch,runLabel } from "./run-choice.js";
import { inStride, canDrive } from "./running.js";
import { cutsTable, tableOnFloor } from "./table.js";
import { venues, moves, moveAt } from "./league.js";
import { bridgeOpen, canTurnUp, matOption, actions, blows } from "./mat-exchange.js";
import { canSnare } from "./scramble.js";
import { weaving, weaveTicks, returnPreview, returnOptions, rehearsing, parryTicks, returnTicks } from "./parry.js";
import { canCover, nearest, payableSlam } from "./simulation.js";

// A parried flight can be caught on steps 1 through 16. A weave only
// opens the regular reply. Keep the choice in world axes like Slam.
export function catchPreview(m,f,p,aim={}) {
  if(m.version<34 || !p?.flight || !f.guardContact?.parry || !returnPreview(m,f,p) ||
     m.tick-f.guardContact.t>=16 || heldPiece(m,f.slot) ||
     (m.table && tableOnFloor(m,f) && cutsTable(m.table,f,p)))return;
  const id=aim.z<-.44?"eagle_suplex":aim.x<-.44?"tide_side_toss":"crater_spinebuster";
  if(f.stamina>=moves[id].staminaCost)return moves[id].displayName;
}

// The advice follows the simulation clock through slow motion and pauses.
export function parryAdvice(m,f,keys,mobile,axes) {
  const archived=archivedGuidance(m.version);
  if(archived)return archived.parryAdvice(m,f,keys,mobile,axes);
  if(m.version<14)return;
  const rival=nearest(m,f);
  const guard=mobile?"Guard":"Guard (I / RB)";
  if(returnPreview(m,f,rival)) {
    const button=action=>Object.keys(keys).find(k=>keys[k]===action)?.replace(/^(Key|Digit)/,"");
    const {punch,kick}=returnOptions(m,f,axes);
    const caught=catchPreview(m,f,rival,axes);
    const drag=f.stamina>=moves.arm_drag.staminaCost &&
      !(m.table && tableOnFloor(m,f) && cutsTable(m.table,f,rival));
    const slam=caught??(drag && m.version>=39 && !heldPiece(m,f.slot) &&
      payableSlam(m,f,axes??{},10)?"Arm drag":null);
    const cue=caught?(mobile?"Slam":(button("slam")??"Slam")+" · Slam")+" → "+caught+" · "+punch.label+" / "+kick.label:
      mobile?"Counter · "+punch.label+", "+kick.label+(drag?" or Drag":""):
      button("punch")+" / A "+punch.label+" · "+button("kick")+" / B "+kick.label+(drag?" · "+button("grapple")+" / X Drag":"");
    return {cue,stage:"reply",caught,drag,slam,punch:punch.label,kick:kick.label,fill:(f.guardContact.until-m.tick)/returnTicks};
  }
  if(m.options.mode==="singles" && f.mode==="dodge" && f.guardContact?.evaded){
    const status=guardStatus(m,f);
    if(status)return {cue:status+" · Queue Punch, Kick or Grab"};
  }
  if(!rehearsing(m) || !rival)return;
  if(weaving(m) && !f.returning) {
    const left=rival.mode==="attack"?Math.ceil(moveAt(rival.action,m.version).anticipationDuration*60)-rival.age:0;
    if(f.guardContact?.evaded && f.mode==="dodge")return {cue:"Queue Punch, Kick or Grab"};
    if(f.mode==="ready" && left>0 && left<=weaveTicks)
      return {cue:"Move sideways + Dodge now",stage:"catch",fill:left/weaveTicks};
    return {cue:"Wait for green · Dodge across the attack",stage:"watch",fill:0};
  }
  if(f.returning)return {cue:"Watch the landing"};
  if(rival.mode==="attack" && !rival.hit) {
    const left=Math.ceil(moveAt(rival.action,m.version).anticipationDuration*60)-rival.age;
    if(left>0 && left<=parryTicks)return {cue:"Tap "+guard+" now",stage:"catch",fill:left/parryTicks};
    if(left>0)return {cue:"Wait for green",stage:"watch",fill:(left-parryTicks)/10};
  }
  if(f.guard)return {cue:"Release Guard · Wait for green"};
  if(f.mode==="stun" || f.mode==="down")return {cue:"Caught · Try a little earlier"};
  return {cue:"Tap "+guard+" on green · Then Punch, Kick or Grab"};
}

export function runwayAdvice(m,p,keys,mobile) {
  const archived=archivedGuidance(m.version);
  if(archived)return archived.runwayAdvice(m,p,keys,mobile);
  const other=m.players[1];
  const gap=Math.hypot(p.x-other.x,p.z-other.z);
  if ((other.x-p.x)*p.vx+(other.z-p.z)*p.vz<-.45)
    return gap<2.95 ? "Back up to 3 m · "+gap.toFixed(1)+" m" : "Turn and sprint toward them";
  const [id,act,label]=[
    ["rebound","punch","Line"], ["jumping_knee","kick","Knee"], ["spear","grapple","Spear"],
  ].find(([id])=>!m.runway.includes(id)) ?? [];
  if (!id || p.mode!=="ready") return;
  if (other.mode!=="ready") return "Back up while they recover";
  if (id==="spear" && p.coast && !canDrive(p,gap)) return "Back up and keep sprinting through the grab";
  if (inStride(p) && !p.guard) {
    if (gap>1.64) return "Keep running";
    const key=Object.keys(keys).find(k=>keys[k]===act)?.replace(/^Key/,"");
    return mobile ? "Tap "+label+" now" : label+" now · "+key+" / "+({punch:"A",kick:"B",grapple:"X"})[act];
  }
  if (p.runTicks>0) return "Keep sprinting toward them";
  if (gap<2.95) return "Back up to 3 m · "+gap.toFixed(1)+" m";
  return mobile ? "Push the stick all the way toward them" : "Sprint toward them · Shift / L3";
}

// Use the same eligibility checks for the prompt and the resulting action.
import {groundedDefenseCue} from "./grounded-defense-cue.js";
import {groundEntryAdvice} from "./ground-control-preview.js";
import {matKick} from "./mat-exchange.js";
export function guidance(m, f, keys, aim={},target) {
  const archived=archivedGuidance(m.version);
  if(archived)return archived.guidance(m, f, keys);
  const button = action => Object.keys(keys).find(code=>keys[code]===action)?.replace(/^(Key|Digit)/,"");
  const action = button("action"), grab = button("grapple"), punch = button("punch");
  const other = target??nearest(m,f);
  const window=liftCounter(m,f);
  if(window){
    const counter=window==="open";
    return {action:"Action",grab:counter?"Counter":"Wait",counter,guard:"Guard",
      punch:"Punch",kick:"Kick",defense:"Grab",cue:counter?"Grab now to reverse the lift":"Watch for the lift counter"};
  }
  // In the corner lesson the objective is the pin. A second route opens
  // after the receiver settles, but must not overwrite the live cover cue.
  const finishCorner=m.options.mode==="training" && m.options.drill==="corner" &&
    canCover(m,f,other);
  const opt=finishCorner?undefined:matOption(m,f,other);
  if(opt || f.matPlay) {
    if(m.version>=39 && opt?.body && !f.matPlay)return {
      mat:true,action:canCover(m,f,other)?"Cover":"Action",guard:"Guard",open:false,
      ...groundEntryAdvice(m,f,other,aim)
    };
    const defend=f.mode==="grounded", play=f.matPlay;
    if(m.version===39 && play?.id==="mount" && play.freestyle){
      const cue=freeMountCue(m,f.slot,defend),tick=Math.floor(f.age)+1;
      const escape=defend && freeEscapeOpen(f,play,tick);
      const reverse=defend && freeMountReversalOpen(f,play,tick);
      const budget=defend?0:mountBudget(f);
      return {mat:true,cue,defense:cue,guard:"Guard",open:!!(escape||reverse||budget>=mountCosts.punch),
        action:escape?"Escape":"Wait",
        grab:defend?(reverse?"Guard + Grab":escape?"Escape":"Wait"):
          play.bridge?"Wait":play.freeHold?"Release":!recoveryLink(f,play,tick)&&budget>=mountCosts.grapple?"Hold":"Wait",
        punch:budget>=mountCosts.punch?"Head strike":"Wait",
        kick:defend?(matKick(m,f)??"Wait"):budget>=mountCosts.kick?"Body hook":"Wait"};
    }
    const mount=play?.id==="mount" && f.age>=actions.mount.contact;
    const next=mount && blows.find(n=>n>f.age);
    const open=!!next && next-f.age<=11;
    const mountedAttacker=m.version>=39 && !defend && play?.id==="mount" && !play.bridge && !play.evade;
    const mountBeat=mountedAttacker && blows.some(n=>n>f.age);
    const canBufferMount=m.options.mode!=="training" || m.options.drill==="thunder";
    const mountChoices=mountBeat && (play.landed || canBufferMount);
    const pending=mountChoices ? [
      ...(play.queued>f.age?[play.body]:[]),
      ...(f.rideInputs??[]).map(input=>input.body),
    ] : [];
    const choiceCue=pending.length?pending.map(body=>body?"Body":"Head").join(" › ")+" queued"+(canBufferMount?" · Dodge clears uncommitted taps":""):
      !canBufferMount && open ? "Punch now for a head strike · Kick for a body hook" :
      "Punch: Head strike · Kick: Body hook · Choose either";
    const mountedCue=play?.bridge?"Losing the mount":!play?.landed ? "Recovering from the pounce" :
      m.version>=31 && play.queued>f.age && f.rideInputs?.length ?
        [play.body,...f.rideInputs.map(p=>p.body)].map(b=>b?"Body":"Head").join(" › ")+" · Dodge cancels" :
      play.queued>f.age ? (play.body?"Body hook queued":"Punch queued") : next ?
        (m.version>=31 && (m.options.mode!=="training" || m.options.drill==="thunder")?"Punch head · Kick body · Alternate all three":open?"Punch now":"Punch to queue") : "Finishing the mount";
    const defense=defend && groundedDefenseCue(m,f,f.guard);
    const escape=defense && defense.kind!=="roll"?null:defend && matKick(m,f);
    const lowEscapeStamina=m.version>=39 && defend && mount && next && !open && f.stamina<6;
    const mountRecovery=defend && play.id==="mount" && (play.evade && f.age>=actions.mount.contact || play.bridge);
    const cue=mountRecovery?(play.bridge?"Bridge escape · Get ready":"Pounce avoided · Recovering"):defense?.label ?? (escape && escape!=="Bridge"?"Kick · "+escape+" now":defend ? play.bridge?"Bridge escape · Get ready":bridgeOpen(m,f)?"Guard + Grab · Bridge out":mount ? (open?"Guard the strike":next?(lowEscapeStamina?(f.stamina>1?"Hold Guard · Escape needs stamina":"Escape needs stamina"):"Grab to escape"):"Mount ending") :
      play.id==="hair_drag" && f.age>=20 && f.age<46?"Grab to break the grip":"Dodge early or hold Guard" :
      mountChoices ? choiceCue : mount ? mountedCue : play?.rise?"Stand into rear control · Guard + Action for clutch":play ? actions[play.id].name :
      opt.axis?"Grab feet to pull out · Action to return":
      opt.drag && canTurnUp(m,f,other) && f.guard?"Grab to stand behind · Punch to mount · Kick to plunge":
      "Punch elbow · Kick leg · Guard + Kick plunge · Guard + Punch mount"+(opt.drag?" · Grab hair":""));
    return {mat:true,cue,action:opt?.axis?"Return":canCover(m,f,other)?"Cover":defend?(escape==="Roll"?"Roll":"Wait"):"Action",
      grab:opt?.axis?"Pull out":opt?.drag?"Drag":defend?(escape==="Bridge"?"Guard + Grab":escape==="Kick off"||escape==="Break"?"Escape":"Wait"):"Grab",
      punch:mountChoices?"Head strike":opt?.body?(f.guard?"Mount":"Elbow"):"Punch",
      kick:mountRecovery?"Wait":defend && m.version>=38 ? escape || (open?"Guard now":"Wait") : (mountChoices || m.version<39 && mount && !defend && next && !play.bridge && m.version>=28)?"Body hook":opt?.body?(f.guard?"Plunge":"Leg drop"):"Kick",
      guard:"Guard",defense:cue,open};
  }
  if(m.version>=39 && (f.mode==="grip" || f.mode==="held")) {
    const held=f.mode==="held",defense=held?gripDefense(m,f):null;
    const counter=!!defense?.caught;
    const b=held?m.players[f.target]?.inside:f.inside;
    const acquiring=!held && m.tick<(f.gripReadyAt??0);
    const linked=f.insideLink?.until>=m.tick?f.insideLink:null;
    const beat=b??linked;
    const stage=acquiring?"Securing grip":f.rear?"Rear control":"Tie-up secured";
    const drill=m.options.mode==="training"?m.options.drill:null;
    const lesson=drill==="wreckage"?"Lift / Gear · Shoulder the opponent":
      ["switch","pressure"].includes(drill)?f.rear?
        drill==="pressure"?"Guard + Action to hold · Tap Action on each cue":
          "Release the stick · Throw or Action for the bridging suplex":
        "Dodge to switch behind":
      drill==="corner"?"Corner · Send them to the post":
      drill==="whip"?"Hold Run + Grab · Send them to the ropes":
      drill==="throw"?"Throw or Action · Then cover beside the downed partner":null;
    // Keep the live lesson and confirmed link visible when the generic tie
    // advice replaces the main coach text. Punch and Kick need no Guard.
    const instruction=f.gripLink==="inside"?"Inside 3/3 · Throw or Action for the chain finish":
      b?.outcome==="block"?"Blocked · Punch or Kick to restart · Throw or Action to release":
      b?.outcome==="short"?"Missed · Punch or Kick to restart · Throw or Action to release":
      beat?"Inside "+Math.min(3,beat.chain)+"/3 · Punch or Kick to link · Throw or Action to release":
      acquiring?"Punch, Kick or Throw can queue":
      lesson?lesson:
      drill==="inside"?"Link three hits with Punch or Kick":
      f.rear?"Throw · Neutral German · Forward Nelson · Side Olympic":
      "Punch hand · Kick knee · Throw or Action · Grab releases · Dodge switches";
    const guarding=aim.guard??f.guard;
    const finish=signatureCue(m,f,guarding);
    const cue=held?defense.cue:
      stage+" · "+instruction+(finish&&!lesson?" · Action for "+finish.displayName:"");
    return {tie:true,gripLesson:!held && (!!lesson || drill==="inside"),cue,action:held?"Escape":finish?"Finish":guarding && f.rear?
      (canRearHold(m,f)?"Hold":"Release Guard"):guarding?"Takedown":"Throw",
      grab:held?(counter||defense.reverse?"Counter":"Escape"):"Release",guard:"Guard",defense:counter?"Counter now":"Guard",counter,guardCue:!!(defense?.guard||defense?.reverse),
      punch:"Punch",kick:"Knee"};
  }
  if(m.version>=23 && !f.rear && (f.mode==="grip" || f.mode==="held") &&
     (m.options.mode!=="training" || m.options.drill==="inside")) {
    const b=f.mode==="grip"?f.inside:m.players[f.target]?.inside;
    const counter=counterWindow(m,f,Math.floor(m.tick)+1);
    const linked=f.insideLink?.until>=m.tick;
    const finish=f.gripLink==="inside";
    const cue=f.mode==="held" ?
      counter?"GRAB NOW · Guard + Grab to take control":
      b?"Guard the strike · Grab after a block":"Grab to escape · Guard + Grab to reverse":
      m.version>=37 && m.options.mode!=="training" ?
        (b?.outcome==="block"?"Blocked · Watch for a reversal":(b?"Inside "+b.chain+"/5 · ":"")+"Punch or Knee · Grab or Slam to throw"):
      finish?"Chain finish · Release Guard and press Punch or Kick":
      b?.outcome==="block"?"Blocked · Queue a throw or switch":
      b || linked ? "Inside "+(b?.chain??f.insideLink.chain)+"/3 · Guard + Punch or Kick to link · Grab to throw":
      f.gripSpent?"Grab to throw · Dodge to switch behind":
      m.options.drill==="inside"?"Guard + Punch or Kick · Link three hits":
      "Steer the tie · Guard + Punch or Kick inside · Grab to throw";
    return {tie:true,cue,action:"Action",grab:f.mode==="held"?"Counter":"Throw",
      guard:"Guard",defense:counter?"Counter now":"Guard",counter,
      punch:"Punch",kick:"Kick"};
  }
  const snare = canSnare(m,f,other);
  const v = venues[m.options.venue];
  // Climb is labelled only where Action would actually climb: the
  // authority's perch test (simulation, key "action") and
  // contextualChoice both use the 0.65 corner band. The wider 0.96 band
  // exits, covers or idles instead, so it must not promise a climb.
  const corner = v.ring && Math.abs(f.x)>v.x-.65 && Math.abs(f.z)>v.z-.65;
  const ready = f.mode==="ready";
  const sprint = ready && !f.guard && inStride(f) && !!other && f.outside===other.outside;
  const running=sprint?runningPunch(m,f,other):null;
  const spear = sprint && m.version>=8 && canDrive(f,Math.hypot(f.x-other.x,f.z-other.z));
  const up = m.version>=8 && f.mode==="down" && !m.standCount;
  const cover = ready && canCover(m,f,other);
  let cue = "";
  const spring=m.version>=24 && up && !f.wake && f.age>=25 && other?.mode==="ready" && f.hp>5 &&
    other.outside===f.outside && Math.hypot(f.x-other.x,f.z-other.z)<1.56 && f.stamina>=12;
  const leap=m.version>=24 && f.mode==="jump";
  const aimed=m.version>=39 && m.options.mode!=="training";
  const runningKick=sprint && sprintKick(m,f,other,aimed?aim:{});
  const airName=(act,fallback)=>{
    if(!aimed||!other)return fallback;
    const id=airChoice(f,other,{...aim,act});
    const base=act==="kick"?"switch_air_kick":"vault_high_cross";
    const move=flightProfile(f.stamina<flightProfile(id).cost?base:id);
    return f.stamina>=move.cost?move.name:fallback;
  };
  const rope=ropeAdvice(m,f,other);
  const catchable=canFlyGrab(m,f,other) && !heldPiece(m,f.slot);
  const live=m.phase==="live" && !m.intermission && !m.pin && !m.lock && !m.standCount && !m.result && !f.eliminated;
  const tiredGuard=live && ready && responsive(m) && !f.guard && (aim.guard??f.guardHeld) &&
    !canGuard(m,f) && !f.launch && !f.wire && !f.rebound;
  if(rope)cue=rope.cue;
  else if(tiredGuard)cue=aim.run?"Guard down · Release Run to recover":"Guard down · Stand or walk to recover";
  else if(live && standingReplyWindow(m,f,other) && !aim.guard && !aim.run && standingReplyTarget(f,other)){
    const waiting=f.pendingPresses?.[0];
    if(!waiting)cue="Queue Punch or Kick";
    else if(waiting.target===other.slot)
      cue=(waiting.command.act==="punch"?"Punch":"Kick")+" queued · Guard cancels";
  }
  else if(catchable)cue="Punch or Kick in flight · Grab for a flying throw";
  else if(leap)cue="Punch or Kick in the air · Steer across to turn";
  else if(up && m.version>=38 && !f.wake && !m.standCount && !m.pin && m.options.mode!=="training")
    cue=(f.crawl?.weight?"Crawling":"Steer to crawl")+" · "+action+" / Y Get Up"+(spring?" · Kick to sweep":"");
  else if(spring)cue="Punch to spring up · Kick to sweep · Action to roll";
  else if(m.version>=24 && f.mode==="perched")cue=(other?.mode==="down"?"Rival down · ":"")+
    "Punch: elbow · Kick: flying kick · Grab: splash · Jump: dive · Action: climb down";
  else if (up) cue = f.wake ? "Getting up · Hold I / RB to guard" :
    action+" / Y Get Up · Steer to roll · Hold I / RB to guard";
  else if (snare) cue = "Ringside · "+grab+" / X Grab feet · "+action+" / Y Return";
  else if (f.mode==="caught") cue = f.age<=24 ? "Hold I / RB or Dodge to slip the catch" : "Pulled off balance";
  else if (f.mode==="perched") cue = m.version>=9 ?
    punch+" Elbow · "+grab+" Splash · Kick or Jump to dive" : punch+" / A Elbow drop · Kick or Jump to dive";
  else if (sprint && !f.launch) cue = punch+" / A "+(running==="rebound"?"Clothesline":running==="diving_forearm"?"Diving Forearm":"Flying Uppercut")+" · Hold I / RB to guard";
  else if (ready && !f.outside && !cover && !m.pin && !m.lock && !m.standCount &&
      m.options.mode!=="training" && m.version>=8 && f.guard)
    cue = (guardStatus(m,f)??"Guard up")+" · "+grab+" / X Headbutt · Release Guard to run";
  return {
    cue, ...(rope?{rope}:{}),
    action: up ? "Get up" : m.pin?.defender===f.slot ? "Kick out" : cover ? "Cover" :
      ready && f.outside ? "Return" : ready && corner ? "Climb" : "Action",
    grab: catchable?"Catch":f.mode==="perched" && m.version>=9 ? "Splash" : spear ? "Spear" : snare ? "Grab feet" : f.mode==="held" ? "Counter" :
      ready && f.guard && m.version>=8 ? "Headbutt" : "Grab",
    punch: rope?.strike?rope.name:leap?airName("punch","Air fist"):spring?"Rise":f.mode==="perched" ? "Elbow" : sprint ? runLabel[running] : "Punch",
    kick: rope?.strike?rope.name:leap?airName("kick","Air kick"):spring?"Sweep":f.mode==="perched"?"Flying kick":runningKick==="runway_kick"?"Dropkick":runningKick==="pendulum_sweep"?"Sweep":sprint && m.version>=8 ? "Knee" : "Kick",
    guard: f.mode==="caught" ? "Escape" : "Guard",
    ...(tiredGuard?{tiredGuard:true}:{}),
    defense: guardStatus(m,f) ?? (f.guard ? "Guard up" : tiredGuard ? "Guard down" : "I / RB Guard")
  };
}

// Use the same timing boundaries as the authority. The cue describes
// the next sampled tick, including the last legal response on a tie.
export function carryAdvice(m,p,keys,mobile,guard,surface) {
  if(m.version<17)return;
  if(m.options.mode==="training" && m.options.drill==="escape" && ["ready","held"].includes(p.mode))
    return {cue:"Let the partner lift you · Wait for green"};
  if(!p.rack)return;
  const button=act=>Object.keys(keys).find(k=>keys[k]===act)?.replace(/^(Key|Digit)/,"");
  if(p.mode==="carried") {
    const age=Math.floor(p.age)+1;
    const phase=(age+55)%75;
    const open=canWriggle(age);
    const lift=mobile?"Tap Slip":button("grapple")+" / X";
    const counter=mobile?"Guard → Slip": "Guard + "+button("grapple");
    return {stage:open?"slip":"watch",fill:open?(18-phase)/18:(75-phase)/(age<20?20:57),
      grab:open?"Slip":"Wait",action:open?"Slip":"Wait",command:"grapple",urgent:open,
      cue:open ? lift+" now"+(p.stamina>=16?" · "+counter+" to reverse":"") :
        "Watch for green · "+lift+" to escape"};
  }
  if(p.mode!=="carrier")return;
  const bank=landings.slice(guard?4:0,guard?8:4);
  const pads=Object.fromEntries(bank.map(l=>[l.act==="grapple"?"grab":l.act,l.pad]));
  const choice=landings.find(l=>l.id===p.rack.id);
  const target=surface==="table"?"Table":equipment[surface]?.name??"floor";
  const help=mobile?"Slide from Guard for more":
    bank.map(l=>button(l.act)+" "+l.pad).join(" · ")+" · Guard for more";
  return {...pads,command:"action",cue:choice ? choice.pad+" queued · "+target+" · Dodge to cancel" :
    "Carry · land on "+target+" · "+help,fill:1-p.age/releaseTick,stage:p.age<releaseTick?"watch":null};
}

// Touch players need a command they can issue with the thumb already on
// the screen. Keep the action in one spot and name what it will do now.
export function touchAdvice(m,p,tip,{gear,loose,spot,coach,waiting,guard}) {
  const other = nearest(m,p);
  const near = other && Math.hypot(p.x-other.x,p.z-other.z)<2.2;
  const urgent = (word,cue)=>({word,cue,urgent:true});
  if (waiting) return {word:"Jump",command:"jump",cue:"Move or tap a button to start"};
  if(tip.rope)return {word:tip.rope.name??"Action",command:tip.rope.act,cue:tip.rope.cue,urgent:!!tip.rope.act};
  if(tip.tie)return {word:tip.action==="Finish"?"Finish":"Action",cue:tip.cue};
  if(tip.mat)return {word:tip.action,cue:tip.cue,urgent:tip.open};
  if (m.standCount?.defender===p.slot) return urgent("Get up",coach.replace("ACTION NOW","GET UP NOW"));
  if (m.pin?.defender===p.slot) return urgent("Kick out",coach.replace(" · Action",""));
  if (p.mode==="down" && m.version>=8) return urgent("Get up",p.wake?"Hold Guard as you rise":"Tap Get up · Drag to roll away");
  if (p.mode==="caught") return {word:"Action",cue:p.age<=24?"Hold Guard to slip free":"Pulled off balance"};
  if (m.lock || m.pin || spot || p.mode==="apron") return {word:"Action",cue:coach};
  if (p.mode==="held") return {word:"Action",cue:"Tap Counter to escape · Slide from Guard to reverse"};
  if (p.mode==="perched") return {word:"Down",cue:m.version>=9?"Elbow · Splash · Kick · Dive · Action: climb down":"Tap Elbow or Kick to dive"};
  if(m.version>=17 && p.mode==="grip" && !guard && !p.rear && p.stamina>=12 &&
      p.hype<75 && !p.gripLink && (m.options.mode!=="training" || m.options.drill==="wreckage"))
    return {word:"Lift",command:"prop",cue:"Punch or Kick to throw · Lift to carry"};
  if (p.mode==="grip" && m.options.mode!=="training")
    return {word:"Throw",cue:p.rear?"Punch to suplex · Kick to slam":m.version>=37?"Punch or Knee · Grab or Slam to throw":"Punch or Kick to throw · Dodge to switch"};
  if(tip.tiredGuard)return {word:tip.action,cue:tip.cue};
  if (tip.action==="Cover") return urgent("Cover",hasReserve(m,other)?"Cover drains stamina · Rival can escape":"Tap Cover to start the count");
  if (m.options.mode==="training")
    return {word:tip.action,cue:coach.replace(/ \(F or R3\)| \(R or LT\)/g,"").replace("Lift / Gear","More → Gear")};
  if (p.mode==="ready") {
    if (tip.grab==="Grab feet") return urgent("Return","Grab feet at the apron or tap Return");
    if (p.hype>=75 && near && other.outside===p.outside){
      if(m.version>=39&&!signatureCue(m,p))return {word:"Recover",cue:"Recover stamina before the finish"};
      return urgent("Finish","Release stick · Tap Finish");
    }
    if (p.outside) return {word:"Return",cue:"Move to the apron to return"};
    if (inStride(p)) return {word:"Action",cue:"Line · Knee · "+tip.grab+"   /   Guard to brake"};
    if (tip.action==="Climb") return {word:"Climb",cue:"Release stick · Tap Climb"};
    if (coach.startsWith("At the ropes")) return {word:"Exit",cue:"Push to the rim to rebound"};
    if (p.guard) return {word:"Action",cue:(guardStatus(m,p)??"Blocking")+" · Slide to Grab for a headbutt"};
    if (gear) return {word:"Drop",command:"prop",cue:"Punch to swing · Kick to throw"};
    if (near && other.mode==="down") return {word:"Lift",command:"prop",cue:"Move in close and tap Lift"};
    if (loose && !near) return {word:"Pick up",command:"prop",cue:"Pick up "+equipment[loose.kind].name};
    if (m.tick<260) return {word:"Jump",command:"jump",cue:"Drag to move · Push to the edge to run"};
    return {word:"Jump",command:"jump",cue:near?"Grab to tie up · Hold Guard to block":""};
  }
  return {word:tip.action,cue:p.mode==="attack" || p.mode==="stun" || coach.startsWith("Move with")?"":coach};
}

export function pinPrompt(m, seat, keys, touch) {
  const {pin} = m;
  const defender = m.players[pin.defender];
  const defending = pin.defender === seat;
  const needed = kicksRequired(defender);
  const count = Math.floor(pin.age/kickWindow.period);
  const spent = m.version>=3 && pin.lastBeat === count;
  const open = defending && canKickOut(pin,m.version,Math.floor(pin.age)+1);
  const button = Object.keys(keys).find(code=>keys[code]==="action")?.replace(/^(Key|Digit)/,"");
  const input = touch ? "Tap Kick out" : (button ? button+" / Y" : "Y")+" · Kick out";
  if(liveStruggle(m))return {count,open,defending,spent,cue:defending?"Tap to escape":"Holding cover",
    note:defending?"Tap fast · Green gives extra progress":defender.breakout?.out?"No strength left":""};
  const reserve = hasReserve(m,defender);
  const cue = !defending ? (reserve ? "Early cover" : "Holding cover") :
    spent ? "Good timing" : open ? input+" now" : input+" on green";
  const note = !defending ? (reserve ? "Reserve escape at two" : "") :
    needed>1 ? (needed-pin.kicks===1 ? "1 beat left" : "2 beats needed") : reserve ? "Time it to save stamina" : "";
  return {count,cue,note,open,defending,spent};
}
