// src/thumbstick.js
// Positions are fractions of the pad radius. Hysteresis keeps the run
// threshold stable when a thumb wobbles around the outside of the circle.
export function stickVector(x,z,running=false) {
  const distance = Math.hypot(x,z);
  if (distance <= .14) return { x:0, z:0, run:false };
  const scale = Math.min(1,(distance-.14)/.65) / distance;
  return {x:x*scale,z:z*scale,run:distance >= (running ? .71 : .88)};
}

export const movementTapWindowMs=95;

export function bindStick(el, active, onAim, onFlick) {
  let pointer, pointerType, bounds, startedAt, sampled;
  let pendingTouch, touchIdentifier, touchTarget, ambiguousPadContacts=false, observedPadContact=false;
  const stick = {x:0,z:0,run:false};
  const attached=()=>el.isConnected!==false;
  function retireUnavailable(){
    if(pointer==null || (attached() && active()))return false;
    reset();
    return true;
  }
  const primaryReleased=(e,kind=pointerType)=> (kind==="mouse" || kind==="pen" ||
    (kind==="touch" && Number.isInteger(e.buttons))) && (e.buttons & 1)===0;
  // A pointer ID can be reused after a missed release; explicit device
  // identity changes cannot extend the previous steering lifetime.
  const knownDevice=kind=>kind==="mouse" || kind==="pen" || kind==="touch";
  const changedDevice=e=>knownDevice(pointerType) && knownDevice(e.pointerType) && pointerType!==e.pointerType;
  // Reject invalid geometry or coordinates before they can poison aim consumers.
  function position(e,rect){
    if(![rect.left,rect.top,rect.width,rect.height,e.clientX,e.clientY].every(Number.isFinite) ||
       rect.width<=0 || rect.height<=0)return null;
    const x=(e.clientX-rect.left)*2/rect.width-1;
    const z=(e.clientY-rect.top)*2/rect.height-1;
    return Number.isFinite(Math.hypot(x,z))?{x,z}:null;
  }
  function move(e) {
    if (e.pointerId !== pointer) return;
    // An explicit primary release can arrive as pointermove after a missed up.
    // Never keep steering after the initiating button or pen tip is lifted.
    if (!attached() || !active() || changedDevice(e) || primaryReleased(e)) {
      reset();
      return;
    }
    const next=position(e,bounds);
    if(!next){reset();return;}
    const {x,z}=next;
    Object.assign(stick,stickVector(x,z,stick.run));
    el.style.setProperty("--tx",stick.x*61+"%");
    el.style.setProperty("--ty",stick.z*61+"%");
    el.classList.toggle("running",stick.run);
    onAim?.();
  }
  function reset(releasedAt) {
    const previous = pointer;
    const age=typeof releasedAt==="number"?releasedAt-startedAt:NaN;
    const flick=pointerType==="touch" && !sampled && attached() && active() &&
      age>=0 && age<=movementTapWindowMs && (stick.x||stick.z)?{...stick}:null;
    pointer = undefined;
    pointerType = undefined;
    bounds = undefined;
    pendingTouch = touchIdentifier = touchTarget = undefined;
    ambiguousPadContacts=observedPadContact=false;
    if (previous != null) {
      try {
        if (el.hasPointerCapture(previous)) el.releasePointerCapture(previous);
      } catch { /* The browser may already have ended this pointer. */ }
    }
    Object.assign(stick,{x:0,z:0,run:false});
    el.style.removeProperty("--tx");
    el.style.removeProperty("--ty");
    el.classList.remove("running","tracking");
    onFlick?.(flick);
    if (previous != null) onAim?.();
  }
  el.addEventListener("pointerdown", e=>{
    // Respect another control that already claimed this initiating press.
    if (!attached() || !active() || e.defaultPrevented || pointer!=null || e.button !== 0 ||
        primaryReleased(e,e.pointerType)) return;
    const nextBounds = el.getBoundingClientRect();
    if (!position(e,nextBounds)) return;
    // An inactive pointer has no future release to observe. Other capture
    // failures can still use the global movement/release fallback.
    try { el.setPointerCapture(e.pointerId); }
    catch (error) { if (error?.name === "NotFoundError") return; }
    // Claim only an admissible press; a rejected sample must not starve another control.
    e.preventDefault();
    bounds = nextBounds;
    pointer = e.pointerId;
    pointerType = e.pointerType;
    if(pointerType==="touch")pendingTouch={target:e.target,x:e.clientX,y:e.clientY};
    startedAt=e.timeStamp;sampled=false;
    onFlick?.(null);
    el.classList.add("tracking");
    move(e);
  });
  // Observe owned movement once, before descendant handlers can stop it.
  // This also covers outside drags when pointer capture is unavailable.
  window.addEventListener("pointermove",e=>{
    if(retireUnavailable())return;
    if(pointer!=null && e.pointerId===pointer){pendingTouch=undefined;move(e);}
  },true);
  // Reentry can report primary release before any movement arrives. Only
  // relinquish the matching contact; never synthesize steering or a flick.
  window.addEventListener("pointerover",e=>{
    if(retireUnavailable())return;
    if(pointer!=null && e.pointerId===pointer &&
       (changedDevice(e) || primaryReleased(e))) reset();
  },true);
  // Pointer IDs identify active contacts, not their lifetime or device type.
  // A new primary down or an explicit primary-up sample for the owned ID
  // retires a missed release before another control records its modifiers.
  window.addEventListener("pointerdown",e=>{
    if(retireUnavailable())return;
    if(pointer!=null && e.pointerId===pointer && (changedDevice(e) || (e.button===0 && e.buttons===1) ||
       (Number.isInteger(e.buttons) && e.buttons>=0 && primaryReleased(e,e.pointerType)))) reset();
  },true);
  const release = e => {
    if(retireUnavailable())return;
    if (e.pointerId !== pointer) return;
    // Capture transfer notifies the previous target before the new target.
    // Ignore that notification if this pad still owns pending capture.
    if (e.type==="lostpointercapture" && el.hasPointerCapture(pointer)) return;
    // A consumed release still retires ownership, but cannot reserve a flick.
    reset(e.type==="pointerup" && !e.defaultPrevented && !changedDevice(e)?e.timeStamp:undefined);
  };
  // Capture is best-effort. A disconnected pad may lose capture at document.
  // Observe the retargeted release before descendants can swallow it.
  for (const event of ["pointercancel","pointerup","lostpointercapture"])
    window.addEventListener(event, release, true);
  el.addEventListener("lostpointercapture", release);
  // Without a correlated ID, multiple contacts on the pad make the final
  // compatibility release insufficient to prove the initiating touch ended.
  function observePadContacts(live, ended=[]){
    if(pointerType!=="touch" || touchIdentifier!==undefined || ambiguousPadContacts)return;
    let count=0;
    for(const list of [live,ended])for(const contact of Array.from(list??[])){
      if(el.contains(contact.target) && ++count>1){ambiguousPadContacts=true;return;}
    }
  }
  // Once a live pad contact has been observed, a complete later snapshot
  // with no pad contacts proves target-only ownership is no longer live.
  // Do not infer the initiating ID or synthesize a release flick.
  function retireAbsentPad(live){
    if(pointerType!=="touch" || touchIdentifier!==undefined || !Number.isInteger(live?.length) || live.length<0)return false;
    const contacts=Array.from(live);
    if(contacts.some(contact=>!contact?.target))return false;
    if(contacts.some(contact=>el.contains(contact.target))){observedPadContact=true;return false;}
    if(!observedPadContact)return false;
    reset();
    return true;
  }
  // Touch.target is fixed for a contact lifetime. An identifier reused on
  // a different known target cannot extend a correlated steering hold.
  const liveIdentifiedTouch=t=>t.identifier===touchIdentifier && (!t.target || t.target===touchTarget);
  // Pointer and Touch identifiers are different namespaces. Correlate only
  // an unambiguous initiating contact; otherwise retain the target fallback.
  window.addEventListener("touchstart",e=>{
    if(retireUnavailable())return;
    // A subsequent complete touchstart can prove an identified contact ended
    // even if its release was lost. A changed identifier is a new lifetime.
    if(pointerType==="touch" && touchIdentifier!==undefined && e.touches && e.changedTouches &&
       (!Array.from(e.touches).some(liveIdentifiedTouch) ||
        Array.from(e.changedTouches).some(t=>t.identifier===touchIdentifier))){reset();return;}
    const previouslyObservedPad=observedPadContact;
    if(retireAbsentPad(e.touches))return;
    // A complete start containing only newly introduced pad contacts cannot
    // extend a previous uncorrelated ownership lifetime, even on the same pad.
    if(pointerType==="touch" && touchIdentifier===undefined && previouslyObservedPad && e.timeStamp>startedAt &&
       Number.isInteger(e.touches?.length) && Number.isInteger(e.changedTouches?.length)){
      const live=Array.from(e.touches),added=Array.from(e.changedTouches);
      const valid=contact=>contact?.target && Number.isInteger(contact.identifier);
      if(live.every(valid) && added.every(valid)){
        const pad=live.filter(contact=>el.contains(contact.target));
        const newIds=new Set(added.filter(contact=>el.contains(contact.target)).map(contact=>contact.identifier));
        if(pad.length && pad.every(contact=>newIds.has(contact.identifier))){reset();return;}
      }
    }
    observePadContacts(e.touches);
    if(!pendingTouch)return;
    const {target,x,y}=pendingTouch;
    pendingTouch=undefined;
    // A later touch at the same coordinates is not proof of identity.
    if(e.timeStamp!==startedAt)return;
    const matchesContact=t=>t.target===target && t.clientX===x && t.clientY===y;
    const matches=Array.from(e.changedTouches??[]).filter(matchesContact);
    const live=Array.from(e.touches??[]).filter(matchesContact);
    if(matches.length===1 && live.length===1 && Number.isInteger(matches[0].identifier) &&
       live[0].identifier===matches[0].identifier){
      touchIdentifier=matches[0].identifier;touchTarget=matches[0].target;
    }
  },{capture:true,passive:true});
  // Continued activity on another finger can reveal an undelivered release.
  // Only a correlated identity and a complete live-contact list prove absence.
  window.addEventListener("touchmove",e=>{
    if(retireUnavailable())return;
    if(retireAbsentPad(e.touches))return;
    observePadContacts(e.touches);
    if(pointerType==="touch" && touchIdentifier!==undefined && e.touches &&
       !Array.from(e.touches).some(liveIdentifiedTouch))reset();
  },{capture:true,passive:true});
  // Safari may end a touch without delivering the expected pointer release.
  // Do not clear steering when the other thumb lets go of an action button.
  const endTouch = e => {
    if(retireUnavailable())return;
    if(pointerType!=="touch" || !e.touches)return;
    observePadContacts(e.touches,e.changedTouches);
    const ownsTouch=touch=>touchIdentifier===undefined ? el.contains(touch.target) : liveIdentifiedTouch(touch);
    if(Array.from(e.touches).some(ownsTouch)){
      // A partial release can be our first observation of a live pad contact.
      if(touchIdentifier===undefined)observedPadContact=true;
      return;
    }
    // Absence proves retirement, not that this event ended the initiating contact.
    // Keep the legacy target fallback when no identifier or change list is available.
    const releasedOwner=e.changedTouches==null ? touchIdentifier===undefined : Array.from(e.changedTouches).some(touch=>touchIdentifier===undefined ? ownsTouch(touch) : touch.identifier===touchIdentifier && touch.target===touchTarget);
    reset(e.type==="touchend" && !e.defaultPrevented && releasedOwner &&
      (touchIdentifier!==undefined || !ambiguousPadContacts)?e.timeStamp:undefined);
  };
  for (const event of ["touchend","touchcancel"])
    window.addEventListener(event, endTouch, {capture:true,passive:true});
  for (const event of ["resize","blur","pagehide"])
    window.addEventListener(event, reset);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") reset();
  });
  return {stick,reset,retireUnavailable,markSampled(){if(stick.x||stick.z)sampled=true;}};
}
