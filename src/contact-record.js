// src/contact-record.js
// One authority record per resolved exchange contact. The simulation
// stamps it onto the event at the moment of resolution — tick, kind,
// surface, position, outcome — and animation, rope flex, sound,
// camera and replay all read that single record. Presentation never
// recomputes its own version of a contact, and the record is derived
// from state the resolution already has, so it can never change an
// outcome: it records results, it does not make them.
export function stampContact(event, record) {
  if (!event) return event;
  event.contact = {
    t: event.t,
    slot: event.slot,
    target: event.target,
    kind: record.kind,
    surface: record.surface,
    x: record.x,
    z: record.z,
    outcome: record.outcome,
  };
  return event;
}

// Classify an approach against a surface from the velocity the
// resolution already used. (nx, nz) is the surface's inward normal
// (components -1, 0 or 1, as springOff computes it). More energy
// along the normal than along the span is a square load — the
// wrestler goes back. More energy along the span is a glancing
// touch — the wrestler carries along it.
export function approachClass(vx, vz, nx, nz) {
  const n = Math.hypot(nx, nz) || 1;
  const toward = -(nx * vx + nz * vz) / n;
  const tangential = Math.sqrt(Math.max(0, vx * vx + vz * vz - toward * toward));
  return tangential > toward ? "glancing" : "square";
}

// The most recent stamped contact, optionally restricted to kinds.
// Events are already in tick order; scan from the newest.
export function latestContact(m, kinds) {
  for (let i = m.events.length - 1; i >= 0; i--) {
    const contact = m.events[i].contact;
    if (contact && (!kinds || kinds.includes(contact.kind))) return contact;
  }
  return null;
}
