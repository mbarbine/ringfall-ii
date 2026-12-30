import {sections,ringside} from "./ringside-kit.js";
import { bodyOnTable, tableGap } from "./table.js";
import { stressKit } from "./wear.js";
import { damageFactor } from "./endurance.js";
// The authority owns object positions, ownership, breakage and the bounded set of floor marks.
import { venues } from "./league.js";
import { envImpactMove } from "./environment-moves.js";
const speaker = {
    name: "Speaker stack",
    height: 1.65,
    rx: 0.7,
    rz: 0.56,
    bonus: 9,
    fixture: true,
  },
  lamp = {
    name: "Work light",
    height: 2.5,
    rx: 0.51,
    rz: 0.54,
    bonus: 7,
    fixture: true,
  };
export const equipment = {
  ...sections,
  speakerLeft: speaker,
  speakerRight: speaker,
  lampLeft: lamp,
  lampRight: lamp,
  steps: { name: "Ring steps", rx: 0.64, rz: 0.77, bonus: 9, fixture: true },
  chair: {
    name: "Folding chair",
    asset: "folding-chair",
    height: 0.91,
    rx: 0.43,
    rz: 0.42,
    portable: true,
    uses: 3,
    bonus: 6,
  },
  bin: {
    name: "Galvanized bin",
    asset: "galvanized-trash-bin",
    height: 0.82,
    rx: 0.47,
    rz: 0.45,
    portable: true,
    uses: 2,
    bonus: 6,
  },
  pallet: {
    name: "Timber pallet",
    asset: "timber-shipping-pallet",
    width: 1.74,
    rx: 0.99,
    rz: 0.67,
    bonus: 9,
  },
  rail: {
    name: "Steel barricade",
    asset: "steel-barricade",
    width: 2.14,
    rx: 1.15,
    rz: 0.36,
    bonus: 8,
  },
};
export const lanePolicy="clear-lanes-v1";
export const usesLanes=m=>m?.options?.lanePolicy===lanePolicy&&m.version===39&&
  m.options.mode==="singles"&&venues[m.options.venue]?.ring===false;

export function fixedFootprints(m){
  const rects=[];
  for(const o of m.objects??[]){
    const kind=equipment[o.kind];
    if(o.outside||o.owner!=null||o.flight||o.brokenAt!=null||!kind||kind.portable)continue;
    rects.push({x:o.x,z:o.z,rx:kind.rx,rz:kind.rz,kind:o.kind});
  }
  return rects;
}
// Closed line segment against the expanded ground footprint. Exact grazing
// belongs to the solid. Use the same test for approaches and acquisition.
export function cutsFootprint(a,b,rect,pad=0){
  let lo=0,hi=1;
  for(const axis of ["x","z"]){
    const start=a[axis]-rect[axis],delta=b[axis]-a[axis];
    const r=(axis==="x"?rect.rx:rect.rz)+pad;
    if(Math.abs(delta)<1e-10){
      if(Math.abs(start)>r)return false;
      continue;
    }
    const first=(-r-start)/delta,last=(r-start)/delta;
    lo=Math.max(lo,Math.min(first,last));
    hi=Math.min(hi,Math.max(first,last));
    if(lo>hi)return false;
  }
  return true;
}

export function fixedBetween(m,a,b,pad=.035){
  if(!usesLanes(m)||!a||!b||a.outside||b.outside)return false;
  return fixedFootprints(m).some(o=>cutsFootprint(a,b,o,pad));
}

export function setPieces(venue) {
  const v = venues[venue],
    ring = v.ring;
  const places = ring
    ? {
        chair: [v.x + 1.25, 2],
        bin: [-v.x - 1.3, -1.6],
        pallet: [1, -v.z - 1.25],
        rail: [-2, v.z + 1.45],
      }
    : {
        chair: [-2.2, -0.85],
        bin: [2, 0.95],
        pallet: [-2.5, -3.05],
        rail: [2.95, -3.1],
      };
  for (const [i, side] of ["Left", "Right"].entries()) {
    const sign = i === 0 ? -1 : 1;
    places["speaker" + side] = [
      sign * (ring ? v.x + 0.85 : v.x - 0.92),
      ring ? -v.z - 1.3 : -v.z + 1.7,
    ];
    places["lamp" + side] = [
      sign * (ring ? v.x + 1.5 : v.x - 1.22),
      ring ? -v.z - 0.3 : -v.z + 0.48,
    ];
  }
  if (ring) places.steps = [-v.x - 0.56, v.z - 1.15];
  return Object.entries(places).map(([kind, [x, z]]) => ({
    kind,
    x,
    z,
    outside: ring,
    owner: null,
    uses: equipment[kind].uses ?? 1,
    brokenAt: null,
  }));
}
export const heldPiece = (m, slot) =>
  m.objects?.find((o) => o.owner === slot && o.brokenAt == null);
