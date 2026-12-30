// src/director.js
import {roughThrows} from "./roughhouse.js";
const power=new Set(roughThrows.flat().map(row=>row[0]));
const landingAngle=id=>/suplex|whirl|gutwrench/.test(id)?"Corner":"Apron";
import {aerialThrows} from "./first-bell.js";
const catches=new Set(aerialThrows.flat().map(row=>row[0]));
export const angles = ["Auto","Apron","Hard cam","Corner","Crane","Ringside"];
export const rates = [1, .85, .7, .5, .25];

export function cycle(items,value) {
  return items[(items.indexOf(value)+1)%items.length];
}

// All positions stay on the same side of the action so a camera change
// preserves the left/right controls. Frustum clearance runs after the cut.
export function frameAngle(name, eye, target, live, cx, cz, distance) {
  const low = live.some(f => ["down","cover","covered","caught"].includes(f.mode));
  const floor = live.every(f=>f.outside) ? -.67 : live.some(f=>f.outside) ? -.31 : 0;
  const focus = floor + (low ? .61 : 1.03);
  const d = distance;
  target.set(cx,focus,cz);
  if (name==="Ringside" || name==="Flight") {
    // Ease through a crossover. A single remaining wrestler has no opposing axis.
    const x = live.length===2 ? live[0].x-live[1].x : 1;
    const z = live.length===2 ? live[0].z-live[1].z : 0;
    const yaw = Math.atan2(-z,Math.abs(x))*Math.tanh(x*2.2);
    const angle = Math.max(-1.04,Math.min(1.04,yaw));
    const follow = name==="Flight";
    target.y += follow ? .79 : 0;
    eye.set(cx+d*(follow?.92:.72)*Math.sin(angle),floor+(follow?2.5:low?1.32:1.58),
      cz+d*(follow?.92:.72)*Math.cos(angle));
  }
  if (name==="Apron") eye.set(cx-.24*d,floor+(low?1.05:1.34),cz+.79*d);
  if (name==="Hard cam") eye.set(cx,floor+1.28+.38*d,cz+1.05*d);
  if (name==="Corner") eye.set(cx+.68*d,floor+1.4+.44*d,cz+.62*d);
  if (name==="Crane") eye.set(cx,floor+d*1.2,cz+d*.24);
}

// A single cut for the release, then a short matched hold on the landing.
// Never cut during the reversal window, switch the input axis or cover a count.
export function impactAngle(m, live, spectator=false) {
  if (m.pin || m.lock || m.showground || m.showcase!=null || live.length!==2) return;
  const flight = live.find(f=>f.mode==="attack" && f.airFrom && f.action &&
    (f.action.startsWith("aerial") || f.action==="frog_splash") && f.age < 44);
  if (flight) return {name:"Flight",slot:flight.slot};
  const landing=m.events.findLast(e=>["dive-hit","dive-miss","signature"].includes(e.type) && e.t<=m.tick && m.tick-e.t<=17);
  if (landing) return {hold:true,slot:landing.slot};
  // Follow a committed ring crossing from the open apron side; preserve the
  // existing no-cut constraints and do not take control of a live player.
  if(m.version>=39&&spectator){
    const crossing=live.find(f=>["ring-in","ring-out"].includes(f.mode)&&f.age>=5&&f.age<f.duration-5);
    if(crossing)return {name:"Apron",slot:crossing.slot};
  }
  const owner=live.find(f=>f.mode==="throw" && (f.releaseMove?.lane || power.has(f.action)?f.age>6:f.age>13 && f.duration>=43));
  if (owner) {
    const id=owner.action;
    if (id==="arm_drag" || id==="takedown") return;
    const phase=owner.age/owner.duration;
    if(owner.releaseMove?.lane)return {name:"Hoist",slot:owner.slot,phase};
    if(power.has(id))return {name:phase<.71?"Hoist":landingAngle(id),slot:owner.slot,phase};
    if(catches.has(id))return {name:phase<.69?"Hoist":"Apron",slot:owner.slot,phase};
    if (owner.rack?.id && phase<.72 && !m.players[owner.target]?.spillLanding)
      return {name:"Hoist",slot:owner.slot,phase};
    if (!owner.spillLanding && !owner.rear && phase<.681 && owner.duration>=49 &&
        /signature_|jackhammer|driver|press|hammer|bomb|suplex/.test(id))
      return {name:"Hoist",slot:owner.slot,phase};
    return /suplex|driver|bomb|signature_|breaker|buster|hammer|slam/.test(id) ?
      {name:/suplex|hammer/.test(id)?"Corner":"Apron",slot:owner.slot} : undefined;
  }
  const event=m.events.findLast(e=>e.type==="throw" && e.t<=m.tick && m.tick-e.t<=14);
  if(event?.branch)return {name:"Apron",slot:event.slot,hold:true};
  if(event && power.has(event.move))return {name:landingAngle(event.move),slot:event.slot,hold:true};
  if (event && catches.has(event.move))return {name:"Apron",slot:event.slot,hold:true};
  if (!event || !/suplex|driver|bomb|breaker|buster|hammer|slam/i.test(event.label)) return;
  return {name:/suplex|hammer/i.test(event.label)?"Corner":"Apron",slot:event.slot,hold:true};
}

// Aim across the exchange, so the near wrestler's shoulder doesn't cover
// a diagonal strike. Retain the shoulder while they pass nearly in line.
// The target yaw is capped before the existing camera spring runs.
export function exchangeYaw(x,z,previous,dt) {
  const range=Math.hypot(x,z);
  if(range<.01)return previous??0;
  const side=Math.abs(x)<range*.16 && previous ? Math.sign(previous) : x*z>0?-1:1;
  const offset=Math.atan2(Math.abs(z),Math.abs(x));
  const near=Math.min(1,Math.max(0,(3.5-range)/1.75));
  const amount=near*near*(3-2*near);
  const aim=.14*(1-amount)+side*Math.min(1.10,.81*offset)*amount;
  if(previous==null)return aim;
  const travel=Math.max(0,Math.min(dt,.08))*2.65;
  return previous+Math.max(-travel,Math.min(travel,aim-previous));
}

// A normal side-on exchange lines the camera up with the boots during
// a shoulder carry. Open across the chest and keep the nearest side of
// the ring. Never cross the pair to follow a turn or an escape attempt.
export function shoulderYaw(facing,previous,dt) {
  const origin=previous??0;
  const delta=facing-origin;
  const across=.5*Math.atan2(Math.sin(2*delta),Math.cos(2*delta));
  const shift=across-Math.sign(across)*Math.min(.32,Math.abs(across));
  const budget=previous==null?Math.PI:Math.max(0,Math.min(.08,dt))*3.35;
  return origin+Math.max(-budget,Math.min(budget,shift));
}

// At the cut, reserve a clear lane from the camera to the lift. Measure
// the official against the sightline in metres and rotate the minimum
// angle to open it. Hold the selected side through the subsequent landing.
export function clearLiftYaw(preferred,x,z) {
  const along=x*Math.sin(preferred)+z*Math.cos(preferred);
  const across=x*Math.cos(preferred)-z*Math.sin(preferred);
  const width=1.36;
  if(along<=0 || Math.abs(across)>=width) return preferred;
  const required=Math.asin(Math.min(1,width/Math.hypot(x,z)));
  const change=Math.min(.76,required-Math.atan2(Math.abs(across),along));
  const side=across===0 ? Math.sign(Math.sin(preferred))||1 : Math.sign(across);
  return preferred-side*change;
}
