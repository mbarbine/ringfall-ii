// src/thumbstick.js
// Positions are fractions of the pad radius. Hysteresis keeps the run
// threshold stable when a thumb wobbles around the outside of the circle.
export function stickVector(x,z,running=false) {
  const distance = Math.hypot(x,z);
  if (distance <= .14) return { x:0, z:0, run:false };
  const scale = Math.min(1,(distance-.14)/.65) / distance;
  return {x:x*scale,z:z*scale,run:distance >= (running ? .71 : .88)};
}

export function bindStick(el, active, onAim) {
  let pointer, bounds;
  const stick = {x:0,z:0,run:false};
  function move(e) {
    if (e.pointerId !== pointer) return;
    const x = (e.clientX-bounds.left)*2/bounds.width-1;
    const z = (e.clientY-bounds.top)*2/bounds.height-1;
    Object.assign(stick,stickVector(x,z,stick.run));
    el.style.setProperty("--tx",stick.x*61+"%");
    el.style.setProperty("--ty",stick.z*61+"%");
    el.classList.toggle("running",stick.run);
    onAim?.();
  }
  function reset() {
    const wasTracking = pointer != null;
    pointer = undefined;
    Object.assign(stick,{x:0,z:0,run:false});
    el.style.removeProperty("--tx");
    el.style.removeProperty("--ty");
    el.classList.remove("running","tracking");
    if (wasTracking) onAim?.();
  }
  el.addEventListener("pointerdown", e=>{
    if (!active() || pointer!=null) return;
    e.preventDefault();
    bounds = el.getBoundingClientRect();
    pointer = e.pointerId;
    el.setPointerCapture(pointer);
    el.classList.add("tracking");
    move(e);
  });
  el.addEventListener("pointermove",move);
  for (const event of ["pointercancel","pointerup","lostpointercapture"])
    el.addEventListener(event,e=>{if(e.pointerId===pointer) reset()});
  window.addEventListener("resize", reset);
  return {stick,reset};
}