export function loosePiece(m, f, radius = 1.25) {
  let chosen = null,
    best = radius;
  for (const o of m.objects ?? []) {
    if (
      !equipment[o.kind].portable ||
      o.seat || o.pickup ||
      o.flight ||
      o.brokenAt != null ||
      o.owner != null ||
      o.outside !== f.outside
    )
      continue;
    const d = Math.hypot(o.x - f.x, o.z - f.z);
    if (d < best && !fixedBetween(m,f,o)) {
      chosen = o;
      best = d;
    }
  }
  return chosen;
}
export function updatePiece(m, kind, changes) {
  m.objects = m.objects.map((o) =>
    o.kind === kind ? { ...o, ...changes } : o,
  );
}
export function releasePiece(m, f) {
  const piece = heldPiece(m, f.slot);
  if (!piece) return;
  updatePiece(m, piece.kind, {
    owner: null,
    x: f.x + 0.4 * Math.sin(f.angle),
    z: f.z + 0.4 * Math.cos(f.angle),
    outside: f.outside,
    ...(m.version>=31?{pickup:null,windup:null,releasedAt:m.tick,releasedFrom:f.slot,releasedFlight:null}:{}),
  });
}
// Test the settled back, shoulders and hips as well as the heel marker.
function underBody(o,x,z,angle) {
  const dx=Math.sin(angle),dz=Math.cos(angle);
  const t=Math.min(1.68,Math.max(.22,(x-o.x)*dx+(z-o.z)*dz));
  const size=equipment[o.kind];
  return Math.hypot(Math.max(0,Math.abs(x-t*dx-o.x)-size.rx),
    Math.max(0,Math.abs(z-t*dz-o.z)-size.rz))<.18;
}
export function landingAt(m, x, z, outside, angle) {
  if (Number.isFinite(angle) && bodyOnTable(m,{x,z,outside,angle})) return "table";
  if (
    !m.table.broken &&
    outside === venues[m.options.venue].ring &&
    (m.version>=12 ? tableGap(m.table,{x,z})<=.26 : Math.hypot(x - m.table.x, z - m.table.z) < 1.18)
  )
    return "table";
  return (
    m.objects?.find(
      (o) =>
        o.outside === outside &&
        !o.flight &&
        o.brokenAt == null &&
        o.owner == null &&
        ((Math.abs(o.x-x)<=equipment[o.kind].rx+.16 && Math.abs(o.z-z)<=equipment[o.kind].rz+.16) ||
          (m.version>=22 && Number.isFinite(angle) && underBody(o,x,z,angle))),
    )?.kind ?? null
  );
}
// The board can fracture several ticks before the receiver settles.
// Reserve its one impact bonus for this throw, even in a four-way exchange.
function landingMove(m,f,kind){
  const crash=envImpactMove(kind,true);
  return crash && ringside(m) && f.mode==="throw" && ["arm_drag","takedown"].includes(f.action)
    ? crash.replace(/_crash$/,"_drop") : crash;
}
export function breakOnDescent(m,f,victim,emit) {
  const {x,z,slot}=victim;
  m.table={...m.table,broken:true,brokeAt:m.tick,
    landingTick:m.tick+f.duration-f.age,landingSlot:slot};
  Object.assign(emit(m,"break",f,victim,"Through the table"),{prop:"table",x,z,...(m.version>=39?{moveId:landingMove(m,f,"table")}:{})});
}
export function recordLanding(m, f, victim, force, emit) {
  const { x, z, outside } = victim;
  const reserved = m.table.landingTick===m.tick && m.table.landingSlot===victim.slot;
  const kind = reserved ? "table" : landingAt(m, x, z, outside, victim.angle);
  if(m.version>=11) stressKit(victim,kind?.26:.105*force);
  const floor = outside ? "ringside" : venues[m.options.venue].floor;
  const mark = { x, z, outside, t: m.tick, angle: f.angle, force, floor };
  m.marks = [...(m.marks ?? []).slice(-11), mark];
  const ground = floor === "canvas" ? 1 : floor === "yardTurf" ? 2 : 3;
  const extra =
    kind === "table"
      ? 10
      : kind
        ? equipment[kind].bonus
        : Math.round(ground * force);
  victim.sell = {
    t: m.tick,
    duration: Math.round(270 + extra * 12),
    weight: Math.min(1, 0.32 + extra * 0.045),
    side: Math.sin(f.angle) >= 0 ? 1 : -1,
  };
  victim.hp = Math.max(0, victim.hp - extra * damageFactor(m,victim));
  victim.poise = Math.max(0, victim.poise - 4 * force);
  if (reserved) {
    const {x,z,brokeAt}=m.table;
    m.table={x,z,brokeAt,broken:true};
    return kind;
  }
  if (kind === "table") {
    m.table = { ...m.table, broken: true, brokeAt: m.tick };
  } else if (kind) updatePiece(m, kind, {brokenAt:m.tick,...(m.version>=22?{bend:f.angle}:{})});
  if (kind) {
    const evt = emit(
      m,
      "break",
      f,
      victim,
      kind === "table"
        ? "Through the table"
        : ({
            chair: "Chair buckles",
            bin: "Bin crumples",
            pallet: "Pallet splinters",
            rail: "Barricade gives way",
            steps: "Steps collapse",
          }[kind] ?? equipment[kind].name + " comes down"),
    );
    Object.assign(evt, { prop: kind, x, z, ...(m.version>=39?{moveId:landingMove(m,f,kind)}:{}) });
  }
  return kind;
}
