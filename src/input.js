// All devices produce the same per-tick command. Held buttons cannot repeat edge actions.
const keys = {
  KeyJ: "punch",
  KeyK: "kick",
  KeyL: "grapple",
  KeyE: "action",
  KeyQ: "dodge",
  Space: "jump",
  KeyT: "taunt",
  KeyR: "corner",
  KeyF: "prop",
};
const currentPad = () => Array.from(navigator.getGamepads?.() ?? []).find(Boolean);
const padActions = {
  0: "punch", 1: "kick", 2: "grapple", 3: "action", 4: "dodge",
  6: "corner", 7: "jump", 8: "taunt", 11: "prop",
};
export class Input {
  constructor(active) {
    this.keys={...keys};
    this.held = new Set();
    this.edges = [];
    this.padButtons = [];
    this.queueMs = null;
    this.active = active;
    this.touches = new Map();
    window.addEventListener("keydown", (e) => {
      if (!active() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        this.keys[e.code] ||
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
      if(!e.repeat&&this.keys[e.code])this.push(this.keys[e.code], e.timeStamp);
      this.held.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.held.delete(e.code));
    window.addEventListener("blur", () => this.clear());
    for (const el of document.querySelectorAll("[data-control]")) {
      el.addEventListener("pointerdown", (e) => {
        if (!active()) return;
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        const k = el.dataset.control;
        this.touches.set(e.pointerId, k);
        if (Object.values(keys).includes(k)) this.push(k, e.timeStamp);
        el.classList.add("held");
      });
      const release = (e) => {
        this.touches.delete(e.pointerId);
        el.classList.remove("held");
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
    if(saved && Object.keys(saved).length===defaults.length && Object.keys(saved).every(allowed) && defaults.every(k=>Object.values(saved).includes(k)))this.keys=saved;
    const names={grapple:"Grab",action:"Action",dodge:"Dodge",corner:"Corner",prop:"Gear",punch:"Punch",kick:"Kick",jump:"Jump",taunt:"Taunt"};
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
  // Preserve modifiers at press time, even if keyup precedes the next frame.
  push(act, at, controls = this.controls(currentPad())) {
    if (this.edges.length < 3) this.edges.push({ command: { ...controls, act }, at });
  }
  clear() {
    this.held.clear();
    this.touches.clear();
    this.edges = [];
    this.padButtons = [];
    this.queueMs = null;
    document
      .querySelectorAll(".held")
      .forEach((e) => e.classList.remove("held"));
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
        +has("KeyD", "ArrowRight", "right") - +has("KeyA", "ArrowLeft", "left"),
        p?.axes?.[0],
      ),
      z: axis(
        +has("KeyS", "ArrowDown", "down") - +has("KeyW", "ArrowUp", "up"),
        p?.axes?.[1],
      ),
      guard: has("KeyI", "guard") || !!buttons[5]?.pressed,
      run: has("ShiftLeft", "ShiftRight", "run") || !!buttons[10]?.pressed,
      act: null,
    };
  }
  sample() {
    const pad = currentPad();
    const controls = this.controls(pad);
    const buttons = pad?.buttons ?? [];
    if (!pad) this.padButtons.length = 0;
    buttons.forEach((button, i) => {
      if (button.pressed && !this.padButtons[i] && padActions[i])
        this.push(padActions[i], performance.now(), controls);
      this.padButtons[i] = button.pressed;
    });
    const edge = this.edges.shift();
    if (!edge) return controls;
    // Only browser queue time is observable. Do not transmit it to the Worker.
    this.queueMs = Math.max(0, Math.round(performance.now() - edge.at));
    return edge.command;
  }
}
