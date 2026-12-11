// A single fixed-step rules engine runs local bouts, replays and authoritative rooms.
import { design, attributes } from "./creations.js";
import { comboPrefix, recipes, hitBalance, recoverBalance } from "./impact.js";
import { throwChoice, throwTicks, standingStrike } from "./movebook.js";
import { fighters, moves, balance, venues, drills } from "./league.js";
export const HZ = 60;
export const DT = 1 / HZ;
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ticks = (sec) => Math.max(1, Math.round(sec * HZ));
export const ACTIONS = [
  "punch",
  "kick",
  "grapple",
  "action",
  "dodge",
  "jump",
  "taunt",
];
export function cleanInput(raw = {}) {
  const axis = (v) =>
    Number.isFinite(v) ? Math.round(clamp(v, -1, 1) * 127) / 127 : 0;
  return {
    x: axis(raw.x),
    z: axis(raw.z),
    guard: raw.guard === true,
    run: raw.run === true,
    act: ACTIONS.includes(raw.act) ? raw.act : null,
  };
}
function makeFighter(id, slot, total, creation = null) {
  const stats = attributes(id, creation),
    angle = (slot * 2 * Math.PI) / total;
  const x = total === 2 ? (slot === 0 ? -1.65 : 1.65) : Math.cos(angle) * 2.4;
  const z = total === 2 ? 0 : Math.sin(angle) * 2.4;
  return {
    id,
    design: creation,
    stats,
    scout: { strike: 0, grip: 0, guard: 0, seen: 0 },
    slot,
    x,
    z,
    angle: Math.atan2(-x, -z),
    hp: 100,
    poise: 100,
    reaction: null,
    combo: null,
    strikeKey: null,
    stamina:
      balance.stamina.baseCap + stats.stamina * balance.stamina.statScale,
    hype: 0,
    mode: "ready",
    age: 0,
    duration: 0,
    action: null,
    hit: false,
    target: null,
    guard: false,
    chain: 0,
    kicks: 0,
    throws: 0,
    outside: false,
    landed: false,
    airFrom: null,
    lastAttacks: [],
    distance: 0,
    speed: 0,
    vx: 0,
    vz: 0,
    runTicks: 0,
    rebound: 0,
    eliminated: false,
    buffer: null,
    aiUntil: 0,
    aiIntent: {},
    hits: 0,
    blocks: 0,
    falls: 0,
  };
}
export function createMatch(options = {}) {
  const mode = ["singles", "royale", "training", "online"].includes(
    options.mode,
  )
    ? options.mode
    : "singles";
  const ids = (options.ids ?? ["chad", "dale", "mondo", "sonny"]).slice(
    0,
    mode === "royale" ? 4 : 2,
  );
  if (ids.length < 2 || ids.some((id) => !Object.hasOwn(fighters, id)))
    throw Error("Invalid match card");
  const selectedVenue = Object.hasOwn(venues, options.venue)
    ? options.venue
    : "dome";
  const venue =
    mode === "training" &&
    options.drill === "whip" &&
    !venues[selectedVenue].ring
      ? "dome"
      : selectedVenue;
  const seed = (options.seed ?? 17) >>> 0;
  const format =
    ["online", "singles"].includes(mode) &&
    ["best-of-three", "sprint", "brawl"].includes(options.format)
      ? options.format
      : "standard";
  const designs = ids.map((id, i) => {
    const d = design(options.designs?.[i]);
    return d?.base === id ? d : null;
  });
  const match = {
    version: options.rules === 1 ? 1 : 2,
    options: {
      rules: options.rules === 1 ? 1 : 2,
      mode,
      venue,
      ids: [...ids],
      designs,
      format,
      seed,
      drill: Object.hasOwn(drills, options.drill) ? options.drill : "timing",
      difficulty: ["rookie", "normal", "hard"].includes(options.difficulty)
        ? options.difficulty
        : "normal",
    },
    tick: 0,
    rng: seed,
    phase: "live",
    players: ids.map((id, i) => makeFighter(id, i, ids.length, designs[i])),
    score: ids.map(() => 0),
    events: [],
    serial: 0,
    pin: null,
    standCount: null,
    progress: 0,
    result: null,
    table: {
      broken: false,
      x: venues[venue].ring ? venues[venue].x + 1.4 : 0,
      z: venues[venue].ring ? 0 : -3.6,
    },
    limit:
      HZ * (format === "sprint" ? 60 : format === "best-of-three" ? 360 : 180),
  };
  if (mode === "training" && match.options.drill === "rise") {
    const p = match.players[0];
    p.hp = 0;
    p.landed = true;
    state(p, "down", 720);
    match.standCount = {
      attacker: 1,
      defender: 0,
      age: 0,
      beats: 0,
      lastBeat: -1,
    };
  }
  return match;
}
function random(m) {
  m.rng = (Math.imul(1664525, m.rng) + 1013904223) >>> 0;
  return m.rng / 4294967296;
}
export function nearest(m, f) {
  let best = null,
    range = Infinity;
  for (const p of m.players)
    if (p !== f && !p.eliminated && dist(f, p) < range) {
      best = p;
      range = dist(f, p);
    }
  return best;
}
function emit(m, type, f, target, label) {
  m.events.push({
    n: ++m.serial,
    t: m.tick,
    type,
    slot: f.slot,
    target: target?.slot ?? null,
    label,
  });
  if (m.events.length > 24) m.events.shift();
}
function state(f, mode, duration = 0, action = null, target = null) {
  Object.assign(f, {
    mode,
    strikeKey: null,
    confirmed: false,
    whip: null,
    vx: 0,
    vz: 0,
    duration,
    age: 0,
    action,
    target,
    hit: false,
    guard: false,
    speed: 0,
  });
}
function ready(f) {
  state(f, "ready");
}
function end(m, winner, method) {
  m.phase = "result";
  m.result = { winner: winner?.slot ?? null, method, tick: m.tick };
  m.pin = null;
}
function awardFall(m, winner, method) {
  if (m.options.format !== "best-of-three") {
    end(m, winner, method);
    return;
  }
  m.score[winner.slot]++;
  if (m.score[winner.slot] >= 2) {
    end(m, winner, method);
    return;
  }
  emit(
    m,
    "round",
    winner,
    null,
    "Fall " + m.score.join("–") + " · back to center",
  );
  for (const p of m.players) {
    const next = makeFighter(p.id, p.slot, 2, p.design);
    Object.assign(p, next, {
      scout: p.scout,
      hits: p.hits,
      blocks: p.blocks,
      falls: p.falls,
    });
  }
  m.pin = null;
}
function qualify(m, f, type) {
  if (m.options.mode !== "training" || f.slot !== 0) return;
  const event = {
    timing: "punch",
    guard: "block",
    throw: "cover",
    combo: "one-two",
    whip: "rope",
    rise: "stand",
  }[m.options.drill];
  if (type === event && ++m.progress >= drills[m.options.drill].goal)
    end(m, f, "Drill complete");
}
function knockdown(m, p, duration = 1.65, landed = false) {
  state(p, "down", ticks(duration));
  p.landed = landed;
  p.falls++;
}
export function throwFamily(id = "") {
  if (/suplex|german|exploder|gutwrench/.test(id)) return "arch";
  if (/cutter|ddt|stko|neckbreaker/.test(id)) return "drop";
  if (/side|whirl|spin|toss|olympic/.test(id)) return "turn";
  return "lift";
}
function terminal(m, f, p) {
  if (p.hp > 0) return;
  if (m.options.mode === "training") {
    p.hp = 60;
    return;
  }
  if (m.options.format === "brawl") {
    state(f, "ready");
    state(p, "down", 720);
    p.landed = true;
    m.standCount = {
      attacker: f.slot,
      defender: p.slot,
      age: 0,
      beats: 0,
      lastBeat: -1,
    };
    emit(m, "standing-count", f, p, "Standing ten-count");
    return;
  }
  if (m.options.mode === "royale") {
    p.eliminated = true;
    state(p, "out");
    emit(m, "elimination", f, p, "Elimination");
    const remaining = m.players.filter((p) => !p.eliminated);
    if (remaining.length === 1) end(m, remaining[0], "Last wrestler standing");
  } else awardFall(m, f, "Knockout");
}
function startMove(f, id, p) {
  const move = moves[id];
  if (!move || f.stamina < move.staminaCost) return false;
  if (move.category !== "utility") {
    f.lastAttacks.push(move.category);
    if (f.lastAttacks.length > 6) f.lastAttacks.shift();
  }
  f.stamina -= move.staminaCost;
  state(
    f,
    "attack",
    ticks(
      move.anticipationDuration + move.activeDuration + move.recoveryDuration,
    ),
    id,
    p.slot,
  );
  f.angle = Math.atan2(p.x - f.x, p.z - f.z);
  return true;
}
function observeHit(m, f, p, a, kind) {
  const strong = f.stats.power;
  const dmg = a.damage * balance.damageScale * (0.77 + strong * 0.003);
  p.hp = Math.max(0, p.hp - dmg);
  f.hype = clamp(
    f.hype +
      a.momentumGain * (m.version >= 2 ? 0.86 + f.stats.charisma * 0.002 : 1),
    0,
    100,
  );
  f.hits++;
  emit(m, kind, f, p, a.displayName);
  if (kind === "punch") qualify(m, f, "punch");
}
function contact(m, f, p) {
  const a = moves[f.action],
    age = f.age * DT;
  if (
    !a ||
    f.hit ||
    age < a.anticipationDuration ||
    age > a.anticipationDuration + a.activeDuration
  )
    return;
  if (
    !p ||
    p.eliminated ||
    f.outside !== p.outside ||
    [
      "dodge",
      "jump",
      "down",
      "held",
      "grip",
      "throw",
      "thrown",
      "covered",
      "cover",
      "out",
    ].includes(p.mode)
  )
    return;
  const dx = p.x - f.x,
    dz = p.z - f.z,
    range = Math.hypot(dx, dz);
  const forward = dx * Math.sin(f.angle) + dz * Math.cos(f.angle);
  const lateral = Math.abs(dx * Math.cos(f.angle) - dz * Math.sin(f.angle));
  if (
    range > Math.min(a.maximumRange, 2.65) ||
    forward < 0.12 ||
    lateral > 0.62
  )
    return;
  f.hit = true;
  const guarding = p.guard && Math.cos(p.angle - Math.atan2(-dx, -dz)) > 0.1;
  if (guarding) {
    p.stamina = Math.max(
      0,
      p.stamina - a.damage * balance.block.strikeStaminaMultiplier,
    );
    p.hp = Math.max(1, p.hp - a.damage * balance.block.chipDamageMultiplier);
    p.blocks++;
    emit(m, "block", p, f, "Guard");
    qualify(m, p, "block");
    if (p.stamina <= 0)
      state(p, "stun", ticks(balance.block.guardBreakStagger));
    return;
  }
  const kind =
    m.version >= 2 && f.strikeKey
      ? f.strikeKey === "P"
        ? "punch"
        : "kick"
      : a.category === "quick"
        ? "punch"
        : a.category === "finisher"
          ? "signature"
          : "kick";
  observeHit(m, f, p, a, kind);
  if (m.version >= 2) {
    f.confirmed = true;
    if (f.strikeKey && ["quick", "heavy"].includes(a.category)) {
      const code = comboPrefix(f, p.slot, m.tick) + f.strikeKey;
      f.combo = { code, target: p.slot, until: m.tick + 96 };
      if (recipes[code]) {
        f.hype = Math.min(100, f.hype + 4);
        emit(m, "combo", f, p, recipes[code].name);
        if (code === "PPK") qualify(m, f, "one-two");
      }
    }
    const { fall, duration } = hitBalance(f, p, a, m.tick);
    if (fall) knockdown(m, p, 1.05 + (100 - p.hp) * 0.011);
    else state(p, "stun", duration);
    terminal(m, f, p);
    return;
  }
  const push = Math.min(a.knockback * 0.22, 0.55);
  p.x += Math.sin(f.angle) * push;
  p.z += Math.cos(f.angle) * push;
  if (a.knockdownStrength >= 0.72 || kind === "signature") knockdown(m, p);
  else state(p, "stun", ticks(0.12));
  terminal(m, f, p);
}
function act(m, f, p, input) {
  const key = input.act;
  if (!key || !p) return;
  const range = dist(f, p),
    style = fighters[f.id].style;
  if (
    m.version >= 2 &&
    f.mode === "attack" &&
    f.confirmed &&
    f.combo &&
    !recipes[f.combo.code] &&
    ["punch", "kick", "grapple"].includes(key) &&
    (key !== "grapple" || f.combo.code.length >= 2) &&
    f.combo.target === p.slot &&
    f.combo.until >= m.tick &&
    f.strikeKey
  ) {
    const move = moves[f.action];
    if (f.age / HZ >= move.anticipationDuration + move.activeDuration + 0.04)
      ready(f);
  }
  if (
    f.mode === "perched" &&
    ["punch", "kick", "jump", "action"].includes(key)
  ) {
    if (key === "action") {
      ready(f);
      return;
    }
    if (startMove(f, "aerial_kick", p))
      f.airFrom = { x: f.x, z: f.z, toX: p.x, toZ: p.z };
    return;
  }
  const lateCounter =
    m.version >= 2 &&
    f.mode === "thrown" &&
    f.duration >= 55 &&
    f.age >= 5 &&
    f.age <= 12;
  if (
    key === "grapple" &&
    ((f.mode === "held" && f.age >= 5 && f.age < 22) || lateCounter)
  ) {
    const owner = m.players[f.target];
    if (
      m.version >= 2 &&
      !lateCounter &&
      input.guard &&
      owner &&
      f.stamina >= 8
    ) {
      f.stamina -= 8;
      state(f, "grip", 55, null, owner.slot);
      state(owner, "held", 55, null, f.slot);
      emit(m, "reversal", f, owner, "Switch behind · grip reversed");
      return;
    }
    ready(f);
    if (owner) state(owner, "stun", ticks(0.45));
    emit(m, "reversal", f, owner, "Reversal");
    return;
  }
  if (
    f.mode === "grip" &&
    ["punch", "kick", "grapple", "action"].includes(key)
  ) {
    const held = m.players[f.target];
    if (!held || held.mode !== "held") {
      ready(f);
      return;
    }
    const venue = venues[m.options.venue];
    if (
      m.version >= 2 &&
      key === "grapple" &&
      input.run &&
      venue.ring &&
      !f.outside &&
      f.stamina >= 8
    ) {
      const direction = Math.hypot(input.x, input.z);
      const dx = direction > 0.25 ? input.x / direction : Math.sin(f.angle),
        dz = direction > 0.25 ? input.z / direction : Math.cos(f.angle);
      const edge = (pos, axis, limit) =>
        Math.abs(axis) < 0.001
          ? Infinity
          : ((axis > 0 ? limit : -limit) - pos) / axis;
      const distance = Math.min(
        edge(held.x, dx, venue.x - 0.28),
        edge(held.z, dz, venue.z - 0.28),
      );
      f.stamina -= 8;
      state(f, "stun", 12);
      state(held, "whipped", 0, null, f.slot);
      held.whip = {
        dx,
        dz,
        remaining: Math.max(0, distance),
        returning: false,
        returnTick: 0,
      };
      emit(m, "whip", f, held, "Irish whip");
      return;
    }
    const index = key === "punch" ? 0 : key === "kick" ? 1 : 2;
    const signature = m.version >= 2 && key === "action" && f.hype >= 75;
    const id = signature
      ? "signature_" + f.id
      : m.version >= 2
        ? throwChoice(f.id, input)
        : style.powerMoves[
            (f.throws + index + (input.z < -0.5 ? 2 : 0)) %
              style.powerMoves.length
          ];
    if (signature) f.hype = 0;
    const duration = m.version >= 2 ? throwTicks(id) : ticks(0.75);
    f.throws++;
    state(f, "throw", duration, id, held.slot);
    state(held, "thrown", duration, id, f.slot);
    emit(m, "lift", f, held, moves[id]?.displayName ?? "Throw");
    return;
  }
  if (f.mode !== "ready") {
    if (["attack", "stun"].includes(f.mode) && f.duration - f.age < 12)
      f.buffer = { ...input, expiry: m.tick + 12 };
    return;
  }
  if (key === "dodge" && f.stamina >= 7) {
    f.stamina -= 7;
    state(f, "dodge", 17);
    return;
  }
  if (key === "jump" && f.stamina >= 5) {
    f.stamina -= 5;
    state(f, "jump", 34);
    return;
  }
  if (key === "taunt") {
    state(f, "taunt", 52);
    return;
  }
  if (key === "action") {
    if (
      p.mode === "down" &&
      range < 1.85 &&
      !m.pin &&
      m.options.format !== "brawl" &&
      !f.outside &&
      !p.outside
    ) {
      const across = p.angle + Math.PI * 0.5;
      f.x = p.x - Math.sin(p.angle) * 0.88 - Math.sin(across) * 0.72;
      f.z = p.z - Math.cos(p.angle) * 0.88 - Math.cos(across) * 0.72;
      f.angle = across;
      m.pin = { attacker: f.slot, defender: p.slot, age: 0, kicks: 0 };
      state(f, "cover", 180, null, p.slot);
      state(p, "covered", 180, null, f.slot);
      emit(m, "cover", f, p, "Cover");
      qualify(m, f, "cover");
      return;
    }
    const v = venues[m.options.venue];
    if (v.ring) {
      const edgeX = Math.abs(f.x) > v.x - 0.65,
        edgeZ = Math.abs(f.z) > v.z - 0.65;
      const outward =
        (edgeX && input.x * Math.sign(f.x) > 0.38) ||
        (edgeZ && input.z * Math.sign(f.z) > 0.38);
      const inward =
        (edgeX && input.x * Math.sign(f.x) < -0.38) ||
        (edgeZ && input.z * Math.sign(f.z) < -0.38);
      if (
        f.outside &&
        inward &&
        Math.abs(f.x) < v.x + 1.15 &&
        Math.abs(f.z) < v.z + 1.15
      ) {
        f.outside = false;
        f.x = clamp(f.x, -v.x + 0.48, v.x - 0.48);
        f.z = clamp(f.z, -v.z + 0.48, v.z - 0.48);
        emit(m, "entry", f, p, "Back in the ring");
        return;
      }
      if (!f.outside && outward) {
        if (edgeX) f.x = Math.sign(f.x) * (v.x + 0.48);
        else f.z = Math.sign(f.z) * (v.z + 0.48);
        f.outside = true;
        emit(m, "exit", f, p, "To ringside");
        return;
      }
      if (!f.outside && edgeX && edgeZ) {
        state(f, "perched", 0, null, p.slot);
        emit(m, "climb", f, p, "Top rope");
        return;
      }
    }
    if (f.hype >= 75 && range < 2.2 && startMove(f, "signature_" + f.id, p))
      f.hype = 0;
    return;
  }
  if (key === "grapple") {
    if (f.stamina < 10) return;
    if (
      f.outside === p.outside &&
      range <= 1.4 &&
      ["ready", "stun", "taunt"].includes(p.mode)
    ) {
      const hold = m.options.mode === "training" ? 240 : 65;
      f.stamina -= 10;
      state(f, "grip", hold, null, p.slot);
      state(p, "held", hold, null, f.slot);
      f.angle = Math.atan2(p.x - f.x, p.z - f.z);
      p.angle = f.angle + Math.PI;
      emit(m, "grip", f, p, "Tie-up");
    } else startMove(f, "grapple_miss", p);
    return;
  }
  if (key === "punch") {
    let id = style.chain[f.chain % style.chain.length];
    if (f.rebound > 0 || f.runTicks > 18) id = "rebound";
    else if (input.z < -0.5) id = "uppercut";
    else if (input.z > 0.5) id = "head_bop";
    if (m.version >= 2) {
      id =
        recipes[comboPrefix(f, p.slot, m.tick) + "P"]?.move ??
        (f.rebound > 0 || f.runTicks > 18
          ? "rebound"
          : standingStrike(f.id, input, f.chain));
    }
    if (startMove(f, id, p)) {
      f.chain++;
      f.strikeKey = "P";
    }
  } else if (key === "kick") {
    const id =
      m.version >= 2
        ? (recipes[comboPrefix(f, p.slot, m.tick) + "K"]?.move ??
          standingStrike(f.id, input, f.kicks))
        : fighters[f.id].kicks[f.kicks % fighters[f.id].kicks.length];
    if (startMove(f, id, p)) {
      f.kicks++;
      f.strikeKey = "K";
    }
  }
}
function advance(m, f, p, input) {
  if (f.eliminated) return;
  f.age++;
  if (m.version >= 2) recoverBalance(f, m.tick);
  f.rebound = Math.max(0, f.rebound - 1);
  if (f.mode === "ready") {
    const mag = Math.hypot(input.x, input.z),
      length = Math.min(1, mag);
    if (p) f.angle = Math.atan2(p.x - f.x, p.z - f.z);
    f.guard = input.guard && f.stamina > 1;
    const stats = f.stats,
      max = balance.stamina.baseCap + stats.stamina * balance.stamina.statScale;
    f.stamina = clamp(
      f.stamina +
        DT *
          (f.guard
            ? -balance.block.holdDrainPerSecond
            : input.run && mag
              ? -3
              : 12),
      0,
      max,
    );
    f.speed =
      length *
      (input.run ? 4.8 : 2.8) *
      (0.78 + stats.speed * 0.003) *
      (f.guard ? 0.4 : 1);
    f.runTicks = input.run && length > 0.3 ? f.runTicks + 1 : 0;
    if (m.version >= 2) {
      const desired = f.speed,
        weight = mag ? 0.24 : 0.32;
      f.vx += ((input.x / (mag || 1)) * desired - f.vx) * weight;
      f.vz += ((input.z / (mag || 1)) * desired - f.vz) * weight;
      if (Math.abs(f.vx) < 0.012) f.vx = 0;
      if (Math.abs(f.vz) < 0.012) f.vz = 0;
      f.x += f.vx * DT;
      f.z += f.vz * DT;
      f.speed = Math.hypot(f.vx, f.vz);
      f.distance += f.speed * DT;
    } else if (mag) {
      f.x += (input.x / mag) * f.speed * DT;
      f.z += (input.z / mag) * f.speed * DT;
      f.distance += f.speed * DT;
    }
    if (!input.act && f.buffer && m.tick <= f.buffer.expiry) input = f.buffer;
    f.buffer = null;
  }
  if (f.mode === "whipped" && f.whip) {
    const w = f.whip,
      travel = Math.min(5.8 * DT, w.remaining);
    f.angle = Math.atan2(w.dx, w.dz);
    f.speed = 5.8;
    f.x += w.dx * travel;
    f.z += w.dz * travel;
    f.distance += travel;
    w.remaining -= travel;
    if (w.remaining < 0.001 && !w.returning) {
      const owner = m.players[f.target],
        dx = owner.x - f.x,
        dz = owner.z - f.z,
        range = Math.hypot(dx, dz) || 1;
      w.dx = dx / range;
      w.dz = dz / range;
      w.remaining = Math.max(0.3, range - 0.82);
      w.returning = true;
      w.returnTick = m.tick;
      f.rebound = 70;
      emit(m, "rope", f, owner, "Off the ropes");
      qualify(m, owner, "rope");
    } else if (
      w.returning &&
      (input.act === "punch" || input.act === "kick") &&
      p &&
      dist(f, p) < 2.15
    ) {
      ready(f);
      if (startMove(f, "rebound", p)) f.strikeKey = "P";
      emit(m, "rally", f, p, "Return strike");
      return;
    } else if (w.remaining < 0.001) {
      state(f, "stun", 10);
      return;
    }
  }
  if (f.mode === "attack" && f.action === "aerial_kick" && f.airFrom) {
    const a = f.airFrom,
      u = clamp(f.age / (moves.aerial_kick.anticipationDuration * HZ), 0, 1);
    const dx = a.toX - a.x,
      dz = a.toZ - a.z,
      range = Math.hypot(dx, dz);
    const travel = clamp(range - 0.66, 0, 5.8);
    f.x = a.x + (dx / (range || 1)) * travel * u;
    f.z = a.z + (dz / (range || 1)) * travel * u;
  }
  if (f.mode === "attack") contact(m, f, m.players[f.target]);
  if (m.phase !== "live") return;
  if (f.mode === "throw") {
    const victim = m.players[f.target];
    if (victim?.mode === "thrown") {
      const u = clamp(f.age / f.duration, 0, 1),
        curve = u * u * (3 - 2 * u),
        family = throwFamily(f.action);
      const turn =
        family === "arch"
          ? Math.PI * curve
          : family === "turn"
            ? 1.72 * curve
            : 0;
      const reach =
        family === "drop" ? 0.65 + 0.3 * curve : 0.54 + 0.82 * curve;
      victim.x = f.x + Math.sin(f.angle + turn) * reach;
      victim.z = f.z + Math.cos(f.angle + turn) * reach;
      victim.angle = f.angle + turn + Math.PI;
      if (f.age >= f.duration) {
        const move = moves[f.action] ?? moves.slam;
        observeHit(
          m,
          f,
          victim,
          move,
          f.action.startsWith("signature_") ? "signature" : "throw",
        );
        knockdown(m, victim, 2.8, true);
        if (
          !m.table.broken &&
          Math.hypot(victim.x - m.table.x, victim.z - m.table.z) < 1.18
        ) {
          m.table.broken = true;
          m.table.brokeAt = m.tick;
          victim.hp = Math.max(0, victim.hp - 10);
          emit(m, "break", f, victim, "Through the table");
        }
        terminal(m, f, victim);
      }
    }
  }
  if (f.mode === "dodge") {
    f.x -= Math.sin(f.angle) * DT * 2.4;
    f.z -= Math.cos(f.angle) * DT * 2.4;
  }
  if (f.mode === "grip" && f.age >= f.duration) {
    const partner = m.players[f.target];
    if (partner?.mode === "held") ready(partner);
  }
  if (f.mode === "taunt" && f.age >= f.duration)
    f.hype = Math.min(100, f.hype + 16);
  if (
    f.duration &&
    f.age >= f.duration &&
    !["covered", "cover", "held", "thrown"].includes(f.mode)
  )
    ready(f);
  if (m.phase === "live") act(m, f, p, input);
}
function handlePin(m, inputs) {
  if (!m.pin) return;
  const pin = m.pin,
    a = m.players[pin.attacker],
    d = m.players[pin.defender];
  pin.age++;
  if (
    inputs[d.slot]?.act === "action" &&
    pin.age % 60 >= 39 &&
    pin.age % 60 <= 53
  )
    pin.kicks++;
  if (pin.kicks >= (d.hp > 35 ? 1 : 2)) {
    ready(d);
    state(a, "stun", 18);
    m.pin = null;
    emit(m, "escape", d, a, "Kick-out");
    return;
  }
  if (pin.age % 60 === 0) emit(m, "count", a, d, String(pin.age / 60));
  if (pin.age >= 180) {
    if (m.options.mode === "royale") {
      d.hp = 0;
      ready(a);
      m.pin = null;
      terminal(m, a, d);
    } else awardFall(m, a, "Pinfall");
  }
}
function contain(m) {
  const v = venues[m.options.venue];
  for (const f of m.players) {
    if (f.eliminated) continue;
    if (f.outside) {
      f.x = clamp(f.x, -v.x - 2.6, v.x + 2.6);
      f.z = clamp(f.z, -v.z - 2.6, v.z + 2.6);
      if (Math.abs(f.x) < v.x + 0.25 && Math.abs(f.z) < v.z + 0.25) {
        if (v.x - Math.abs(f.x) < v.z - Math.abs(f.z))
          f.x = (Math.sign(f.x) || 1) * (v.x + 0.25);
        else f.z = (Math.sign(f.z) || 1) * (v.z + 0.25);
      }
      continue;
    }
    const x = clamp(f.x, -v.x + 0.22, v.x - 0.22),
      z = clamp(f.z, -v.z + 0.22, v.z - 0.22);
    if (v.ring && f.runTicks > 14 && (x !== f.x || z !== f.z)) f.rebound = 70;
    if (m.version >= 2 && f.mode === "ready" && (f.x !== x || f.z !== z)) {
      const dx = x - f.x + f.vx * DT,
        dz = z - f.z + f.vz * DT;
      f.distance += Math.hypot(dx, dz) - f.speed * DT;
      f.vx = dx / DT;
      f.vz = dz / DT;
      f.speed = Math.hypot(f.vx, f.vz);
    }
    f.x = x;
    f.z = z;
  }
}
function separate(m) {
  for (let i = 0; i < m.players.length; i++)
    for (let j = i + 1; j < m.players.length; j++) {
      const a = m.players[i],
        b = m.players[j];
      if (
        a.eliminated ||
        b.eliminated ||
        !["ready", "attack", "stun", "taunt"].includes(a.mode) ||
        !["ready", "attack", "stun", "taunt"].includes(b.mode)
      )
        continue;
      const dx = b.x - a.x,
        dz = b.z - a.z,
        r = Math.hypot(dx, dz);
      if (r >= 0.74) continue;
      const gap = (0.74 - r) * 0.5,
        ux = r ? dx / r : 1,
        uz = r ? dz / r : 0;
      a.x -= ux * gap;
      b.x += ux * gap;
      a.z -= uz * gap;
      b.z += uz * gap;
    }
}
export function bot(m, f) {
  const p = nearest(m, f);
  if (!p || f.eliminated) return {};
  if (m.options.mode === "training" && m.options.drill !== "guard") return {};
  if (f.mode === "covered")
    return { act: f.hp > 35 && m.pin.age % 60 === 45 ? "action" : null };
  if (f.mode === "grip") {
    if (m.version === 1) return { act: f.age > 21 ? "kick" : null };
    if (f.age < Math.round(11 + f.stats.technique * 0.12)) return {};
    const slot = (f.throws + Math.floor(f.stats.power / 12)) % 5;
    return {
      x: [0, 0, 1, 0, -1][slot],
      z: [0, -1, 0, 1, 0][slot],
      act:
        f.hype >= 75
          ? "action"
          : f.throws % 3 === 1
            ? "punch"
            : f.throws % 3 === 2
              ? "grapple"
              : "kick",
    };
  }
  if (
    m.version >= 2 &&
    f.mode === "thrown" &&
    f.duration >= 55 &&
    f.age === 9 &&
    random(m) <
      { rookie: 0.04, normal: 0.13, hard: 0.25 }[m.options.difficulty] +
        0.08 * f.scout.grip
  )
    return { act: "grapple" };
  if (f.mode === "held")
    return {
      act:
        f.age === 13 &&
        random(m) <
          { rookie: 0.04, normal: 0.17, hard: 0.38 }[m.options.difficulty]
          ? "grapple"
          : null,
    };
  const range = dist(f, p),
    dx = (p.x - f.x) / (range || 1),
    dz = (p.z - f.z) / (range || 1);
  const practice = m.options.mode === "training";
  if (f.mode !== "ready") return {};
  if (m.tick < f.aiUntil) return { ...f.aiIntent, act: null };
  const slow =
    m.options.difficulty === "rookie"
      ? 1.65
      : m.options.difficulty === "hard"
        ? 0.73
        : 1;
  f.aiUntil = m.tick + Math.round((7 + random(m) * 12) * slow);
  let act = null,
    guard = false;
  if (m.version >= 2 && !practice) {
    const seen =
      p.mode === "grip" || p.action === "grapple_miss" || p.mode === "throw"
        ? "grip"
        : p.guard
          ? "guard"
          : p.mode === "attack"
            ? "strike"
            : null;
    if (seen) {
      for (const key of ["grip", "guard", "strike"])
        f.scout[key] = f.scout[key] * 0.84 + (key === seen ? 0.16 : 0);
      f.scout.seen++;
    }
    if (p.mode === "down" && range < 1.65) act = "action";
    else if (f.outside === p.outside) {
      const r = random(m),
        skill = { rookie: 0.44, normal: 0.77, hard: 1 }[m.options.difficulty];
      if (
        range < 1.4 &&
        (p.guard || f.scout.guard > 0.37) &&
        r < (0.54 + f.scout.guard * 0.28) * skill
      )
        act = "grapple";
      else if (
        range < 2 &&
        p.mode === "attack" &&
        r < (0.4 + f.scout.strike * 0.52) * skill
      ) {
        guard = true;
        if (r < 0.1 * skill && f.stamina > 16) act = "dodge";
      } else if (
        range < 1.48 &&
        f.stamina > 18 &&
        f.scout.grip > 0.48 &&
        r < 0.4 * skill
      )
        act = "dodge";
      else if (range < 1.5 && f.stamina >= 12) {
        const grappler = f.stats.power / 310 + f.stats.technique / 670;
        act =
          f.hype >= 75
            ? "action"
            : r < grappler
              ? "grapple"
              : f.scout.grip > 0.39 || p.poise < 38 || r > 0.72
                ? "kick"
                : "punch";
      }
    }
  } else if (p.mode === "down" && range < 1.65) act = "action";
  else if (practice) {
    if (range < 1.22) act = "punch";
  } else if (
    p.mode === "attack" &&
    random(m) <
      0.37 +
        (p.lastAttacks.filter((a) => a === p.lastAttacks.at(-1)).length / 6) *
          0.3
  )
    guard = true;
  else if (range < 1.4 && random(m) < 0.23) act = "grapple";
  else if (range < 1.45 && f.stamina > 8)
    act = f.hype >= 75 ? "action" : random(m) < 0.62 ? "punch" : "kick";
  if (f.outside !== p.outside) {
    f.aiIntent = { x: dx, z: dz, run: true };
    return { ...f.aiIntent, act: "action" };
  }
  const walk = range > 1.02;
  if (m.version >= 2 && !practice && f.stamina < 12 && range < 1.4) {
    f.aiIntent = { x: -dx * 0.48, z: -dz * 0.48, guard: false };
    return f.aiIntent;
  }
  const circle =
    m.version >= 2 &&
    !practice &&
    f.outside === p.outside &&
    range < 2.15 &&
    !act &&
    !guard
      ? (f.slot % 2 ? 1 : -1) * (0.11 + f.stats.speed / 350)
      : 0;
  f.aiIntent = {
    x: (walk ? dx : 0) - dz * circle,
    z: (walk ? dz : 0) + dx * circle,
    run: range > 3.6,
    guard,
  };
  return { ...f.aiIntent, act };
}
export function step(m, commands = {}) {
  if (m.phase !== "live") return;
  m.tick++;
  const inputs = m.players.map((f) =>
    cleanInput(Object.hasOwn(commands, f.slot) ? commands[f.slot] : bot(m, f)),
  );
  if (m.standCount) {
    const c = m.standCount,
      down = m.players[c.defender],
      attacker = m.players[c.attacker];
    c.age++;
    down.age++;
    const beat = Math.floor(c.age / 60),
      offset = c.age % 60;
    const cpu = !Object.hasOwn(commands, c.defender);
    const presses = cpu
      ? offset === 44 && (beat + down.slot) % 3 !== 0
      : inputs[down.slot].act === "action";
    if (
      !down.comeback &&
      presses &&
      beat >= 2 &&
      offset >= 36 &&
      offset <= 52 &&
      c.lastBeat !== beat
    ) {
      c.beats++;
      c.lastBeat = beat;
      if (c.beats === 3) {
        down.comeback = true;
        down.hp = 22;
        down.poise = 52;
        down.stamina = Math.max(down.stamina, 28);
        state(down, "down", 30);
        down.landed = true;
        m.standCount = null;
        emit(m, "escape", down, attacker, "Beats the count");
        qualify(m, down, "stand");
        return;
      }
    }
    if (offset === 0) emit(m, "count", attacker, down, String(beat));
    if (c.age >= 600) {
      end(m, attacker, "Standing ten-count");
      m.standCount = null;
    }
    return;
  }
  handlePin(m, inputs);
  for (const f of m.players) {
    if (m.phase !== "live") break;
    advance(m, f, nearest(m, f), inputs[f.slot]);
  }
  separate(m);
  contain(m);
  if (m.phase === "live" && m.options.format !== "brawl" && m.tick >= m.limit) {
    if (m.options.mode === "training") end(m, null, "Time expired");
    else {
      const rank = m.players
        .filter((f) => !f.eliminated)
        .sort((a, b) => m.score[b.slot] - m.score[a.slot] || b.hp - a.hp);
      end(
        m,
        rank.length === 1 ||
          m.score[rank[0].slot] > m.score[rank[1].slot] ||
          rank[0].hp > rank[1].hp
          ? rank[0]
          : null,
        "Time decision",
      );
    }
  }
}
