// src/context-command.js
import * as rules30 from "./legacy/rules30/src/context-command.js";
import * as rules31 from "./legacy/rules31/src/context-command.js";
import * as rules32 from "./legacy/rules32/src/context-command.js";
import * as rules33 from "./legacy/rules33/src/context-command.js";
import * as rules34 from "./legacy/rules34/src/context-command.js";
import * as rules35 from "./legacy/rules35/src/context-command.js";
import * as rules36 from "./legacy/rules36/src/context-command.js";
import * as rules37 from "./legacy/rules37/src/context-command.js";
import * as rules38 from "./legacy/rules38/src/context-command.js";
import {rushRoute} from "./breakneck.js";
import {positionalInput} from "./continuations.js";
import { heldPiece, loosePiece } from "./environment.js";
import { bodyOnTable, tableOnFloor, cutsTable } from "./table.js";
import { venues } from "./league.js";
import { crossing, crossingPlan, inStride } from "./running.js";
import { canWriggle } from "./carry.js";

const gap = (a,b) => b ? Math.hypot(a.x-b.x,a.z-b.z) : Infinity;
const clearTarget = (m,f,p) => p &&
  !(!p.landed && p.age<13 && bodyOnTable(m,p)) &&
  !(tableOnFloor(m,f) && cutsTable(m.table,f,p));

// Shared with the authority's cover entry. A prompt cannot bypass a table,
// an unfinished landing, ring boundaries, or the match's pin rules.
export function canContextCover(m,f,p) {
  if(m.version===30)return rules30.canContextCover(m,f,p);
  if(m.version===31)return rules31.canContextCover(m,f,p);
  if(m.version===32)return rules32.canContextCover(m,f,p);
  if(m.version===33)return rules33.canContextCover(m,f,p);
  if(m.version===34)return rules34.canContextCover(m,f,p);
  if(m.version===35)return rules35.canContextCover(m,f,p);
  if(m.version===36)return rules36.canContextCover(m,f,p);
  if(m.version===37)return rules37.canContextCover(m,f,p);
  if(m.version===38)return rules38.canContextCover(m,f,p);
  return f.mode==="ready" && p?.mode==="down" && !m.pin &&
    m.options.format!=="brawl" && !f.outside && !p.outside &&
    gap(f,p)<1.85 && !!clearTarget(m,f,p);
}

function partnerAction(m,f) {
  if(m.options.mode!=="tag")return;
  const mate=m.players[(f.slot+2)%4],held=m.players[mate?.target];
  if(!mate || mate.outside!==f.outside || mate.eliminated)return;
  if(m.pin?.defender===mate.slot && gap(f,mate)<1.9 && m.pin.age>12 && f.stamina>=9)return "Save";
  if(mate.mode==="grip" && held?.mode==="held" && held.target===mate.slot &&
      gap(f,held)<1.75 && f.stamina>=14 && mate.stamina>=6)return "Assist";
}

