// src/replay-report.js
import {REPLAY_RETENTION_MS as lifetime} from "./replay-tape.js";
export {lifetime};
// Separate a viewer's judgment from any event the simulation recorded.
export const labels = {
  fake:"Impact looked fake", miss:"Attack missed", phantom:"Hit without contact",
  overlap:"Body overlap", physics:"Weight / physics", floor:"Floor or prop clipping",
  animation:"Animation", asset:"Asset quality", tearing:"Tearing / flicker",
  camera:"Camera blocked", other:"Other", retest:"Looks fixed on retest"
};
export const angles = ["Auto","Side","Reverse","High","Tight"];
export const maxBody = 980000;
const word = value => typeof value==="string" && /^[a-zA-Z0-9_.-]{1,64}$/.test(value);
const short = value => word(value) ? value : "unknown";
const integer = value => Number.isSafeInteger(value) && value>=0 && value<=0xFFFFFFFF;
const text = (value,max) => typeof value==="string" && value.length<=max && !/[\u0000-\u001f]/.test(value);
const fields = (value,keys) => !!value && typeof value==="object" && !Array.isArray(value) &&
  keys.split(" ").every(k=>Object.hasOwn(value,k)) &&
  Object.keys(value).length===keys.split(" ").length;
// Sparse or inherited array slots must not become missing evidence on JSON serialization.
function everyOwnSlot(values,predicate){
  for(let i=0;i<values.length;i++)if(!Object.hasOwn(values,i)||!predicate(values[i],i))return false;
  return true;
}
export function capturePlan({tick,angle,start,end},expanded) {
  const views=[{tick,angle:angles[angle]}];
  if(expanded){
    for(const name of angles)if(name!==angles[angle])views.push({tick,angle:name});
    for(const n of [tick-1,tick+1])if(n>=start&&n<=end)views.push({tick:n,angle:angles[angle]});
  }
  return views;
}

export function describeReplay({shot,clip,frame,build,online,quality,reduced,blood,deadline},source,now=Date.now()){
  const event=clip.event??frame.events.findLast(e=>e.t===shot.tick&&e.label)??{label:"Recorded bout"};
  const contact=frame.events.findLast(e=>e.t===shot.tick && e.outcome);
  const nearby=frame.events.filter(e=>e.outcome&&e.t<=shot.tick&&e.t>=shot.tick-5);
  // A frame can sit between actions, with nothing recorded at its own
  // tick. Carry the most recent event the bout had already recorded as
  // prior context, named as such; the exact-tick fields keep their
  // meaning and stay unknown when the frame itself caught nothing.
  const prior=frame.events.findLast(e=>e.t<=shot.tick&&e.type);
  const slot = n=>Number.isInteger(n)&&n>=0&&n<16?n:null;
  const actors=frame.players.slice(0,16).map(p=>short(p.id));
  return {schema:2,source,created:now,expires:Math.min(now+lifetime,deadline??Infinity),
    build:build||"unknown",rules:frame.version,venue:short(frame.options.venue),mode:short(frame.options.mode),
    scene:short(shot.scene),online,actors,quality:short(quality),reduced,blood,
    highlight:String(event.label||event.type||"Replay").replace(/[\u0000-\u001f]/g," ").slice(0,96),
    move:short(event.move??event.moveId),event:short(event.type),impact:shot.impact,tick:shot.tick,angle:angles[shot.angle],
    highlightOutcome:short(event.outcome),outcome:short(contact?.outcome),
    contacts:nearby.slice(-6).map(e=>({tick:e.t,type:short(e.type),move:short(e.move??e.moveId),
      outcome:short(e.outcome),attacker:slot(e.attacker??e.slot),defender:slot(e.defender??e.target)})),
    lastEvent:prior?{tick:prior.t,type:short(prior.type),move:short(prior.move??prior.moveId),
      outcome:short(prior.outcome)}:null};
}

// Accept only this bounded projection. No command tape, URL, design or room identity.
// Schema 1 is the original field set. Schema 2 adds lastEvent, the most
// recent recorded event at or before the frame, as prior context only.
const reportFields="schema source created expires build rules venue mode scene online actors quality reduced blood highlight move event impact tick angle highlightOutcome outcome contacts tags note rating views";
export function validReport(r,now=Date.now()){
  if(!fields(r,r?.schema===2?reportFields+" lastEvent":reportFields) ||
    ![1,2].includes(r?.schema) || !["human","agent"].includes(r.source) ||
    !Number.isSafeInteger(r.created)||!Number.isSafeInteger(r.expires)||r.created>now+60000||
    r.expires<=now||r.expires<=r.created||r.expires>r.created+lifetime||r.expires>now+lifetime+60000||
    !(r.build==="unknown"||typeof r.build==="string"&&/^[a-f0-9]{40}$/.test(r.build))||
    ![r.rules,r.tick,r.impact].every(integer)||![r.venue,r.mode,r.scene,r.quality,r.move,r.event,r.outcome,r.highlightOutcome].every(word)||
    ![r.online,r.reduced,r.blood].every(v=>typeof v==="boolean")||
    !Array.isArray(r.actors)||!r.actors.length||r.actors.length>16||!everyOwnSlot(r.actors,word)||
    !text(r.highlight,96)||!text(r.note,240)||!angles.includes(r.angle)||
    !(r.rating===null||Number.isFinite(r.rating)&&r.rating>=0&&r.rating<=10&&Number.isInteger(r.rating*2))||
    !Array.isArray(r.tags)||!r.tags.length||r.tags.length>Object.keys(labels).length||
    new Set(r.tags).size!==r.tags.length||!everyOwnSlot(r.tags,t=>word(t)&&Object.hasOwn(labels,t))||
    (r.tags.includes("retest")&&r.tags.length!==1)||
    !Array.isArray(r.contacts)||r.contacts.length>6||!everyOwnSlot(r.contacts,c=>
      fields(c,"tick type move outcome attacker defender")&&integer(c.tick)&&c.tick<=r.tick&&c.tick>=r.tick-5&&
      [c.type,c.move,c.outcome].every(word)&&[c.attacker,c.defender].every(n=>n===null||integer(n)&&n<16))||
    !Array.isArray(r.views)||!r.views.length||r.views.length>7)return false;
  if(r.schema===2){
    const le=r.lastEvent;
    if(!(le===null||fields(le,"tick type move outcome")&&integer(le.tick)&&le.tick<=r.tick&&
      [le.type,le.move,le.outcome].every(word)))return false;
  }
  const seen=new Set();
  return everyOwnSlot(r.views,(v,i)=>{
    if(!fields(v,"tick angle image width height camera landmarks")||!integer(v.tick)||!angles.includes(v.angle)||
      !integer(v.width)||!integer(v.height)||Math.min(v.width,v.height)<1||Math.max(v.width,v.height)>1280||
      !Array.isArray(v.landmarks)||v.landmarks.length>(r.online?0:r.actors.length)||
      !everyOwnSlot(v.landmarks,row=>Array.isArray(row)&&row.length===36&&everyOwnSlot(row,Number.isFinite))||
      !Array.isArray(v.camera)||v.camera.length!==8||!everyOwnSlot(v.camera,Number.isFinite)||
      typeof v.image!=="string"||v.image.length<128||v.image.length>132000||
      !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(v.image)||
      (!i&&(v.tick!==r.tick||v.angle!==r.angle))||Math.abs(v.tick-r.tick)>1||
      (v.tick!==r.tick&&v.angle!==r.angle))return false;
    const key=v.tick+"-"+v.angle;
    if(seen.has(key))return false;
    seen.add(key);return true;
  });
}
