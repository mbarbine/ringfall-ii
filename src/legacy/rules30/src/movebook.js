import { throws } from "./spotbook.js";
import { inStride } from "./running.js";
import { fighters } from "./league.js";

export const directions = ["Neutral", "Up", "Right", "Down", "Left"];
function stickDirection(input) {
  if (Math.max(Math.abs(input.x), Math.abs(input.z)) < 0.48) return 0;
  return Math.abs(input.x) > Math.abs(input.z)
    ? input.x > 0
      ? 2
      : 4
    : input.z > 0
      ? 3
      : 1;
}
export function standingStrike(id, input, index = 0) {
  const f = fighters[id],
    slot = stickDirection(input);
  if (input.act === "punch") {
    if (input.guard)
      return ["jab", "high_punch", "chop", "low_punch", "slap"][slot];
    return [
      f.style.chain[index % f.style.chain.length],
      "uppercut",
      "right_hook",
      "head_bop",
      "left_hook",
    ][slot];
  }
  if (input.guard)
    return [
      "front_kick",
      "crescent_axe_kick",
      "spinning_back_kick",
      "low_shin_kick",
      "jumping_knee",
    ][slot];
  return [
    f.kicks[index % f.kicks.length],
    "high_kick",
    "side_kick",
    "calf_kick",
    f.kicks[f.kicks.length - 1],
  ][slot];
}
export function throwChoice(id, input, key = input.act) {
  const bank = fighters[id].style.powerMoves;
  const direction = stickDirection(input);
  const button = key === "punch" ? 0 : key === "kick" ? 1 : 2;
  return bank[(direction * 3 + button + (input.guard ? 15 : 0)) % bank.length];
}
export function choreography(id = "") {
  if (id?.startsWith("signature_"))
    id = fighters[id.slice(10)]?.style.signatureBase ?? id;
  if (/destroyer|steenalizer/.test(id)) return "somersault";
  if (/whirl|storm_breaker|side_toss|olympic/.test(id)) return "helicopter";
  if (/press|skyhook/.test(id)) return "press";
  if (/jackhammer|brainbuster|falcon/.test(id)) return "stall";
  if (/burning_hammer|death_valley|muscle_buster|michi_driver/.test(id))
    return "rack";
  if (/tombstone|piledriver|tiger_driver|flowsion/.test(id)) return "inverted";
  if (/suplex|gutwrench/.test(id)) return "bridge";
  if (/cutter|ddt|stko/.test(id)) return "cutter";
  if (/choke|spinebuster|powerslam|mountain_drop/.test(id)) return "drive";
  if (/knee|lariat/.test(id)) return "lariat";
  return "bomb";
}
const timings = {
  somersault: 55,
  helicopter: 65,
  press: 66,
  stall: 75,
  rack: 60,
  inverted: 59,
  bridge: 53,
  cutter: 38,
  drive: 45,
  lariat: 34,
  bomb: 49,
};
export const throwTicks = (id) => throws[id]?.ticks??timings[choreography(id)];
const smooth = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
const turn = Math.PI * 2;
export function applyThrowAccent(pivot, id, u, receiver) {
  const kind = choreography(id),
    wind = Math.sin(Math.PI * smooth(u / 0.35));
  const up = smooth((u - 0.15) / 0.35) * (1 - smooth((u - 0.63) / 0.37));
  const release = Math.sin(Math.PI * smooth((u - 0.48) / 0.52));
  const spin = smooth((u - 0.13) / 0.8);
  if (receiver) {
    switch (kind) {
      case "somersault":
        pivot.rotation.x -= turn * spin;
        pivot.position.y += 0.36 * release;
        break;
      case "helicopter":
        pivot.rotation.y += turn * spin;
        pivot.rotation.z += 1.13 * up;
        break;
      case "press":
        pivot.rotation.z += 1.36 * up;
        pivot.position.y += 0.25 * up;
        break;
      case "stall":
        pivot.rotation.x -= 2.65 * up;
        pivot.rotation.z -= 0.19 * release;
        break;
      case "inverted":
        pivot.rotation.x -= 2.93 * up;
        break;
      case "rack":
        pivot.rotation.z -= 1.46 * up;
        pivot.rotation.y += 1.34 * release;
        break;
      case "bridge":
        pivot.rotation.x -= 0.42 * up;
        break;
      case "cutter":
        pivot.rotation.z += 0.69 * release;
        pivot.rotation.y += 0.85 * up;
        break;
      case "lariat":
        pivot.rotation.z -= 0.84 * release;
        break;
      case "drive":
        pivot.rotation.x -= 0.19 * up;
        pivot.rotation.z += 0.31 * up;
        break;
    }
  } else {
    const rotation =
      kind === "helicopter"
        ? turn * spin
        : kind === "rack"
          ? 1.2 * up
          : kind === "somersault"
            ? -0.88 * release
            : 0;
    pivot.rotation.y += rotation;
    pivot.rotation.x +=
      kind === "bridge"
        ? -0.59 * up
        : kind === "cutter"
          ? 0.68 * release
          : kind === "drive"
            ? 0.48 * release
            : 0.18 * wind;
    pivot.position.y -= (kind === "inverted" ? 0.36 : 0.15) * release;
  }
}
export function strikeShape(id, seconds, move) {
  const length =
    move.anticipationDuration + move.activeDuration + move.recoveryDuration;
  const u = Math.max(0, Math.min(1, seconds / length)),
    p = Math.sin(Math.PI * u),
    snap = p * p;
  const spin = /spin|roundhouse|tornado|dragon|hook_kick|whirl|capoeira/.test(
    id,
  );
  const high = /high|axe|crescent|crane|scorpion/.test(id),
    low = /low|shin_|calf|sweep/.test(id);
  const leap = /jump|flying|overhead|dropkick|bicycle|shining/.test(id);
  const hook = /left_hook|right_hook|chop|slap/.test(id),
    upper = /uppercut|high_punch/.test(id);
  const lowShot = id === "low_punch",
    chop = id === "chop",
    headbutt = /headbutt|head_bop/.test(id),
    knee = /knee|wizard/.test(id);
  const contact = move.anticipationDuration / length,
    beat = Math.max(0, 1 - Math.abs(u - contact - 0.05) / 0.31);
  const side = id === "left_hook" ? -1 : 1;
  return {
    backTurn: id === "spinning_back_kick",
    turn: /^(roundhouse|roundhouse_high|hook_kick|jumping_roundhouse)$/.test(id)
      ? -.62 * smooth(u/contact)*(1-smooth((u-contact-.08)/.48))
      : id === "spinning_back_kick"
      ? Math.PI * (smooth(u / contact) + smooth((u - contact - 0.09) / (0.91 - contact)))
      : spin ? turn * smooth(u) : hook ? -side * 0.72 * snap : 0,
    pitch: id==="head_bop" ? .055*beat : headbutt
      ? 0.65 * beat
      : lowShot
        ? 0.48 * beat
        : low
          ? 0.24 * p
          : leap
            ? -0.26 * p
            : 0,
    lift: leap ? 0.42 * p : lowShot ? -0.22 * beat : low ? -0.1 * p : 0,
    handX:
      id === "rebound"
        ? 1.72 * beat
        : hook
          ? 0.88 * Math.sin(Math.PI * u * 2)
          : 0,
    handY: chop
      ? 0.98 * p - 1.56 * beat
      : upper
        ? 1.15 * beat
        : lowShot
          ? -0.66 * beat
          : 0,
    handZ:
      id === "rebound"
        ? -0.8 * beat
        : headbutt
          ? -0.96 * beat
          : upper
            ? -0.28 * p
            : 0,
    kneeFold: knee ? 1.85 * beat : 0,
    kneeX: (spin ? 0.9 : high ? 0.42 : 0) * p,
    kneeY: high ? 0.72 * snap : low ? -0.47 * snap : 0,
  };
}