// Every device asks the same question on the simulation tick. The UI uses
// this choice for its caption but always sends the original primary command.
export function contextualChoice(m,f,p,input) {
  if(m.version===30)return rules30.contextualChoice(m,f,p,input);
  if(m.version===31)return rules31.contextualChoice(m,f,p,input);
  if(m.version===32)return rules32.contextualChoice(m,f,p,input);
  if(m.version===33)return rules33.contextualChoice(m,f,p,input);
  if(m.version===34)return rules34.contextualChoice(m,f,p,input);
  if(m.version===35)return rules35.contextualChoice(m,f,p,input);
  if(m.version===36)return rules36.contextualChoice(m,f,p,input);
  if(m.version===37)return rules37.contextualChoice(m,f,p,input);
  if(m.version===38)return rules38.contextualChoice(m,f,p,input);
  const key=input?.act;
  const choice=(command,word,urgent=false)=>({command,word,urgent});
  if(key!=="jump" && key!=="action")return choice(key,null);
  if(m.version<21)return choice(key,key==="jump"?"Jump":"Action");
  if(key==="jump") {
    if(m.pin?.defender===f.slot)return choice("action","Kick out",true);
    if(m.standCount?.defender===f.slot)return choice("action","Get up",true);
    if(canContextCover(m,f,p))return choice("action","Pin",true);
    return choice("jump",f.mode==="perched"?"Dive":"Jump");
  }
  if(m.pin?.defender===f.slot)return choice("action","Kick out",true);
  if(m.standCount?.defender===f.slot)return choice("action","Get up",true);
  if(m.lock || m.pin || m.standCount)return choice("action","Action");
  if(f.mode==="carried")return choice("grapple",canWriggle(Math.floor(f.age)+1)?"Slip":"Wait",canWriggle(Math.floor(f.age)+1));
  if(f.mode==="down")return choice("action","Get up",true);
  if(f.mode==="perched")return choice("action","Down");
  if(f.mode==="grip") {
    const held=m.players[f.target];
    if(m.version>=39)return choice("action",input.guard && f.rear?"Hold":
      !input.guard && f.hype>=75?"Finish":input.guard?"Takedown":"Throw");
    if(!input.guard && !f.rear && !f.inside && f.stamina>=12 && f.hype<75 && !f.gripLink &&
        held?.mode==="held" && held.target===f.slot && held.outside===f.outside &&
        (m.options.mode!=="training" || m.options.drill==="wreckage"))return choice("prop","Lift");
    return choice("action",!input.guard && f.hype>=75?"Finish":"Throw");
  }
  if(f.mode!=="ready")return choice("action","Action");
  const partner=partnerAction(m,f);
  if(partner)return choice("action",partner,true);
  const distance=gap(f,p),v=venues[m.options.venue];
  const corner=v?.ring && !f.outside && Math.abs(f.x)>v.x-.65 && Math.abs(f.z)>v.z-.65;
  const climb=corner && input.x*Math.sign(f.x)<-.38 && input.z*Math.sign(f.z)<-.38;
  if(canContextCover(m,f,p) && !climb)return choice("action","Cover",true);
  if(p && f.hype>=75 && distance<2.2 && f.outside===p.outside &&
      Math.hypot(input.x??0,input.z??0)<.3)return choice("action","Finish",true);
  const cross=v?.ring && !crossing(p??{}) && crossingPlan(f,v,{x:input.x??0,z:input.z??0});
  if(cross)return choice("action",f.outside?"Return":"Exit");
  if(corner)
    return choice("action","Climb");
  if(m.version>=32 && heldPiece(m,f.slot))return choice("prop",input.guard?"Set down":"Drop");
  if(m.version>=32 && loosePiece(m,f) && gap(f,loosePiece(m,f))<=1.25)return choice("prop","Pick up");
  if(input.guard || inStride(f))return choice("action",canContextCover(m,f,p)?"Pin":"Action");
  if(heldPiece(m,f.slot))return choice("prop","Drop");
  if(p?.mode==="down" && distance<1.55 && f.outside===p.outside &&
      f.stamina>=12 && clearTarget(m,f,p))return choice("prop","Lift");
  if(distance>=2.2 && loosePiece(m,f))return choice("prop","Pick up");
  return choice("action",canContextCover(m,f,p)?"Pin":f.outside && v?.ring?"Return":"Action");
}

export function contextualCommand(m,f,p,input) {
  if(m.version===30)return rules30.contextualCommand(m,f,p,input);
  if(m.version===31)return rules31.contextualCommand(m,f,p,input);
  if(m.version===32)return rules32.contextualCommand(m,f,p,input);
  if(m.version===33)return rules33.contextualCommand(m,f,p,input);
  if(m.version===34)return rules34.contextualCommand(m,f,p,input);
  if(m.version===35)return rules35.contextualCommand(m,f,p,input);
  if(m.version===36)return rules36.contextualCommand(m,f,p,input);
  if(m.version===37)return rules37.contextualCommand(m,f,p,input);
  if(m.version===38)return rules38.contextualCommand(m,f,p,input);
  if(m.version>=33 && !m.pin && !m.lock && !m.standCount && !m.intermission && input.act) {
    if(rushRoute(m,f,p,input) && !heldPiece(m,f.slot))return input;
    const named=positionalInput(f,p,input);
    if(named)return {...named,...(m.version>=39?{requestedAct:input.requestedAct??input.act}:{})};
  }
  if(m.version>=32 && input.act==="drag" && p?.mode==="down")
    return {...input,act:"grapple",run:false,requestedAct:input.requestedAct??input.act};

  const choice=contextualChoice(m,f,p,input);
  if(choice.command===input.act)return input;
  // A dedicated pin press at a corner must not become an inward climb.
  if(input.act==="jump" && choice.word==="Pin")return {...input,x:0,z:0,act:"action"};
  return {...input,act:choice.command,...(m.version>=39?{requestedAct:input.requestedAct??input.act}:{})};
}
