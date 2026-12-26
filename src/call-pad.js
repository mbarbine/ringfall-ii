// src/call-pad.js
import {jumps,meshClimb} from "./support-map.js";
import {riseAt,climbOffer,canPull,launchClear} from "./climb.js";
import {canDiveRoll} from "./crawl.js";
import {equipped,escapeBy,canTurnChair} from "./held-combat.js";
import {ropeAdvice} from "./rope-exchange.js";
import {mountBudget,mountCosts} from "./free-mount.js";
import {canRearHold} from "./grip-control-labels.js";
import {rearControl} from "./grip-policy.js";
import {gripSlamOption} from "./grip-movement-polish.js";
import {payableSlam} from "./simulation.js";
import {archivedCalls} from "./archive/calls.js";
import { inStride,canDrive } from "./running.js";
import { runLabel,runningPunch } from "./run-choice.js";
import { bodyOnTable, cutsTable, tableOnFloor } from "./table.js";
import { returnPreview,returnOptions } from "./parry.js";
import { canFlyGrab,sprintKick } from "./breakaway.js";
import { bridgeOpen,actions as matActions } from "./mat-exchange.js";
import { venues,moves,moveAt } from "./league.js";
import { playableComboRoutes } from "./combo-routes.js";
import { chooseComboFinish } from "./modern-combo-catalog.js";
import { matchesButton } from "./combat-intent.js";
import { reachLimit } from "./exchange.js";
import { contactZone } from "./impact.js";
import { canOfferLandingCall } from "./landing-call-preview.js";
import { pendingLandingCall } from "./local-landing-reservation.js";
import { gripThrow } from "./grip-intent.js";
import {groundCalls} from "./ground-move-catalog.js";
import {matOption} from "./mat-exchange.js";
import {gripDefense} from "./grip-defense.js";
import {proneCalls} from "./prone-controls.js";
import {groundDefenseCalls} from "./ground-defense-calls.js";
import {heldPiece} from "./environment.js";
import {guidance} from "./controls.js";
import {groundShortcut} from "./ground-control-preview.js";
import {objectContext,canOfferGroundLift} from "./object-context-calls.js";
import {arenaContextCalls,arenaGripCalls} from "./arena-context-calls.js";
import {previewContextTarget} from "./context-target.js";

// One button edge issues one existing command. Neither the room nor the
// recording needs a shortcut opcode or a client-side combat clock.
const call=(name,act,x=0,z=0,guard=false,run=false)=>({name,command:{act,x,z,guard,run}});
const standing=[
  call("Uppercut","punch",0,-1),call("Wheel kick","kick",-1,-1,true),
  call("Jump knee","kick",-1,0,true),call("Sweep","kick",-1,1)
];
const guarded=[
  call("Chop","punch",1,0,true),call("Heel drop","kick",1,-1,true),
  call("Back spin","kick",1,0,true),call("Inside reap","kick",-1,1,true)
];
const mat=[
  call("Elbow drop","punch"),call("Leg drop","kick"),
  call("Head plunge","kick",0,0,true),call("Mount","punch",0,0,true)
];
const matIds=["elbow_drop","leg_drop","head_plunge","mount"];
const landingCalls=[
  ["leg_drop",call("Leg drop","kung")],
  ["mount",call("Mount","smack")],
  ["head_plunge",call("Plunge","headbutt")],
  ["senton",call("Senton","fly")],
];
const grip=[
  call("Inside hit","punch",0,0,true),call("Knee","kick",0,0,true),
  call("Lift","prop"),call("Throw","grapple")
];
const finish=[call("Finish A","punch"),call("Finish B","kick"),grip[2],grip[3]];
const rear=[call("German","punch"),call("Nelson slam","kick"),call("Lift","prop"),call("Olympic","grapple")];
const ride=[call("Head shot","punch"),call("Body hook","kick"),call("Cancel taps","dodge")];
const openRide=[call("Head shot","punch"),call("Body hook","kick"),call("Elbow","slam"),call("Headbutt","headbutt")];
const turn=[call("Reverse","grapple",0,0,true),call("Escape","grapple")];
const whips=[call("Arm drag","action",1,0,true),call("Takedown","action",0,0,true),
  call("Irish whip","grapple",0,0,false,true),call("Corner","corner")];

