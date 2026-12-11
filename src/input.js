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
export class Input {
  constructor(active) {
    this.held = new Set();
    this.edges = [];
    this.padButtons = [];
    this.active = active;
    this.touches = new Map();
    window.addEventListener("keydown", (e) => {
      if (!active() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        keys[e.code] ||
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
      if (!e.repeat && keys[e.code]) this.push(keys[e.code]);
      this.held.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.held.delete(e.code));
    window.addEventListener("blur", () => this.clear());
    for (const el of document.querySelectorAll("[data-control]")) {
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        const k = el.dataset.control;
        this.touches.set(e.pointerId, k);
        if (Object.values(keys).includes(k)) this.push(k);
        el.classList.add("held");
      });
      const release = (e) => {
        this.touches.delete(e.pointerId);
        el.classList.remove("held");
      };
      el.addEventListener("lostpointercapture", release);
      el.addEventListener("pointercancel", release);
    }
  }
  push(act) {
    if (this.edges.length < 3) this.edges.push(act);
  }
  clear() {
    this.held.clear();
    this.touches.clear();
    this.edges = [];
    this.padButtons = [];
    document
      .querySelectorAll(".held")
      .forEach((e) => e.classList.remove("held"));
  }
  sample() {
    const h = this.held,
      t = new Set(this.touches.values());
    const has = (...k) => k.some((v) => h.has(v) || t.has(v));
    const p = Array.from(navigator.getGamepads?.() ?? []).find(Boolean),
      buttons = p?.buttons ?? [];
    const map = {
      0: "punch",
      1: "kick",
      2: "grapple",
      3: "action",
      4: "dodge",
      6: "corner",
      7: "jump",
      8: "taunt",
      11: "prop",
    };
    buttons.forEach((b, i) => {
      if (b.pressed && !this.padButtons[i] && map[i]) this.push(map[i]);
      this.padButtons[i] = b.pressed;
    });
    const axis = (n, d) =>
      Math.max(-1, Math.min(1, n + (Math.abs(d ?? 0) > 0.18 ? d : 0)));
    return {
      x: axis(
        +has("KeyD", "ArrowRight", "right") - +has("KeyA", "ArrowLeft", "left"),
        p?.axes[0],
      ),
      z: axis(
        +has("KeyS", "ArrowDown", "down") - +has("KeyW", "ArrowUp", "up"),
        p?.axes[1],
      ),
      guard: has("KeyI", "guard") || !!buttons[5]?.pressed,
      run: has("ShiftLeft", "ShiftRight", "run") || !!buttons[10]?.pressed,
      act: this.edges.shift() ?? null,
    };
  }
}
