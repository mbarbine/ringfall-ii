// Private mat practice driven by ordinary match inputs and verified outcomes.
import {bridgeOpen} from "./mat-exchange.js";

export const matDefenseLesson=Object.freeze({
 id:"mat-defense",title:"Mat defense",line:"Roll clear · Block the mount · Bridge out",
 hint:"Watch your partner's approach, then defend.",drill:"mat",seat:1,script:Object.freeze({}),
});
const cues=[
 "1/3 · Tap Dodge as the elbow drop starts. Roll clear before it lands.",
 "2/3 · Hold Guard through the mount's first impact.",
 "3/3 · Keep holding Guard and tap Grab now to bridge out.",
 "Bridge landed. Finish getting back to your feet.",
 "Mat defense complete. Reset or try it in a Quick match.",
];

export function createMatDefense(m){return {stage:0,serial:m.serial,nextAttack:m.tick+30};}
export function matDefenseCue(g){return {label:cues[g.stage],complete:g.stage===4};}
export function matDefensePartner(g,m){
 const [top,bottom]=m.players;
 if(g.stage>1||m.phase!=="live"||m.tick<g.nextAttack||
    top.mode!=="ready"||bottom.mode!=="down"||bottom.age<24)return {};
 g.nextAttack=m.tick+80;
 return {act:"punch",guard:g.stage===1};
}
export function observeMatDefense(g,m){
 const before=g.stage,defender=m.players[1];
 if(before===4)return false;
 const events=m.events.filter(e=>e.n>g.serial);
 g.serial=m.serial;
 const exchange=(move,outcome)=>events.some(e=>e.mat&&e.move===move&&e.outcome===outcome&&
   e.attacker===0&&e.defender===1);
 if(g.stage===0&&exchange("elbow_drop","evade"))g.stage=1;
 else if(g.stage===1&&exchange("mount","block"))g.stage=2;
 else if(g.stage===2&&events.some(e=>e.mat&&e.type==="reversal"&&e.slot===1&&e.move==="bridge_escape"))g.stage=3;
 else if(g.stage===2&&!bridgeOpen(m,defender)){
   g.stage=1;
   g.nextAttack=m.tick+16;
 }else if(g.stage===3&&defender.mode==="ready")g.stage=4;
 return before!==g.stage;
}
