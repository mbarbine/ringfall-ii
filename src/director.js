// src/director.js
export const angles = ["Auto","Apron","Hard cam","Corner","Crane"];
export const rates = [.85, .7, 1];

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
  if (name==="Apron") eye.set(cx-.24*d,floor+(low?1.05:1.34),cz+.79*d);
  if (name==="Hard cam") eye.set(cx,floor+1.28+.38*d,cz+1.05*d);
  if (name==="Corner") eye.set(cx+.68*d,floor+1.4+.44*d,cz+.62*d);
  if (name==="Crane") eye.set(cx,floor+d*1.2,cz+d*.24);
}

// A single cut for the release, then a short matched hold on the landing.
// Never cut during the reversal window, switch the input axis or cover a count.
export function impactAngle(m, live) {
  if (m.pin || m.lock || m.showground || m.showcase!=null || live.length!==2) return;
  const owner=live.find(f=>f.mode==="throw" && f.age>13 && f.duration>=43);
  if (owner) {
    const id=owner.action;
    if (id==="arm_drag" || id==="takedown") return;
    return /suplex|driver|bomb|signature_|breaker|buster|hammer|slam/.test(id) ?
      {name:/suplex|hammer/.test(id)?"Corner":"Apron",slot:owner.slot} : undefined;
  }
  const event=m.events.findLast(e=>e.type==="throw" && m.tick-e.t<=14);
  if (!event || !/suplex|driver|bomb|breaker|buster|hammer|slam/i.test(event.label)) return;
  return {name:/suplex|hammer/i.test(event.label)?"Corner":"Apron",slot:event.slot,hold:true};
}
