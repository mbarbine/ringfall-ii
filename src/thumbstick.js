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
  let pointer, pointerType, bounds;
  const stick = {x:0,z:0,run:false};
  function move(e) {
    if (e.pointerId !== pointer) return;
    if (!active() || (e.pointerType === "mouse" && e.buttons === 0)) {
      reset();
      return;
    }
    const x = (e.clientX-bounds.left)*2/bounds.width-1;
    const z = (e.clientY-bounds.top)*2/bounds.height-1;
    Object.assign(stick,stickVector(x,z,stick.run));
    el.style.setProperty("--tx",stick.x*61+"%");
    el.style.setProperty("--ty",stick.z*61+"%");
    el.classList.toggle("running",stick.run);
    onAim?.();
  }
  function reset() {
    const previous = pointer;
    pointer = undefined;
    pointerType = undefined;
    bounds = undefined;
    if (previous != null) {
      try {
        if (el.hasPointerCapture(previous)) el.releasePointerCapture(previous);
      } catch { /* The browser may already have ended this pointer. */ }
    }
    Object.assign(stick,{x:0,z:0,run:false});
    el.style.removeProperty("--tx");
    el.style.removeProperty("--ty");
    el.classList.remove("running","tracking");
    if (previous != null) onAim?.();
  }
  el.addEventListener("pointerdown", e=>{
    if (!active() || pointer!=null || e.button !== 0) return;
    e.preventDefault();
    bounds = el.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    pointer = e.pointerId;
    pointerType = e.pointerType;
    try { el.setPointerCapture(pointer); } catch { /* Global release still applies. */ }
    el.classList.add("tracking");
    move(e);
  });
  el.addEventListener("pointermove",move);
  const release = e => { if (e.pointerId === pointer) reset(); };
  // Capture is best-effort. Releases outside the pad must still clear intent.
  for (const event of ["pointercancel","pointerup"])
    window.addEventListener(event, release, true);
  el.addEventListener("lostpointercapture", release);
  // Safari may end a touch without delivering the expected pointer release.
  // Do not clear steering when the other thumb lets go of an action button.
  const endTouch = e => {
    if (pointerType === "touch" && !Array.from(e.touches).some(touch => el.contains(touch.target))) reset();
  };
  for (const event of ["touchend","touchcancel"])
    window.addEventListener(event, endTouch, {capture:true,passive:true});
  for (const event of ["resize","blur","pagehide"])
    window.addEventListener(event, reset);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") reset();
  });
  return {stick,reset};
}