function ownedGripCalls(m,f,p,guard) {
  const release=command=>{
    const id=gripThrow(m,f,p,command);
    return {name:moves[id].displayName,command};
  };
  const rearOption=guard && canRearHold(m,f,p)?
    call("Riverbend clutch","action",0,0,true):call("Lift","prop");
  // Named rear calls must survive the switch. World axes turn through
  // half a circle before the queued choice can execute.
  if(f.rear && rearControl(m))return [
    call(moves.german_suplex.displayName,"smack"),
    call(moves.full_nelson_slam.displayName,"kung"),
    rearOption,
    call(moves.olympic_slam.displayName,"slam"),
  ];
  if(f.rear)return [
    release(call("","throw").command),
    release(call("","throw",Math.sin(f.angle),Math.cos(f.angle)).command),
    rearOption,
    release(call("","throw",Math.cos(f.angle),-Math.sin(f.angle)).command),
  ];
  const slam=gripSlamOption(m,f,p,payableSlam,moves);
  const ropes=arenaGripCalls(m,f,p,guard);
  if(guard && !f.inside)return [
    ropes?.[0]??release(call("","throw",Math.cos(f.angle),-Math.sin(f.angle),true).command),
    ropes?.[1]??release(call("","throw",0,0,true).command),
    slam,call("Release hold","grapple",0,0,true),
  ];
  return [call("Inside hit","punch"),call("Knee","kick"),slam,
    release(call("","throw").command)];
}

