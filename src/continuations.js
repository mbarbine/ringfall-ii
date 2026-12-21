// src/continuations.js
// The label and the match command are derived from the same position.
// Never translate an old standing burst into attacks on a falling opponent.
import {mountBudget,mountCosts} from "./free-mount.js";
import {inputReceipt} from "./command-queue.js";
const inside={kung:"clinching_knee",smack:"collar_slap",headbutt:"tie_headbutt"};
const buttons=["kung","smack","slam","drag","headbutt"];
export function moveRow(f,p) {
  if(f.rules>=39&&f.mode==="mat"&&f.action==="mount"&&f.matPlay?.freestyle){
    const budget=mountBudget(f);
    return [budget>=mountCosts.kick?"Body":"—",budget>=mountCosts.smack?"Smack":"—",
      budget>=mountCosts.slam?"Elbow":"—","—",budget>=mountCosts.headbutt?"Headbutt":"—"];
  }
  if((f.mode==="mat" && f.action==="mount") || f.groundPress?.id==="mount")
    return ["Body","Head","—","—","—"];
  if(f.mode==="carrier")return ["Drive","Bomb","Press","Toss","Roll"];
  if(f.mode==="jump")return ["Air kick","Air hit","Catch","—","—"];
  if(f.mode==="grip")return f.rear?["Nelson","German","Olympic","—","—"]:
    ["Knee","Smack","Slam","Drag","Headbutt"];
  if(f.mode==="throw" && f.duration-f.age<=15)
    return ["Leg drop","Mount","Lift bomb","Drag","Plunge"];
  if(f.mode==="ready" && p?.mode==="down" && f.outside===p.outside)
    return ["Leg drop","Mount","Lift bomb","Hair drag","Plunge"];
  if(f.mode==="ready" && p?.mode==="down" && f.outside && !p.outside)
    return ["—","—","—","Pull out","—"];
  return ["Kung kick","Smack","Slam","Drag","Headbutt"];
}
export function positionalInput(f,p,raw) {
  const i=buttons.indexOf(raw.act);
  if(i<0)return;
  const send=(act,guard=false)=>({...raw,act,guard,run:false});
  if(f.mode==="carrier")return send(["kick","punch","punch","grapple","action"][i],i===2);
  if(f.mode==="jump" && i<3)return send(["kick","punch","grapple"][i]);
  if(f.mode==="grip") {
    if(f.rules>=39 && f.rear && i<3)return {...send("throw"),
      requestedAct:raw.requestedAct??raw.act,
      releaseCall:["full_nelson_slam","german_suplex","olympic_slam"][i]};
    if(f.rear && i<3)return send(["kick","punch","grapple"][i]);
    if(!f.rear && inside[raw.act])return {...send(i===0?"kick":"punch",true),clinch:inside[raw.act]};
  }
  if((f.mode==="mat" && f.action==="mount") || f.groundPress?.id==="mount") {
    if(i<2)return send(i===0?"kick":"punch");
    return;
  }
  if(p?.mode!=="down" || f.outside!==p.outside ||
      !["ready","attack"].includes(f.mode))return;
  if(i===0)return send("kick");
  if(i===1)return send("punch",true);
  if(i===4)return send("kick",true);
}

// Only a fresh, explicit call in the last quarter second of a throw can
// survive the landing. Reversals, a new target and a guard all erase it.
export function landingInput(m,f,p,raw) {
  if(m.version>=39) {
    const prior=f.afterThrow;
    const cancel=reason=>{
      if(f.afterThrow)inputReceipt(f,m.tick,f.afterThrow.cmd,"canceled",reason);
      delete f.afterThrow;
    };
    if(prior && (raw.guard || raw.neutral || raw.act))cancel(raw.guard||raw.neutral?"defense":"replaced");
    if(f.mode==="throw" && p?.mode==="thrown" && f.target===p.slot && p.target===f.slot) {
      if(!raw.guard && (buttons.includes(raw.act) || raw.act==="fly") && f.duration-f.age<=15) {
        f.afterThrow={cmd:{...raw},pressedAt:raw.pressedAt??m.tick,slot:p.slot,until:m.tick+16};
        inputReceipt(f,m.tick,raw,"queued","landing");
        return {...raw,act:null};
      }
      return raw;
    }
    const entry=f.afterThrow;
    if(entry) {
      if(!raw.act && !raw.guard && m.tick<=entry.until && f.mode==="ready" &&
         p?.mode==="down" && p.slot===entry.slot && p.outside===f.outside) {
        delete f.afterThrow;
        return {...entry.cmd,landing:true};
      }
      cancel(m.tick>entry.until?"expired":"target-changed");
    }
    return raw;
  }
  if(f.mode==="throw" && p?.mode==="thrown" && f.target===p.slot && p.target===f.slot) {
    if(raw.guard || raw.act)delete f.afterThrow;
    if(!raw.guard && (buttons.includes(raw.act) || m.version>=34 && raw.act==="fly") && f.duration-f.age<=15) {
      f.afterThrow={cmd:raw,pressedAt:m.tick,slot:p.slot,until:m.tick+16};
      f.inputFeedback={tick:m.tick,pressedAt:m.tick,act:raw.act,status:"queued",reason:"landing"};
      return {...raw,act:null};
    }
    return raw;
  }
  const entry=f.afterThrow;
  if(entry) {
    delete f.afterThrow;
    if(!raw.act && !raw.guard && m.tick<=entry.until && f.mode==="ready" &&
       p?.mode==="down" && p.slot===entry.slot && p.outside===f.outside)return entry.cmd;
  }
  return raw;
}
