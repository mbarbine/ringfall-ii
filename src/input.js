import {impactPulse} from "./impact-haptics.js";
import {noteLocalReservation,noteLocalTranslation} from "./local-reservation-receipt.js";
import { bindStick, movementTapWindowMs } from "./thumbstick.js";
import { enqueuePress, captureLimit, intentCaptureLimit } from "./command-queue.js";
import { currentRules } from "./simulation.js";
export { movementTapWindowMs };
// All devices produce the same per-tick command. Held buttons cannot repeat edge actions.
const keys = {
  KeyJ: "punch",
  KeyK: "kick",
  KeyH: "headbutt",
  KeyL: "grapple",
  KeyE: "action",
  KeyQ: "dodge",
  Space: "jump",
  KeyT: "taunt",
  KeyR: "corner",
  KeyF: "prop",
  KeyU: "fly",
  KeyY: "throw",
};
// Keep a brief steering flick that falls entirely between simulation samples.
const movementKeys=new Set(["KeyA","KeyD","KeyW","KeyS","ArrowLeft","ArrowRight","ArrowUp","ArrowDown"]);


// Preserve existing custom bindings. Direct moves are fallbacks on unbound keys.
export const extraKeys={KeyV:"kung",KeyB:"smack",KeyN:"slam",KeyM:"drag",KeyU:"fly"};
const padChord={12:"kung",14:"smack",13:"slam",15:"drag"};
// View/Share with RB calls an ordinary throw rather than signature Action.
const padThrow={button:8,since:39};
const controlAvailable=el=>!!el && el.isConnected!==false && !el.disabled &&
  !el.matches?.(":disabled") && el.dataset.resting===undefined;
const touchOwner=({control,element})=>controlAvailable(element) &&
  (element.dataset.command || element.dataset.control)===control;
// Pointer IDs are contact-scoped. A known device change or explicit primary
// release retires stale modifiers before the next command captures them.
const knownPointerDevice=kind=>kind==="mouse" || kind==="pen" || kind==="touch";
const changedPointerDevice=(touch,e)=>knownPointerDevice(touch.pointerType) &&
  knownPointerDevice(e.pointerType) && touch.pointerType!==e.pointerType;
const chordDevice=kind=>kind==="mouse" || kind==="pen";
const primaryButtonReleased=e=>chordDevice(e.pointerType) &&
  Number.isInteger(e.buttons) && e.buttons>=0 && (e.buttons & 1)===0;
// A final secondary up proves the primary contact ended earlier. Never
// translate that cancellation into a deliberate Guard-slide attack.
const secondaryLift=(touch,e)=>(chordDevice(touch.pointerType)||chordDevice(e.pointerType)) &&
  Number.isInteger(e.button) && e.button>0;
const stickAxis=value=>Math.abs(value??0)>.18 ? Math.max(-1,Math.min(1,value)) : 0;
const padAxesKnown=pad=>Number.isFinite(pad?.axes?.[0]) && Number.isFinite(pad?.axes?.[1]);
const unavailablePad=Symbol("unavailable-pad");
function currentPad(auxiliary=false) {
  let pads;
  try { pads = navigator.getGamepads?.(); }
  catch(error) {
    // A transient auxiliary query is not evidence that the selected pad left.
    // Polling and permission denial still invalidate its physical baseline.
    return auxiliary && error?.name!=="SecurityError" ? unavailablePad : undefined;
  }
  if (!pads) return;
  for (let i = 0; i < pads.length; i++) {
    if (pads[i] && pads[i].connected!==false) return pads[i];
  }
}
const samePad=(owner,pad)=>!!owner && !!pad && owner.index===pad.index && owner.id===pad.id;
const padActions = {
  0: "punch", 1: "kick", 2: "grapple", 3: "action", 4: "dodge",
  6: "corner", 7: "jump", 8: "taunt", 9: "fly", 11: "prop", 12: "headbutt",
  14: "call1", 13: "call2", 15: "call3",
};

