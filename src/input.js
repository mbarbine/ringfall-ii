import { bindStick } from "./thumbstick.js";
import { captureLimit, enqueuePress } from "./command-queue.js";
import { currentRules } from "./simulation.js";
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
};
// Preserve existing custom bindings. Direct moves are fallbacks on unbound keys.
export const extraKeys={KeyV:"kung",KeyB:"smack",KeyN:"slam",KeyM:"drag",KeyU:"fly"};
const padChord={12:"kung",14:"smack",13:"slam",15:"drag"};
const currentPad = () => Array.from(navigator.getGamepads?.() ?? []).find(Boolean);
const padActions = {
  0: "punch", 1: "kick", 2: "grapple", 3: "action", 4: "dodge",
  6: "corner", 7: "jump", 8: "taunt", 9: "fly", 11: "prop", 12: "headbutt",
  14: "call1", 13: "call2", 15: "call3",
};
export class Input {
  constructor(active, onPress, onAim) {
    this.onPress = onPress;
    this.keys={...keys};
    this.held = new Set();
    this.edges = [];
    this.padButtons = [];
    this.queueMs = null;
    this.lastEdgeAt = null;
    this.active = active;
    const {stick,reset} = bindStick(document.getElementById("stick"),active,onAim);
    this.stick = stick;
    this.resetStick = reset;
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
    window.addEventListener("keydown", (e) => {
      if (!active() || e.ctrlKey || e.metaKey || e.altKey) return;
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
      // A quick brake can begin and end between two rendered frames.
      if (!e.repeat && e.code === "KeyI") {
        this.guardTap = Math.max(this.guardTap || 0, 1);
        if(this.onPress)queueMicrotask(this.onPress);
      }
      if(!e.repeat&&this.keys[e.code])this.push(this.keys[e.code], e.timeStamp);
      else if(!e.repeat && extraKeys[e.code])this.push(extraKeys[e.code],e.timeStamp);
      else if(!e.repeat && /^Digit[1-4]$/.test(e.code))this.push("call"+e.code.at(-1),e.timeStamp);
      this.held.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.held.delete(e.code));
    window.addEventListener("blur", () => this.clear());
    for (const el of document.querySelectorAll("[data-control]")) {
      el.addEventListener("pointerdown", (e) => {
        if (!active()) return;
        e.preventDefault();
        // Capture can fail if the pointer ended while WebGL was drawing.
        // The press still belongs to the fighter.
        try { el.setPointerCapture(e.pointerId); } catch {}
        const k = el.dataset.command || el.dataset.control;
        this.touches.set(e.pointerId, k);
        // Retain a short tap until the next simulation samples, even on a
        // frame that stalls while uploading a texture. Slides keep the chord.
        this.guardTap = k==="guard" ? 10 : 0;
        if(k==="guard" && this.onPress)queueMicrotask(this.onPress);
        if (Object.values(keys).includes(k) || Object.values(extraKeys).includes(k) || k.startsWith("call")) this.push(k, e.timeStamp);
        el.classList.add("held");
      });
      // Assistive technology and keyboard activation can send a click
      // with no preceding pointerdown. A mouse click has already fired.
      el.addEventListener("click",e=>{
        if(!active() || e.detail!==0 || e.pointerType)return;
        const k=el.dataset.command || el.dataset.control;
        if(Object.values(keys).includes(k) || Object.values(extraKeys).includes(k) || k.startsWith("call"))
          this.push(k,e.timeStamp);
      });
      const release = (e) => {
        const k = this.touches.get(e.pointerId);
        if (!k) return;
        if(k==="guard" && e.type!=="pointerup")this.guardTap=0;
        if (e.type==="pointerup" && k==="guard" && active()) {
          // One thumb can hold a modifier, slide to a move, then release.
          const target=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-control]");
          const act=target?.dataset.command || target?.dataset.control;
          if (target && !target.classList.contains("held") && (Object.values(keys).includes(act) || Object.values(extraKeys).includes(act)))
            this.push(act,e.timeStamp);
        }
        this.touches.delete(e.pointerId);
        if (![...this.touches.values()].includes(k)) el.classList.remove("held");
        if (!tray.hidden && k!=="run" && !k.startsWith("call")) this.openTray(false);
      };
      el.addEventListener("pointerup", release);
      el.addEventListener("lostpointercapture", release);
      el.addEventListener("pointercancel", release);
    }
  }
  bind(panel,reset,storage){
    const defaults=Object.values(keys);
    const allowed=code=>/^(Key[BCE-HJ-RT-VX-Z]|Digit[0-9]|Space)$/.test(code);
    const saved=storage.get("bindings",null);
    // Upgrade an existing layout without displacing a custom H binding.
    if(saved && typeof saved==="object" && Object.keys(saved).length===defaults.length-1 &&
       defaults.every(k=>k==="headbutt" || Object.values(saved).includes(k))) {
      const free=["KeyH","KeyB","KeyV","KeyN","KeyM","KeyY","KeyG","KeyU","KeyX","KeyZ"].find(k=>!(k in saved));
      saved[free]="headbutt";
    }
    if(saved && Object.keys(saved).length===defaults.length && Object.keys(saved).every(allowed) && defaults.every(k=>Object.values(saved).includes(k)))this.keys=saved;
    const names={headbutt:"Headbutt",grapple:"Grab",action:"Action",dodge:"Dodge",corner:"Corner",prop:"Gear",punch:"Punch",kick:"Kick",jump:"Jump",taunt:"Taunt"};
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
      if(!allowed(e.code)){pending.button.textContent="Use a free letter, number or Space";return;}
      const old=pending.code,swap=this.keys[e.code],current=this.keys[old];
      delete this.keys[old];
      if(swap)this.keys[old]=swap;
      this.keys[e.code]=current;save();
    },true);
    draw();
  }
  get pendingAction() {
    return this.edges.length > 0 || this.guardTap>0;
  }
  // Preserve modifiers at press time, even if keyup precedes the next frame.
  push(act, at, controls) {
    const command=act.startsWith("call")?this.resolveCall?.(act):{...(controls ?? this.controls(currentPad())),act};
    if(!command)return;
    if (!enqueuePress(this.edges,command,at,captureLimit)) {
      this.rejected={act,reason:"queue-full",at};
      return;
    }
    this.onCapture?.(act);
    // Run after the keyboard/pointer handler has updated held state. Polling
    // gamepads already happens inside sample and must never recurse.
    if (!controls && this.onPress) queueMicrotask(this.onPress);
  }
  clear() {
    this.rejected = null;
    this.guardTap = 0;
    this.axes = undefined;
    this.resetStick();
    this.openTray(false);
    this.held.clear();
    this.touches.clear();
    this.edges = [];
    const buttons=currentPad()?.buttons??[];
    this.padButtons = Array.from(buttons, b=>b.pressed);
    if(!buttons[5]?.pressed)this.chordHeld=false;
    this.queueMs = null;
    this.lastEdgeAt = null;
    document
      .querySelectorAll(".held")
      .forEach((e) => e.classList.remove("held"));
  }
  // Preview the same direction as a press, without consuming a queued
  // command or counting down a Guard tap.
  get aim() {
    return this.controls(currentPad());
  }
  controls(p) {
    const h = this.held,
      t = new Set(this.touches.values());
    const has = (...k) => k.some((v) => h.has(v) || t.has(v));
    const buttons = p?.buttons ?? [];
    const axis = (n, d) =>
      Math.max(-1, Math.min(1, n + (Math.abs(d ?? 0) > 0.18 ? d : 0)));
    return {
      x: axis(
        +has("KeyD", "ArrowRight", "right") - +has("KeyA", "ArrowLeft", "left") + (this.stick?.x ?? 0),
        p?.axes?.[0],
      ),
      z: axis(
        +has("KeyS", "ArrowDown", "down") - +has("KeyW", "ArrowUp", "up") + (this.stick?.z ?? 0),
        p?.axes?.[1],
      ),
      guard: has("KeyI", "guard") || (!!buttons[5]?.pressed && !this.chordHeld),
      run: !!this.stick?.run || has("ShiftLeft", "ShiftRight", "run") || !!buttons[10]?.pressed,
      act: null,
    };
  }
  // Timers can capture a controller edge while the renderer is stalled,
  // without spending a gameplay tick or consuming a queued command.
  pollGamepad() {
    const pad = currentPad();
    const buttons = pad?.buttons ?? [];
    // A chord can end while the pause menu or a different tab has focus.
    if(!buttons[5]?.pressed)this.chordHeld=false;
    if (this.active && !this.active()) {
      // Observe the buttons over menus, but require a new edge on return.
      this.padButtons = Array.from(buttons, b=>b.pressed);
      this.edges.length=0;
      this.guardTap=0;
      return {x:0,z:0,guard:false,run:false,act:null};
    }
    if (!pad) this.padButtons.length = 0;
    const controls = this.controls(pad);
    if(buttons[5]?.pressed && !this.padButtons[5])
      this.guardTap=Math.max(this.guardTap||0,1);
    buttons.forEach((button, i) => {
      if(button.pressed && !this.padButtons[i])this.padUsed=performance.now();
      if (button.pressed && !this.padButtons[i] && padActions[i]) {
        const chord=buttons[5]?.pressed && padChord[i];
        if(chord) {
          this.chordHeld=true;
          this.guardTap=0;
          controls.guard=false;
        }
        this.push(chord || padActions[i], performance.now(), controls);
      }
      this.padButtons[i] = button.pressed;
    });
    return controls;
  }
  rumble(hit) {
    if(!this.padUsed || performance.now()-this.padUsed>6000)return;
    const motor=currentPad()?.vibrationActuator;
    if(!motor?.playEffect)return;
    const block=hit.outcome==="block", slam=hit.slamPower>0 || hit.type==="throw" ||
      hit.type==="signature" || hit.type==="dive-hit" || hit.mountFinish;
    const load=Math.min(1,Math.max(.35,(hit.slamPower??hit.deck?.[2]??1.3)/1.6));
    const weight=Math.min(1,hit.impulse??.78);
    try {
      motor.playEffect("dual-rumble",{
        startDelay:0,duration:block?31:slam?Math.round(85+94*load):hit.zone==="body"?88:61,
        strongMagnitude:block?.06:slam?.51+.48*load:(hit.zone==="head"?.28:.66)*weight,
        weakMagnitude:block?.28:slam?.49+.38*load:hit.zone==="head"?.86:.38
      })?.catch?.(()=>{});
    } catch { /* Some pads expose an actuator without dual rumble. */ }
  }
  sample(fighter,rules=currentRules) {
    const controls = this.pollGamepad();
    this.axes = controls;
    if (this.guardTap>0) {
      this.guardTap--;
      controls.guard=true;
    }
    const edge = rules>=21 ? this.edges.shift() : readPress(this.edges, fighter, controls);
    if (!edge) return controls;
    // Only browser queue time is observable. Do not transmit it to the Worker.
    this.lastEdgeAt=edge.at;
    this.queueMs = Math.max(0, Math.round(performance.now() - edge.at));
    return edge.command;
  }
}