export function callChoices(m,f,p,tip,guard,gear,localLanding=false,localGround=false) {
  if(m.version<31 || !p || f.eliminated || m.pin || m.lock || m.standCount || m.intermission || m.version>=39 && (m.result || m.phase!=="live"))return [];
  if(m.version>=39 && f.mode==="down")return proneCalls(m,f,p);
  if(equipped(m)){
    if(f.climb){
      if(f.climb.down||f.climb.flight)return [];
      const down=call("Climb down","action");
      // A fingertip can be in flight when the mantle finishes. Keep the
      // bearings in fixed slots, ranked from the support rather than the
      // moving torso. A dive must not replace the tap target for a hop.
      const stable=meshClimb(m);
      const range=({dest})=>Math.hypot(dest.cx-f.climb.cx,dest.cz-f.climb.cz);
      const routes=jumps(m,f).sort((a,b)=>Number(!!b.occupant)-Number(!!a.occupant)||
        (stable?range(a)-range(b):0)).slice(0,3);
      const hops=routes.map(({dest,x,z})=>call("Hop "+dest.name,"jump",x,z));
      const bank=stable?hops.slice(0,2):hops;
      if(!launchClear(m,f,p))return [...bank,down];
      const possible=[
        [moves.aerial_elbow,call("Elbow","punch")],
        [moves.frog_splash,call("Splash","grapple")],
        p.mode==="down"?[moves.aerial,call("Crossbody","jump")]:[moves.aerial_kick,call("Dive kick","kick")]
      ];
      const dives=possible.filter(([move])=>f.stamina>=move.staminaCost).map(([,opt])=>opt);
      if(stable&&bank.length){
        const dive=dives.find(o=>o.command.act==='grapple')??dives[0];
        return [...bank,...(bank.length===2?[dive].filter(Boolean):dives.slice(0,2)),down];
      }
      const shown=dives.slice(0,hops.length?2:3);
      return [...shown,...hops.slice(0,3-shown.length),down];
    }
    if(canPull(m,f,p))return [call(p.climb.kind==="table"?"Tip table":"Pull down","grapple"),...(riseAt(p)<=1.22?[call("Strike","punch")]:[])];
    const site=climbOffer(m,f);
    if(site)return [call("Climb "+(site.kind.startsWith("speaker")?site.name:site.kind),"corner"),...(objectContext(m,f,p,guard)?.calls??[]).slice(0,3)];
    if(canTurnChair(m,f))return [call("Counter drive","grapple",0,0,true)];
    if(f.mode==="seated")return f.age<escapeBy?[call("Slip chair","dodge")]:[];
    if(f.mode==="seating")return [];
    if(canDiveRoll(m,f,p))return [call("Roll clear","dodge")];
    if(gear)return objectContext(m,f,p,guard)?.calls??[];
  }
  const arena=arenaContextCalls(m,f,p,guard);
  // A retained prop does not disable native dives or rope recovery. The
  // committed arena state takes over until the wrestler returns to ready.
  if(arena&&f.mode!=="ready")return arena;
  // Keep the post selectable when another context owns the primary
  // button. Retain the first three object/ground actions in their slots.
  const climb=arena?.find(o=>o?.name==="Climb corner");
  const withPost=bank=>climb?[...bank.slice(0,3),climb]:bank;
  if(m.version>=39){
    const objects=objectContext(m,f,p,guard);
    if(objects?.calls)return withPost(objects.calls);
  }
  if(gear)return [];
  const rope=ropeAdvice(m,f,p);
  if(rope)return rope.act?[call(rope.name,rope.act)]:[];
  if(m.version>=39&&localLanding&&m.options.mode==="singles"&&f.mode==="throw") {
    const left=f.duration-f.age;
    if(guard||p.eliminated||p.hp<=0||p.mode!=="thrown"||f.target!==p.slot||p.target!==f.slot||
       f.outside!==p.outside||left<=0||left>30||!canOfferLandingCall(m,f,p))return [];
    return landingCalls.map(([id,option])=>f.stamina>=matActions[id].cost?{...option,enabled:true}:null);
  }
  if(canFlyGrab(m,f,p)) {
    const dx=p.x-f.x,dz=p.z-f.z,d=Math.hypot(dx,dz)||1;
    return [call("Cutter","grapple"),call("Mill Wheel","grapple",dz/d,-dx/d),
      call("Switch toss","grapple",-dz/d,dx/d),call("Quarry drop","grapple",dx/d,dz/d)];
  }
  if(f.mode==="down" && !f.wake && f.age>=26 && !f.cornerLanding &&
     p.outside===f.outside && Math.hypot(p.x-f.x,p.z-f.z)<1.56 && f.hp>5 &&
     !bodyOnTable(m,f) && ["ready","taunt","attack","stun"].includes(p.mode))
    return [call("Spring upper","punch"),call("Scissor","kick")];
  if(returnPreview(m,f,p)) {
    const up=returnOptions(m,f,{z:-1}),side=returnOptions(m,f,{x:1});
    const canDrag=m.version<39 || f.stamina>=moves.arm_drag.staminaCost &&
      !(m.table && tableOnFloor(m,f) && cutsTable(m.table,f,p));
    const down=returnOptions(m,f,{z:1});
    return [call(up.punch.label,"punch",0,-1),call(up.kick.label,"kick",0,-1),
      call(side.punch.label,"punch",1),canDrag?call("Arm drag","grapple"):call(down.punch.label,"punch",0,1)];
  }
  if(f.mode==="held"){
    if(m.version<39)return turn;
    const {reverse,escape,tap}=gripDefense(m,f);
    return [...(reverse?[turn[0]]:[]),...(escape?[tap?call("Tap to escape","action"):turn[1]]:[])];
  }
  if(f.mode==="grip") {
    // Published rules31 keep their original shortcuts. New ties reserve
    // Punch/Kick for inside work and require an explicit release command.
    if(m.version>=39){
      const receiver=m.players[f.target];
      return receiver?.mode==="held"&&receiver.target===f.slot&&receiver.outside===f.outside?ownedGripCalls(m,f,receiver,guard):[];
    }
    if(f.rear)return rear;
    if(f.gripLink)return m.version>=37 && m.options.mode!=="training"?grip:finish;
    if((guard || f.gripSpent && !f.inside && !(f.insideLink?.until>=m.tick)) && !f.inside)
      return venues[m.options.venue].ring && !f.outside && m.options.mode!=="royale"?whips:[...whips.slice(0,2),...grip.slice(2)];
    return tip.tie?grip:[grip[2],grip[3]];
  }
  if(f.mode==="grounded" && m.version>=39)return groundDefenseCalls(m,f);
  if(f.mode==="grounded" && bridgeOpen(m,f))return [call("Bridge out","grapple",0,0,true)];
  if(m.version>=39&&f.mode==="mat"&&f.action==="mount"&&f.matPlay?.freestyle){
    if(p.mode!=="grounded" || p.eliminated || p.target!==f.slot || f.target!==p.slot ||
       f.outside!==p.outside || p.matPlay?.t!==f.matPlay.t)return [];
    const budget=mountBudget(f);
    if(!budget)return [];
    // Keep numbered shortcuts stable when the expensive strikes drop out.
    return openRide.filter(option=>budget>=mountCosts[option.command.act]);
  }
  if(localGround && m.options.mode==="training" && f.mode==="mat" && f.action==="mount")return [];
  if(f.mode==="mat" && f.action==="mount" && !f.matPlay?.bridge && f.age<87)return ride;
  if(tip.mat) {
    if(f.mode!=="ready")return [];
    if(tip.grab==="Pull out")return [groundShortcut(m,f,p,call("Pull feet","grapple"),"pull_out"),...(arena??[])].slice(0,4);
    // Preserve the primary ground buttons while exposing the explicit inward
    // climb that can coexist with Cover at a turnbuckle.
    const drop=i=>groundShortcut(m,f,p,mat[i],matIds[i]);
    if(guard && tip.grab==="Drag"){
      const lift=call("Lift","prop");
      if(m.version>=39 && !canOfferGroundLift(m,f,p)){
        lift.enabled=false;
        lift.reason="Move closer to lift";
      }
      return [groundShortcut(m,f,p,call("Hair drag","grapple"),"hair_drag"),lift,drop(2),climb??drop(3)];
    }
    if(localGround&&!guard){
      const choices=groundCalls(m,f,p,matOption(m,f,p),localGround)
        .map(o=>groundShortcut(m,f,p,o,o.id,localGround));
      if(choices.some(o=>o.enabled))return withPost(choices);
    }
    return [climb??drop(0),drop(1),drop(2),drop(3)];
  }
  if(arena)return arena;
  if(!["ready","attack"].includes(f.mode) || f.flight || f.airFrom ||
      !["ready","attack","stun","taunt","dodge","jump"].includes(p.mode))return [];
  if(!guard && f.mode==="ready" && inStride(f) && f.outside===p.outside && p.mode!=="jump") {
    const kick=sprintKick(m,f,p,{});
    const gap=Math.hypot(f.x-p.x,f.z-p.z);
    return [call(runLabel[runningPunch(m,f,p)]??"Rush","punch"),
      call(kick==="runway_kick"?"Dropkick":kick==="pendulum_sweep"?"Slip sweep":"Run knee","kick"),
      call(canDrive(f,gap)?"Spear":"Grab","grapple"),call("Jump","jump")];
  }
  return guard?guarded:standing;
}