const allowedKey=code=>/^(Key[BCE-HJ-RT-VX-Z]|Digit[0-9]|Space)$/.test(code);
const newActions={headbutt:"KeyH",fly:"KeyU",throw:"KeyY"};
// Upgrade only complete older maps, preserving every deliberate assignment.
export function migrateBindings(saved) {
  if(!saved || typeof saved!=="object" || Array.isArray(saved))return {...keys};
  const map={...saved},defaults=Object.values(keys),values=Object.values(map);
  const missing=defaults.filter(action=>!values.includes(action));
  if(!Object.keys(map).every(allowedKey) || new Set(values).size!==values.length ||
      values.some(action=>!defaults.includes(action)) || missing.some(action=>!newActions[action]))return {...keys};
  for(const action of missing) {
    const free=[newActions[action],"KeyY","KeyG","KeyX","KeyZ","KeyH","KeyU","KeyC","KeyO","KeyP"]
      .find(code=>!Object.hasOwn(map,code));
    if(!free)return {...keys};
    map[free]=action;
  }
  return map;
}
// Local-only capture receipts complement simulation receipts without changing the wire or replay.
export const inputCaptureHistoryLimit=32;
function captureReceipt(input,edge,status,reason,queueMs) {
  const {pressId,act}=edge.command;
  if(pressId==null)return;
  const log=input.captureHistory??(input.captureHistory=[]);
  const entry={pressId,act,at:edge.at,status,...(reason?{reason}:{}),...(queueMs==null?{}:{queueMs})};
  const index=log.findIndex(receipt=>receipt.pressId===pressId);
  if(index>=0)log[index]=entry;
  else {log.push(entry);if(log.length>inputCaptureHistoryLimit)log.shift();}
  input.onTrace?.(entry,edge.source);
}
function authoritySnapshot({status,reason,tick,move,act}) {
  return {status,reason,tick,...(act?{act}:{}),...(status==="started" && move ? {move} : {})};
}
function discardCaptures(input,reason) {
  for(const edge of input.edges)captureReceipt(input,edge,"canceled",reason);
  input.edges.length=0;
}
export class Input {
  constructor(active, onPress, onAim, rules = () => currentRules) {
    this.onPress = onPress;
    this.keys={...keys};
    this.held = new Set();
    this.clickGuard = false;
    this.edges = [];
    this.padButtons = [];
    this.queueMs = null;
    this.lastEdgeAt = null;
    this.active = active;
    this.rules = rules;
    const {stick,reset,retireUnavailable,markSampled} = bindStick(document.getElementById("stick"),active,onAim,flick=>{
      this.touchFlick=flick && this.rules()>=39 ? {...flick,at:performance.now()} : null;
      if(this.touchFlick && this.onPress)queueMicrotask(this.onPress);
    });
    this.markStickSampled=markSampled;
    this.stick = stick;
    this.resetStick = reset;
    this.retireStick = retireUnavailable;
    const tray = document.getElementById("moves-tray");
    const more = document.getElementById("more-moves");
    this.openTray = open => {
      tray.hidden=!open;
      more.setAttribute("aria-expanded",String(open));
      more.textContent=open?"Close":"More";
      document.getElementById("game").classList.toggle("expanded",open);
    };
    more.addEventListener("click",()=>{ if (active()) this.openTray(tray.hidden); });
    for (const node of [tray,document.getElementById("rough"),document.getElementById("calls"),document.getElementById("stick"),document.querySelector(".buttons")].filter(Boolean))
      node.addEventListener("contextmenu",e=>e.preventDefault());
    this.touches = new Map();
    // A trusted fresh down retires a stale hold before widgets can consume it.
    // Only the existing bubble handler can admit an action or modifier.
    window.addEventListener("keydown", e => {
      if(active()&&e.isTrusted===true&&e.repeat===false)this.held.delete(e.code);
    }, {capture:true});
    window.addEventListener("keydown", (e) => {
      if (!active() || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      // Native text editing owns its keystrokes; combat letters still work
      // when an ordinary action button retains focus after activation.
      if(e.target?.isContentEditable || e.target?.closest?.("input,select,textarea,[role='textbox'],[role='combobox'],[role='spinbutton'],[role='listbox'],[role='slider']"))return;
      // Focused buttons own Space/Enter and receive the browser's accessible click.
      const button=(e.code==="Space"||e.code==="Enter")&&e.target?.closest?.("button");
      if(button){
        if(button.disabled||button.hidden||e.repeat)e.preventDefault();
        return;
      }
      // Space activates native and ARIA widgets. Arrow keys inside composite
      // widgets belong to navigation, even if a descendant has focus.
      if(e.code==="Space" && e.target?.closest?.("summary,a[href],[role='button'],[role='link'],[role='checkbox'],[role='switch'],[role='radio'],[role='tab'],[role='menuitem'],[role='menuitemcheckbox'],[role='menuitemradio']"))return;
      if(e.code?.startsWith("Arrow") && !e.target?.closest?.("[data-control]") &&
          e.target?.closest?.("[role='tablist'],[role='radiogroup'],[role='menu'],[role='menubar'],[role='tree'],[role='treegrid'],[role='grid'],[role='toolbar']"))return;
      if (
        this.keys[e.code] || extraKeys[e.code] || /^Digit[1-4]$/.test(e.code) ||
        [
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
          "ShiftLeft",
          "ShiftRight",
        ].includes(e.code)
      )
        e.preventDefault();
      // Auto-repeat cannot reacquire ownership after focus or an input reset.
      if(e.repeat&&!this.held.has(e.code))return;
      // Only a physical rising edge may create a command or refresh a tap.
      const fresh=!e.repeat&&!this.held.has(e.code);
      // A quick brake can begin and end between two rendered frames.
      if (fresh && e.code === "KeyI") {
        this.captureGuard((this.rules?.() ?? currentRules)>=39 ? 10 : 1);
        if(this.onPress)queueMicrotask(this.onPress);
      }
      if(fresh&&this.keys[e.code])this.push(this.keys[e.code], e.timeStamp);
      else if(fresh && extraKeys[e.code])this.push(extraKeys[e.code],e.timeStamp);
      else if(fresh && /^Digit[1-4]$/.test(e.code))this.push("call"+e.code.at(-1),e.timeStamp);
      this.held.add(e.code);
      if(fresh && movementKeys.has(e.code) && this.captureMovement(performance.now()) && this.onPress)
        queueMicrotask(this.onPress);
    });
    // Release owned keys before a descendant can stop propagation; never claim keyup.
    window.addEventListener("keyup", (e) => this.held.delete(e.code), {capture:true});
    window.addEventListener("blur", () => this.clear());
    // A page can be hidden or cached without a window blur. Release local ownership.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") this.clear();
    });
    window.addEventListener("pagehide", () => this.clear());
    // Observe the idle replacement now. Its first attack after connection
    // may arrive before the next poll and must not become its held baseline.
    window.addEventListener("gamepadconnected", e => {
      const modern=(this.rules?.()??currentRules)>=39;
      const selected=currentPad(modern);
      if(!active())this.padSeen=true;
      if(selected===unavailablePad){
        if(samePad(this.padOwner,e.gamepad))this.syncPadOwnership(null);
        return;
      }
      if(samePad(this.padOwner,e.gamepad) && samePad(e.gamepad,selected))this.syncPadOwnership(null);
      this.syncPadOwnership(selected);
      this.observePadReleases(selected);
    });
    window.addEventListener("gamepaddisconnected", e => {
      if(!samePad(this.padOwner,e.gamepad)){
        if((this.rules?.()??currentRules)>=39)this.observePadReleases(currentPad(true));
        return;
      }
      this.syncPadOwnership(null);
      // The browser may still expose the disconnected device. Only a
      // distinguishable fallback can safely establish a new baseline here.
      const selected=currentPad();
      if(!samePad(e.gamepad,selected))this.syncPadOwnership(selected);
    });
    // A capture request can fail, so an up/cancel anywhere in the page must
    // release the original button. Lost capture uses the same one-shot path.
    const release = (e) => {
      const touch = this.touches.get(e.pointerId);
      if (!touch) return;
      const {control:k,element:el} = touch;
      // A previous target can report capture loss after this button has
      // already acquired the pointer. Keep the new owner's hold.
      if(e.type==="lostpointercapture" && el.hasPointerCapture?.(e.pointerId))return;
      const lifted=e.type==="pointerup" && touchOwner(touch) && !changedPointerDevice(touch,e) && !secondaryLift(touch,e);
      if (lifted && !e.defaultPrevented && k==="guard" && active()) {
        // A deliberate Guard release can slide to a move. Cancellation cannot.
        const target=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-control]");
        const act=target?.dataset.command || target?.dataset.control;
        if (controlAvailable(target) && !target.classList.contains("held") &&
            (Object.values(keys).includes(act) || Object.values(extraKeys).includes(act) || /^call[1-4]$/.test(act))) {
          // Match a second-finger attack while Guard is still physically held.
          this.guardTap=0;
          this.push(act,e.timeStamp,undefined,touch.pointerType??"pointer");
        }
      }
      this.touches.delete(e.pointerId);
      const remaining = [...this.touches.values()];
      if (k==="guard" && !lifted && !remaining.some(t=>t.control==="guard") && this.guardSource==="touch") this.guardTap=0;
      if (!remaining.some(t=>t.element===el)) el.classList.remove("held");
      if (!tray.hidden && k!=="run" && !k.startsWith("call")) this.openTray(false);
    };
    this.pruneTouches=()=>{
      for(const [pointerId,touch] of this.touches)
        if(!touchOwner(touch))release({pointerId,type:"pointercancel"});
    };
    // Lost capture may be retargeted after the original button is removed.
    for (const type of ["pointerup","pointercancel","lostpointercapture"]) window.addEventListener(type,release,true);
    // Mouse and pen chords emit pointermove when their initiating primary input
    // is released before another button. Cancel that hold without a Guard slide.
    for(const type of ["pointermove","pointerover"])window.addEventListener(type,e=>{
      // Capture may never have been established; a removed owner cannot keep steering.
      const touch=this.touches.get(e.pointerId);
      if(touch && (touch.element.isConnected===false || changedPointerDevice(touch,e) ||
          primaryButtonReleased(e)))release(e);
    },true);
    // A missing pointerup can leave a modifier owned by a dead contact.
    // Neither an unrelated touch ending nor a pen release ends the others.
    for(const type of ["touchend","touchcancel"])window.addEventListener(type,e=>{
      if(e.touches?.length!==0)return;
      for(const [pointerId,touch] of this.touches)
        if(touch.pointerType==="touch")release({pointerId,type:"pointercancel"});
    },{capture:true,passive:true});
    window.addEventListener("pointerdown",e=>{
      // Retire a stale lifetime even if its next observed down is nonprimary.
      const touch=this.touches.get(e.pointerId);
      if(touch && (changedPointerDevice(touch,e) || (e.button===0 && e.buttons===1) ||
          primaryButtonReleased(e)))
        release({pointerId:e.pointerId,type:"pointercancel"});
    },true);
    for (const el of document.querySelectorAll("[data-control]")) {
      el.addEventListener("pointerdown", (e) => {
        if (!active() || e.defaultPrevented || !controlAvailable(el) ||
            this.touches.has(e.pointerId) || (e.button ?? 0)!==0) return;
        e.preventDefault();
        // Capture can fail if the pointer ended while WebGL was drawing.
        // The press still belongs to the fighter.
        let canHold=true;
        try { el.setPointerCapture(e.pointerId); }
        catch(error) { if(error?.name==="NotFoundError")canHold=false; }
        const k = el.dataset.command || el.dataset.control;
        if(canHold)this.touches.set(e.pointerId,{control:k,element:el,pointerType:e.pointerType});
        // Retain a short tap until the next simulation samples, even on a
        // frame that stalls while uploading a texture. Slides keep the chord.
        if(k==="guard" && canHold){
          this.captureGuard(10);
          this.guardSource="touch";
          if(this.onPress)queueMicrotask(this.onPress);
        }
        if (Object.values(keys).includes(k) || Object.values(extraKeys).includes(k) || k.startsWith("call"))
          this.push(k, e.timeStamp,undefined,e.pointerType??"pointer");
        if(canHold)el.classList.add("held");
      });
      // Assistive technology and keyboard activation can send a click
      // with no preceding pointerdown. A mouse click has already fired.
      el.addEventListener("click",e=>{
        if(!active() || e.defaultPrevented || !controlAvailable(el) || e.detail!==0 || e.pointerType)return;
        const k=el.dataset.command || el.dataset.control;
        // Click-only Guard has its own hold; keyboard and touch remain independent.
        if(k==="guard"){
          this.clickGuard=!this.clickGuard;
          if(this.clickGuard)this.captureGuard();
          else this.guardTap=0;
          if(this.onPress)queueMicrotask(this.onPress);
          return;
        }
        if(Object.values(keys).includes(k) || Object.values(extraKeys).includes(k) || k.startsWith("call"))
          this.push(k,e.timeStamp,undefined,"activation");
      });
      el.addEventListener("lostpointercapture", release);
    }
  }
  bind(panel,reset,storage){
    const defaults=Object.values(keys);
    const saved=storage.get("bindings",null);
    this.keys=migrateBindings(saved);
    const names={grapple:"Grab",action:"Action",dodge:"Dodge",corner:"Corner",prop:"Gear",punch:"Punch",kick:"Kick",jump:"Jump",taunt:"Taunt",headbutt:"Headbutt",throw:"Throw",fly:"Fly"};
    let pending;
    const draw=()=>{
      pending=null;
      panel.replaceChildren();
      for(const act of defaults){
        const button=document.createElement("button");
        const code=Object.keys(this.keys).find(c=>this.keys[c]===act);
        button.textContent=names[act]+" · "+code.replace(/^(Key|Digit)/,"");
        button.onclick=()=>{
          if(pending)pending.button.textContent=pending.label;
          pending={button,code,label:button.textContent};
          button.textContent="Press a key…";
        };
        panel.append(button);
      }
    };
    const save=()=>{storage.set("bindings",this.keys);this.clear();draw();};
    reset.onclick=()=>{this.keys={...keys};save();};
    panel.closest("dialog").addEventListener("close",draw);
    window.addEventListener("keydown",e=>{
      if(!pending||e.ctrlKey||e.metaKey||e.altKey)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.key==="Escape")return draw();
      if(!allowedKey(e.code)){pending.button.textContent="Use a free letter, number or Space";return;}
      const old=pending.code,swap=this.keys[e.code],current=this.keys[old];
      delete this.keys[old];
      if(swap)this.keys[old]=swap;
      this.keys[e.code]=current;save();
    },true);
    draw();
  }
  get pendingAction() {
    // Service the edge during a stalled paint, never spend the whole tap
    // in the input timer while the player is still looking at the old pose.
    return this.edges.length > 0 || this.guardTap>0 && !this.guardSampled;
  }
  recentMovement() {
    let latest=this.moveCapture;
    if(this.touchFlick && (!latest || this.touchFlick.at>latest.at))latest=this.touchFlick;
    if(this.padFlick && (!latest || this.padFlick.at>latest.at))latest=this.padFlick;
    return latest;
  }
  get pendingMovement() {
    const capture=this.recentMovement();
    if(!capture)return false;
    const age=performance.now()-capture.at;
    return age>=0 && age<=movementTapWindowMs;
  }
  captureMovement(at) {
    if((this.rules?.()??currentRules)<39)return false;
    const {x,z,run}=this.controls(currentPad(true));
    this.moveCapture=x||z?{x,z,run,at}:null;
    return !!this.moveCapture;
  }
  // Consume once even when live steering, a deliberate action or Guard wins.
  takeMovement(controls,edge,rules,now) {
    const capture=this.recentMovement();
    this.moveCapture=this.touchFlick=this.padFlick=null;
    if(rules<39 || !capture || now<capture.at || now-capture.at>movementTapWindowMs ||
       edge || controls.guard || controls.x || controls.z)return;
    Object.assign(controls,{x:capture.x,z:capture.z,run:controls.run||capture.run});
  }
  captureGuard(ticks=1,source=null) {
    // Keyboard and pointer taps can span a short recovery. The pad keeps
    // its single edge because RB also arms dedicated button chords.
    this.guardTap = ticks;
    this.guardSource=source;
    this.guardSampled=false;
    this.guardAfter = this.pressSerial ?? 0;
  }
  // Preserve modifiers at press time, even if keyup precedes the next frame.
  push(act, at, controls, source=controls?"gamepad":"keyboard") {
    if(this.active && !this.active())return;
    if(act==="action")act=this.climbShortcut?.()??act;
    const command=act.startsWith("call")?this.resolveCall?.(act):{...(controls ?? this.controls(currentPad((this.rules?.()??currentRules)>=39))),act};
    if(!command){
      // Use a local-only ID so an unavailable special never renumbers accepted presses.
      const pressId=this.unavailableCaptureId=(this.unavailableCaptureId??0)-1;
      captureReceipt(this,{command:{act,pressId},at,source},"rejected","call-unavailable");
      return;
    }
    const pressId=this.pressSerial=(this.pressSerial??0)+1;
    const limit=(this.rules?.() ?? currentRules) <= 30 ? captureLimit : intentCaptureLimit;
    const edge={command:{...command,pressId},at,source};
    if (!enqueuePress(this.edges,edge.command,at,limit)) {
      captureReceipt(this,edge,"rejected","queue-full");
      this.rejected={act,reason:"queue-full",at};
      return;
    }
    // An explicit follow-up owns its recorded modifiers. A released tap
    // must not come back after the follow-up as a second, phantom Guard.
    if (this.guardTap && (this.rules?.() ?? currentRules)>=39) this.guardTap=0;
    captureReceipt(this,edge,"captured");
    this.onCapture?.(act);
    // Run after the keyboard/pointer handler has updated held state. Polling
    // gamepads already happens inside sample and must never recurse.
    if (!controls && this.onPress) queueMicrotask(this.onPress);
  }
  noteReservation(command,status,reason) {
    noteLocalReservation(this.captureHistory,command,status,reason);
    this.onTrace?.(this.captureHistory?.find(entry=>entry.pressId===command?.pressId));
  }
  noteTranslation(raw,command) {
    noteLocalTranslation(this.captureHistory,raw,command);
    if(raw?.act!==command?.act)this.onTrace?.(this.captureHistory?.find(entry=>entry.pressId===raw?.pressId));
  }
  observeAuthority(fighter) {
    const rows=fighter?.inputReceipts,log=this.captureHistory;
    if(!rows?.length || !log?.length || rows===this.lastReceiptPage)return;
    this.lastReceiptPage=rows;
    for(const row of rows) {
      if(!["started","rejected","canceled","expired"].includes(row.status) || row.pressId==null)continue;
      const entry=log.find(press=>press.pressId===row.pressId && press.status==="dispatched");
      if(entry && !entry.authority)entry.authority=authoritySnapshot(row);
    }
  }
  // A buffered strike may start many ticks after its button was released.
  strikeCaptureTime(fighter,tick) {
    if(fighter.mode!=="attack" || fighter.actionStart!==tick)return;
    const start=fighter.inputReceipts?.findLast(row=>row.tick===tick &&
      row.status==="started" && row.pressId!=null && row.move===fighter.action);
    if(!start)return;
    return this.captureHistory?.find(entry=>entry.pressId===start.pressId &&
      entry.status==="dispatched" && entry.authority?.tick===tick &&
      entry.authority.status==="started")?.at;
  }
  recentCaptures(fighter) {
    this.observeAuthority(fighter);
    const decisions=new Map((fighter?.inputReceipts??[]).map(receipt=>[receipt.pressId,receipt]));
    return (this.captureHistory??[]).map(entry=>{
      const decision=entry.status==="dispatched"?(entry.authority??decisions.get(entry.pressId)):null;
      if(!decision)return {...entry};
      return {...entry,authority:authoritySnapshot(decision)};
    });
  }
  clear() {
    this.onClear?.();
    this.rejected = null;
    this.lastReceiptPage=null;
    this.guardTap = 0;
    this.clickGuard = false;
    this.guardAfter = 0;
    this.axes = undefined;
    this.moveCapture = this.touchFlick = this.padFlick = null;
    this.resetStick();
    this.openTray(false);
    this.held.clear();
    this.touches.clear();
    discardCaptures(this,"input-reset");
    // Keep physical button history across pauses, focus changes and entrances.
    // A held attack needs a release and a new press.
    const pad=currentPad(),buttons=pad?.buttons??[];
    this.syncPadOwnership(pad);
    this.padButtons = Array.from(buttons, button => (this.rules?.()??currentRules)>=39 ? button?.pressed : button.pressed);
    this.padDeflected=!!(stickAxis(pad?.axes?.[0])||stickAxis(pad?.axes?.[1]));
    if ((this.rules?.()??currentRules)>=39 ? !pad || buttons[5]?.pressed===false : !buttons[5]?.pressed) this.chordHeld = false;
    this.queueMs = null;
    this.lastEdgeAt = null;
    document
      .querySelectorAll(".held")
      .forEach((e) => e.classList.remove("held"));
  }
  // Preview the same direction as a press, without consuming a queued
  // command or counting down a Guard tap.
  get aim() {
    return this.controls(currentPad((this.rules?.()??currentRules)>=39));
  }
  controls(p,observeReleases=true) {
    // The first observation may be a keyboard, touch or aim read between
    // polling callbacks. Adopt a replacement without consuming its next edge.
    if(p===unavailablePad)p=undefined;
    else {
      this.syncPadOwnership(p);
      if(observeReleases)this.observePadReleases(p);
    }
    if(this.touches.size)this.pruneTouches?.();
    const h = this.held,
      t = this.touches.size ? new Set(Array.from(this.touches.values(),touch=>touch.control)) : null;
    const has = (...k) => k.some((v) => h.has(v) || t?.has(v));
    const buttons = p?.buttons ?? [];
    const axis = (n, d) =>
      Math.max(-1, Math.min(1, n + stickAxis(d)));
    return {
      x: axis(
        +has("KeyD", "ArrowRight", "right") - +has("KeyA", "ArrowLeft", "left") + (this.stick?.x ?? 0),
        p?.axes?.[0],
      ),
      z: axis(
        +has("KeyS", "ArrowDown", "down") - +has("KeyW", "ArrowUp", "up") + (this.stick?.z ?? 0),
        p?.axes?.[1],
      ),
      guard: !!this.clickGuard || has("KeyI", "guard") || (!!buttons[5]?.pressed && !(this.chordHeld && samePad(this.padOwner,p))),
      run: !!this.stick?.run || has("ShiftLeft", "ShiftRight", "run") || !!buttons[10]?.pressed,
      act: null,
    };
  }
  // Gamepad objects may be replaced on every browser poll. The selected
  // index and ID, not object identity or another pad's held bits, own edges.
  syncPadOwnership(pad) {
    if(samePad(this.padOwner,pad) || (!this.padOwner && !pad))return;
    const previous=this.padSeen;
    this.padOwner=pad?{index:pad.index,id:pad.id}:null;
    if(pad)this.padSeen=true;
    if(!previous){
      // Preserve the interaction that exposes the first controller, but do
      // not infer a release for buttons absent from that initial snapshot.
      if(pad && (this.rules?.()??currentRules)>=39)this.padButtons=Array.from(pad.buttons??[],button=>typeof button?.pressed==="boolean"?false:undefined);
      return;
    }
    this.padButtons=Array.from(pad?.buttons??[],button=>(this.rules?.()??currentRules)>=39?button?.pressed:button.pressed);
    this.padFlick=null;
    this.padDeflected=!!(stickAxis(pad?.axes?.[0])||stickAxis(pad?.axes?.[1]));
    this.chordHeld=false;
    this.padUsed=null;
    if(this.guardSource==="pad")this.guardTap=0;
  }
  // An observed release rearms only the selected device. While inactive,
  // baseline observed presses too so menu input cannot become combat input.
  // Auxiliary reads never reserve a press or infer a missing button state.
  observePadReleases(pad) {
    if((this.rules?.()??currentRules)<39 || !pad || pad===unavailablePad || !samePad(this.padOwner,pad))return;
    const inactive=this.active && !this.active();
    // A complete neutral observation rearms steering; inactive motion is
    // a baseline, not a queued combat flick. Unknown axes prove neither.
    if(inactive)this.padFlick=null;
    if(padAxesKnown(pad)){
      const deflected=!!(stickAxis(pad.axes[0])||stickAxis(pad.axes[1]));
      if(inactive || !deflected)this.padDeflected=deflected;
    }
    for(let i=0;i<(pad.buttons?.length??0);i++){
      const pressed=pad.buttons[i]?.pressed;
      if(pressed===false || inactive && pressed===true){
        this.padButtons[i]=pressed;
        // A real bumper release ends chord consumption even between polls.
        if(i===5 && !pressed)this.chordHeld=false;
      }
    }
  }
  // Timers can capture a controller edge while the renderer is stalled,
  // without spending a gameplay tick or consuming a queued command.
  pollGamepad(timerOnly=false) {
    const pad = currentPad();
    this.syncPadOwnership(pad);
    const buttons = pad?.buttons ?? [];
    const enabled = !this.active || this.active();
    const modern=(this.rules?.()??currentRules)>=39;
    // A chord can end while the pause menu or a different tab has focus.
    if (modern ? !pad || buttons[5]?.pressed===false : !buttons[5]?.pressed) this.chordHeld = false;
    if (!enabled) {
      // A closed gameplay gate ends keyboard and pointer ownership together.
      // A reopened gate must require a fresh physical contact for modifiers.
      if(modern){
        this.held.clear();
        for(const {element} of this.touches?.values()??[])element.classList.remove("held");
        this.touches?.clear();
      }
      this.moveCapture=this.touchFlick=this.padFlick=null;
      discardCaptures(this,"input-inactive");
      this.guardTap = 0;
      this.clickGuard = false;
      if(modern)this.retireStick?.();
    }
    // A timer poll only needs button edges and unsampled stick motion.
    // Avoid constructing keyboard/touch controls 125 times/s without a pad.
    if(!pad){
      this.padFlick=null;
      this.padDeflected=false;
      this.padButtons.length=0;
      if(timerOnly)return;
    }
    const controls = enabled ? this.controls(pad,false) : {x:0,z:0,guard:false,run:false,act:null};
    // Only arm on a fresh deflection. Repeated polls of a held stick must
    // never synthesize another step after the player returns to neutral.
    const x=stickAxis(pad?.axes?.[0]),z=stickAxis(pad?.axes?.[1]);
    const deflected=!!(x||z);
    if(!modern || !pad || padAxesKnown(pad)){
      if(deflected && !this.padDeflected && enabled && modern){
        this.padFlick=!controls.guard && (controls.x||controls.z)
          ? {x,z,run:controls.run,at:performance.now()} : null;
      }
      this.padDeflected=deflected;
    }
    if (enabled && buttons[5]?.pressed && (modern ? this.padButtons[5]===false : !this.padButtons[5])) this.captureGuard(1,"pad");
    // Observe releases over menus without dispatching or assigning press IDs.
    // An incomplete snapshot is not a release. An unknown button must
    // first be observed idle before its next press can reserve an edge.
    if(!modern)this.padButtons.length = buttons.length;
    for (let i = 0; i < buttons.length; i++) {
      const pressed = modern ? buttons[i]?.pressed : buttons[i].pressed;
      if(modern && typeof pressed!=="boolean")continue;
      const rising = pressed && (modern ? this.padButtons[i]===false : !this.padButtons[i]);
      this.padButtons[i] = pressed;
      if (!enabled || !rising) continue;
      this.padUsed = performance.now();
      if (!padActions[i]) continue;
      const rules=this.rules?.() ?? currentRules;
      const chord=buttons[5]?.pressed && (i===padThrow.button && rules>=padThrow.since ? "throw" : rules>=32 ? padChord[i] : null);
      if (chord) {
        this.chordHeld = true;
        this.guardTap = 0;
        controls.guard = false;
      }
      this.push(chord || padActions[i], this.padUsed, controls);
    }
    return controls;
  }
  rumble(hit) {
    if(!this.padUsed || performance.now()-this.padUsed>6000)return;
    const motor=currentPad()?.vibrationActuator;
    if(!motor?.playEffect)return;
    const pulse=impactPulse(hit);
    if(!pulse)return;
    try {
      motor.playEffect("dual-rumble",pulse.parameters)?.catch?.(()=>{});
    } catch { /* Some pads expose an actuator without dual rumble. */ }
  }
  sample(fighter,rules=currentRules) {
    const controls = this.pollGamepad();
    this.axes = controls;
    if (this.guardTap > 0) {
      // Earlier strikes keep their modifiers without spending a later Guard tap.
      const first = this.edges[0];
      if (rules < 39 || !first || first.command.pressId > this.guardAfter) {
        this.guardTap--;
        this.guardSampled=true;
        controls.guard = true;
      }
    }
    const edge = rules>=21 ? this.edges.shift() : readPress(this.edges, fighter, controls,(entry,reason)=>captureReceipt(this,entry,"canceled",reason));
    this.markStickSampled?.();
    if(this.moveCapture||this.touchFlick||this.padFlick)this.takeMovement(controls,edge,rules,performance.now());
    if (!edge) return controls;
    // Only browser queue time is observable. Do not transmit it to the Worker.
    this.lastEdgeAt=edge.at;
    this.queueMs = Math.max(0, Math.round(performance.now() - edge.at));
    captureReceipt(this,edge,"dispatched",null,this.queueMs);
    if(rules<39) {
      const {pressId,...legacy}=edge.command;
      return legacy;
    }
    return edge.command;
  }
}