// Local input only. Preserve a rapid second tap through the first four
// startup ticks. Allow one more intentional press behind a confirmed link.
// Never manufacture a command while a button is held. Record the resulting
// command on the tick it enters the simulation so saved bouts stay exact.
export function readPress(edges, fighter, controls) {
  const first = edges[0];
  if (!fighter || !first) return edges.shift();
  const tap = e => ["punch", "kick", "grapple"].includes(e.command.act);
  if (first.waiting && (fighter.mode !== "attack" || controls.guard)) {
    edges.shift();
    return edges.shift();
  }
  if (fighter.mode !== "attack" || !fighter.strikeKey || !tap(first) ||
      controls.guard || first.command.guard) return edges.shift();
  if (fighter.age < 3 || fighter.buffer?.link === fighter.action) {
    first.waiting = (first.waiting ?? 0) + 1;
    // One spare tap maximum. Keep defensive and contextual inputs immediate.
    const interrupt = edges.findIndex(e => !tap(e) || e.command.guard);
    if (interrupt > 0) return edges.splice(0,interrupt+1).at(-1);
    if (fighter.buffer && edges.length > 1) edges.splice(1);
    if (first.waiting > 32 || (fighter.hit && !fighter.confirmed && fighter.buffer))
      edges.shift();
    return;
  }
  return edges.shift();
}