// Explicit directions override automatic string finishers. Use the same
// normalized axes for a digital pad, a physical stick and a touch thumb.
export function calledStrike(f, input, rules=10) {
  const {act,x,z,guard} = input;
  if (Math.max(Math.abs(x),Math.abs(z)) < .48) return;
  if (rules>=11 && act==="kick" && guard && Math.min(Math.abs(z),Math.abs(x))>=.48) {
    if (z<0) return x<0 ? "wheel_kick" : "heel_drop_kick";
    return x<0 ? "inside_reap_kick" : "inside_shin_kick";
  }
  if (guard) return standingStrike(f.id,input,act==="kick" ? f.kicks : f.chain);
  if (act==="punch") {
    if (z<=-.48 && Math.abs(z)>=Math.abs(x)*.8) return "uppercut";
    if (inStride(f)) return "rebound";
    if (z>=.48 && Math.abs(x)>=.48) return x<0 ? "shovel_hook" : "heavy";
  } else if (Math.abs(z)>=.48 && Math.abs(x)>=.48) {
    if (z<0) return x<0 ? "crescent_kick" : "axe_kick";
    return x<0 ? "sweep_kick" : "low_shin_kick";
  }
  return standingStrike(f.id,input,act==="kick" ? f.kicks : f.chain);
}