// Local input only. Preserve a rapid second tap through the first four
// startup ticks. Allow one more intentional press behind a confirmed link.
// Never manufacture a command while a button is held. Record the resulting
// command on the tick it enters the simulation so saved bouts stay exact.
export function readPress(edges, fighter, controls, discard=()=>{}) {
  const first = edges[0];
  if (!fighter || !first) return edges.shift();
  const tap = e => ["punch", "kick", "grapple"].includes(e.command.act);
  if (first.waiting && (fighter.mode !== "attack" || controls.guard)) {
    discard(edges.shift(),"legacy-interruption");
    return edges.shift();
  }
  if (fighter.mode !== "attack" || !fighter.strikeKey || !tap(first) ||
      controls.guard || first.command.guard) return edges.shift();
  if (fighter.age < 3 || fighter.buffer?.link === fighter.action) {
    first.waiting = (first.waiting ?? 0) + 1;
    // One spare tap maximum. Keep defensive and contextual inputs immediate.
    const interrupt = edges.findIndex(e => !tap(e) || e.command.guard);
    if (interrupt > 0) {
      const cut=edges.splice(0,interrupt+1);
      const accepted=cut.pop();
      for(const entry of cut)discard(entry,"legacy-interruption");
      return accepted;
    }
    if (fighter.buffer && edges.length > 1)
      for(const entry of edges.splice(1))discard(entry,"legacy-buffer-full");
    if (first.waiting > 32 || (fighter.hit && !fighter.confirmed && fighter.buffer))
      discard(edges.shift(),first.waiting>32?"legacy-expired":"legacy-unconfirmed");
    return;
  }
  return edges.shift();
}