export function attachCalls(root,input) {
  let revision,paint;
  return (...args)=>{
    const selected=archivedCalls(args[0].version);
    if(revision!==selected) {
      // Each renderer owns its presentation; archive paint predates these fields.
      root.removeAttribute("data-landing");
      root.removeAttribute("data-live-context");
      for(const button of root.querySelectorAll("button")) {
        button.disabled=false;
        for(const name of ["aria-label","title","aria-pressed","aria-keyshortcuts"])
          button.removeAttribute(name);
        delete button.dataset.key;
      }
      revision=selected;
      paint=selected?selected.attachCalls(root,input):attachCurrentCalls(root,input);
    }
    const visible=paint(...args);
    // Clear this presentation flag when returning to archived rules or watching.
    root.toggleAttribute("data-live-context",args[0].version>=39&&!!visible);
    return visible;
  };
}

function attachCurrentCalls(root,input) {
  const buttons=Array.from(root.querySelectorAll("button"));
  let shown=[],targets=[],ringside=[],landingPanel=false,current=null,paintedContext;
  const context=(m,f)=>[m.version,f.slot,f.mode,f.actionInstance,f.target,heldPiece(m,f.slot)?.kind].join(':');
  const sameCommand=(a,b)=>{
    const keys=new Set([...Object.keys(a),...Object.keys(b)]);
    return [...keys].every(key=>a[key]===b[key]);
  };
  const hasOption=(choices,option)=>choices.some(next=>next&&next.enabled!==false&&
    next.name===option.name&&next.id===option.id&&sameCommand(next.command,option.command));
  const currentChoices=(m,f,p,localLanding,localGround)=>callChoices(m,f,p,
    guidance(m,f,input.keys,input.aim,p),input.aim.guard,heldPiece(m,f.slot),localLanding,localGround);
  input.resolveCall=id=>{
    const index=Number(id.at(-1))-1,option=shown[index];
    if(root.hidden||(landingPanel&&input.aim.guard)||!option||option.enabled===false||!current)return;
    const {match,fighter,watching,localLanding,localGround}=current;
    if(match.version>=39){
      const target=previewContextTarget(match,fighter,option.command);
      if(watching||context(match,fighter)!==paintedContext||target?.slot!==targets[index])return;
      if(fighter.mode==="perched" && !!target?.outside!==ringside[index])return;
      const fresh=currentChoices(match,fighter,target,localLanding,localGround);
      // Keep the advertised identity. A changing slot must never launch its replacement.
      if(!hasOption(fresh,option))return;
    }
    return {...option.command};
  };
  return (match,fighter,target,tip,gear,watching,localLanding,localGround=false)=>{
    current={match,fighter,watching,localLanding,localGround};
    paintedContext=context(match,fighter);
    landingPanel=match.version>=39&&localLanding&&fighter.mode==="throw";
    const neutral=match.version>=39?previewContextTarget(match,fighter):target;
    shown=watching?[]:match.version>=39?currentChoices(match,fighter,neutral,localLanding,localGround):
      callChoices(match,fighter,target,tip,input.aim.guard,gear,localLanding,localGround);
    targets=[];
    ringside=[];
    if(match.version>=39&&!watching){
      shown=shown.map((option,index)=>{
        if(!option)return option;
        const selected=previewContextTarget(match,fighter,option.command);
        targets[index]=selected?.slot;
        ringside[index]=fighter.mode==="perched" && !!selected?.outside;
        // Directional shortcuts can acquire a different rival from the neutral
        // bank. Only paint the label if that command retains its meaning there.
        return selected===neutral||option.enabled===false||
          hasOption(currentChoices(match,fighter,selected,localLanding,localGround),option)?option:null;
      });
    }
    const visible=shown.some(Boolean);
    if(root.hidden===visible)root.hidden=!visible;
    root.toggleAttribute("data-landing",landingPanel&&visible);
    if(!visible)return false;
    buttons.forEach((el,i)=>{
      const option=shown[i],key=String(i+1);
      if(el.hidden!==!option)el.hidden=!option;
      const disabled=option?.enabled===false;
      if(el.disabled!==disabled)el.disabled=disabled;
      const outside=ringside[i];
      // Keep numeric shortcuts bound without painting the same escape
      // twice. Guarded reversals and Dodge still get their own shortcut.
      const mirrored=fighter.mode==="down"?i<2:fighter.mode==="grounded" &&
        (option?.command.act==="kick" || option?.command.act==="grapple"&&!option.command.guard);
      el.toggleAttribute("data-floor-alias",match.version>=39 && mirrored);
      const mount=option?.name.startsWith("Climb ") && fighter.mode==="ready";
      el.toggleAttribute("data-traversal",!!mount||outside);
      if(!option){el.removeAttribute("aria-pressed");return;}
      const title=outside?"Ringside "+option.name.toLowerCase():option.name;
      if(el.textContent!==title)el.textContent=title;
      const description=option.reason??option.hint??title;
      if(el.title!==description)el.title=description;
      el.setAttribute('aria-label',title+(option.reason?' · '+option.reason:''));
      const queued=option.queued||((pendingLandingCall(match,fighter)??fighter.afterThrow?.cmd)?.act===option.command.act&&fighter.mode==="throw");
      if(queued&&!el.hasAttribute("aria-pressed"))el.setAttribute("aria-pressed","true");
      else if(!queued)el.removeAttribute("aria-pressed");
      const shortcut=input.keys["Digit"+key]?"":key;
      if(el.dataset.key!==shortcut) {
        el.dataset.key=shortcut;
        if(shortcut)el.setAttribute("aria-keyshortcuts",shortcut);
        else el.removeAttribute("aria-keyshortcuts");
      }
    });
    return true;
  };
}

// Show affordable continuations after a confirmed hit. A player can still
// choose a different finish or cancel at any point.
export function nextCombo(m,f,p,recipes) {
  const archived=archivedCalls(m.version);
  if(archived)return archived.nextCombo(m,f,p,recipes);
  return playableComboRoutes(m,f,p,recipes,moves,inStride,(code,base)=>chooseComboFinish({
    code,base,f,p,input:{act:code.endsWith("K")?"kick":"punch"},
    moveFor:id=>moveAt(id,m.version),matchesButton,reachLimit,zoneFor:contactZone
  }));
}
