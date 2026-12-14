// src/call-pad.js
import { inStride,canDrive } from "./running.js";
import { runLabel,runningPunch } from "./run-choice.js";
import { bodyOnTable } from "./table.js";
import { returnOpen,returnOptions } from "./parry.js";
import { canFlyGrab,sprintKick } from "./breakaway.js";
import { bridgeOpen } from "./mat-exchange.js";
import { venues,moves } from "./league.js";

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
const grip=[
  call("Inside hit","punch",0,0,true),call("Knee","kick",0,0,true),
  call("Lift","prop"),call("Throw","grapple")
];
const finish=[call("Finish A","punch"),call("Finish B","kick"),grip[2],grip[3]];
const rear=[call("German","punch"),call("Nelson slam","kick"),call("Lift","prop"),call("Olympic","grapple")];
const ride=[call("Head shot","punch"),call("Body hook","kick"),call("Cancel taps","dodge")];
const turn=[call("Reverse","grapple",0,0,true),call("Escape","grapple")];
const whips=[call("Arm drag","action",1,0,true),call("Takedown","action",0,0,true),
  call("Irish whip","grapple",0,0,false,true),call("Corner","corner")];

function choices(m,f,p,tip,guard,gear) {
  if(m.version<31 || !p || f.eliminated || m.pin || m.lock || m.standCount || m.intermission || gear)return [];
  if(canFlyGrab(m,f,p)) {
    const dx=p.x-f.x,dz=p.z-f.z,d=Math.hypot(dx,dz)||1;
    return [call("Cutter","grapple"),call("Mill Wheel","grapple",dz/d,-dx/d),
      call("Switch toss","grapple",-dz/d,dx/d),call("Quarry drop","grapple",dx/d,dz/d)];
  }
  if(f.mode==="down" && !f.wake && f.age>=26 && !f.cornerLanding &&
     p.outside===f.outside && Math.hypot(p.x-f.x,p.z-f.z)<1.56 && f.hp>5 &&
     !bodyOnTable(m,f) && ["ready","taunt","attack","stun"].includes(p.mode))
    return [call("Spring upper","punch"),call("Scissor","kick")];
  if(returnOpen(m,f,p)) {
    const up=returnOptions(m,f,{z:-1}),side=returnOptions(m,f,{x:1});
    return [call(up.punch.label,"punch",0,-1),call(up.kick.label,"kick",0,-1),
      call(side.punch.label,"punch",1),call("Arm drag","grapple")];
  }
  if(f.mode==="held")return turn;
  if(f.mode==="grip") {
    if(f.rear)return rear;
    if(f.gripLink)return m.version>=37 && m.options.mode!=="training"?grip:finish;
    if((guard || f.gripSpent && !f.inside && !(f.insideLink?.until>=m.tick)) && !f.inside)
      return venues[m.options.venue].ring && !f.outside && m.options.mode!=="royale"?whips:[...whips.slice(0,2),...grip.slice(2)];
    return tip.tie?grip:[grip[2],grip[3]];
  }
  if(f.mode==="grounded" && bridgeOpen(m,f))return [call("Bridge out","grapple",0,0,true)];
  if(f.mode==="mat" && f.action==="mount" && !f.matPlay?.bridge && f.age<87)return ride;
  if(tip.mat) {
    if(f.mode!=="ready")return [];
    if(tip.grab==="Pull out")return [call("Pull feet","grapple")];
    if(guard && tip.grab==="Drag")return [call("Hair drag","grapple"),call("Lift","prop"),mat[2],mat[3]];
    return mat;
  }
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
  const buttons=Array.from(root.querySelectorAll("button"));
  let shown=[];
  input.resolveCall=id=>root.hidden?undefined:shown[Number(id.at(-1))-1]?.command;
  return (match,fighter,target,tip,gear,watching)=>{
    shown=watching?[]:choices(match,fighter,target,tip,input.aim.guard,gear);
    if(root.hidden!==!shown.length)root.hidden=!shown.length;
    if(!shown.length)return;
    buttons.forEach((el,i)=>{
      const option=shown[i],key=String(i+1);
      if(el.hidden!==!option)el.hidden=!option;
      if(!option)return;
      if(el.textContent!==option.name)el.textContent=option.name;
      const shortcut=input.keys["Digit"+key]?"":key;
      if(el.dataset.key!==shortcut) {
        el.dataset.key=shortcut;
        if(shortcut)el.setAttribute("aria-keyshortcuts",shortcut);
        else el.removeAttribute("aria-keyshortcuts");
      }
    });
  };
}

// Show one reachable route after a confirmed hit. A player can still
// choose a different finish or cancel at any point.
export function nextCombo(m,f,p,recipes) {
  const prefix=f.combo?.code;
  if(!p || !prefix || recipes[prefix] || m.tick>f.combo.until || p?.slot!==f.combo.target ||
    !["stun","ready","taunt","attack"].includes(p.mode) || f.pendingPresses?.length ||
    f.buffer || f.guard || f.flight || f.airFrom || inStride(f) || f.groundPress ||
    f.mode==="attack" && !f.confirmed)return;
  const route=Object.keys(recipes).filter(code=>code.startsWith(prefix))
    .sort((a,b)=>a.length-b.length)[0];
  if(!route)return;
  const next=route.slice(prefix.length);
  if(!next || (moves[recipes[route].move]?.staminaCost??0)>f.stamina)return;
  return {next:next[0],cue:next.split("").map(letter=>letter==="P"?"Punch":"Kick").join(" › ")+
    "   ·   "+recipes[route].name};
}
