// src/world-system.js
// The connected world layer for FRWF2 (rules >= 39 presentation of record;
// the layer itself is between-match state and never enters a match's
// authoritative tick loop).
//
// Before this layer, venues were match settings: a season remembered a
// fighter's wins per venue, but the venue itself never changed, nothing
// carried between shows, and the Showground's five gates were a menu,
// not a place. This module is the persistent world above the matches:
//
// - a venue graph: the five Showground gates plus the Training Hall and
//   the Federation Cup, connected by the walkable routes the Showground
//   already draws, grouped into two regions;
// - per-venue persistent state: condition (damaged by what matches do to
//   the environment), repair over time, shows held, breaks logged;
// - per-fighter world standing: reputation, venue mastery, and the
//   rivalry heat a venue remembers;
// - a bounded world-events feed: breaks, wrecks, repairs, title nights
//   and venue milestones, in the order they happened;
// - unlocks that follow from the world, not from a menu: a fighter who
//   keeps winning at a venue masters it; a wrecked venue closes until
//   it is repaired, and its bookings route to a connected neighbour.
//
// Persistence is a versioned plain record (serializeWorld/readWorld),
// sanitised on read exactly the way season.js sanitises its record, so
// it can live wherever the season record lives (client storage today,
// a Durable Object through world-store.js when a server home is chosen).
import { fighters, venues } from "./league.js";
import { brokenPieces, environmentDamageDebt } from "./environment-system.js";

export const WORLD_VERSION = 1;
export const venueGraph = Object.freeze({
  dome:        { name: "FRWF Arena",          region: "fairground", edges: ["turkey_dome", "yard", "gym"] },
  turkey_dome: { name: "Turkey Dome",         region: "fairground", edges: ["dome", "backstage", "gym"] },
  yard:        { name: "Backyard Fight Pit",  region: "fairground", edges: ["dome", "underground", "gym"] },
  backstage:   { name: "Backstage Fight Club", region: "backlot",   edges: ["turkey_dome", "underground", "gym"] },
  underground: { name: "FRWF Underground",    region: "backlot",    edges: ["yard", "backstage", "cup"] },
  gym:         { name: "Training Hall",       region: "fairground", edges: ["dome", "turkey_dome", "yard", "backstage"] },
  cup:         { name: "Federation Cup",      region: "backlot",    edges: ["underground"] },
});
const playable = new Set(Object.keys(venues));
const knownVenue = (id) => Object.hasOwn(venueGraph, id);
const knownFighter = (id) => typeof id === "string" && Object.hasOwn(fighters, id);
const clamp100 = (n) => Math.max(0, Math.min(100, Math.round(n)));
const count = (value, max = 100000) => Number.isFinite(value) ? Math.max(0, Math.min(max, Math.trunc(value))) : 0;

export function createWorld() {
  const venueState = {};
  for (const id of Object.keys(venueGraph))
    venueState[id] = { condition: 100, shows: 0, breaks: 0, repairs: 0, closed: false, lastShowDay: 0 };
  return { v: WORLD_VERSION, day: 0, venues: venueState, fighters: {}, events: [], seq: 0 };
}

function pushEvent(world, type, venue, text, day) {
  world.seq += 1;
  world.events = [...world.events.slice(-79), { seq: world.seq, day, type, venue, text }];
  return world.events[world.events.length - 1];
}

function fighterRecord(world, id) {
  return (world.fighters[id] ??= { reputation: 0, venueWins: {}, venueShows: {}, mastered: [] });
}

// recordMatchOutcome(world, outcome) — the one writer of world change.
// outcome: { venue, winner, loser, envState?, day? }
// envState, when present, is the match's environment-system state: its
// broken pieces and damage debt are what the venue remembers.
export function recordMatchOutcome(world, outcome) {
  const venue = outcome?.venue;
  if (!knownVenue(venue) || !playable.has(venue)) return world;
  const day = Number.isFinite(outcome.day) ? Math.max(world.day, Math.trunc(outcome.day)) : world.day;
  world.day = day;
  const state = world.venues[venue];
  state.shows += 1;
  state.lastShowDay = day;

  let debt = 0, breaks = [];
  if (outcome.envState) {
    debt = environmentDamageDebt(outcome.envState);
    breaks = brokenPieces(outcome.envState);
  } else if (Number.isFinite(outcome.damageDebt)) {
    debt = clamp100(outcome.damageDebt);
    breaks = Array.isArray(outcome.broken) ? outcome.broken.filter((b) => typeof b === "string") : [];
  }
  if (debt > 0 || breaks.length) {
    state.condition = clamp100(state.condition - Math.ceil(debt / 2));
    state.breaks += breaks.length;
    for (const piece of breaks)
      pushEvent(world, "break", venue, `${piece} broken at ${venueGraph[venue].name}`, day);
    if (state.condition < 35 && !state.closed) {
      state.closed = true;
      pushEvent(world, "wrecked", venue, `${venueGraph[venue].name} wrecked — closed for repairs`, day);
    } else if (breaks.length) {
      pushEvent(world, "damage", venue, `${venueGraph[venue].name} took damage (${state.condition}% condition)`, day);
    }
  }

  const { winner, loser } = outcome;
  if (knownFighter(winner)) {
    const record = fighterRecord(world, winner);
    record.reputation = clamp100(record.reputation + 4 + (state.closed ? 2 : 0));
    record.venueShows[venue] = (record.venueShows[venue] ?? 0) + 1;
    record.venueWins[venue] = (record.venueWins[venue] ?? 0) + 1;
    if (record.venueWins[venue] >= 3 && !record.mastered.includes(venue)) {
      record.mastered.push(venue);
      pushEvent(world, "mastery", venue, `${fighters[winner].name} mastered ${venueGraph[venue].name}`, day);
    }
  }
  if (knownFighter(loser)) {
    const record = fighterRecord(world, loser);
    record.reputation = clamp100(record.reputation + 1);
    record.venueShows[venue] = (record.venueShows[venue] ?? 0) + 1;
  }
  pushEvent(world, "show", venue,
    `${venueGraph[venue].name} show #${state.shows}${knownFighter(winner) ? ` — ${fighters[winner].name} won` : ""}`, day);
  return world;
}

// finishWorldFromMatch(world, m) — the season.js-shaped adapter: read a
// finished match object (result, options, objects/table breakage) and
// fold it into the world. A match with no result changes nothing.
export function finishWorldFromMatch(world, m) {
  if (!m?.result || !Object.hasOwn(venueGraph, m.options?.venue ?? "")) return world;
  const winnerSlot = m.result.winner;
  const winner = winnerSlot === 0 || winnerSlot === 1 ? m.players[winnerSlot]?.id : null;
  const loser = winnerSlot === 0 || winnerSlot === 1 ? m.players[1 - winnerSlot]?.id : null;
  const broken = [];
  for (const o of m.objects ?? []) if (o.brokenAt != null) broken.push(o.kind);
  if (m.table?.broken) broken.push("table");
  const debt = broken.length ? Math.min(100, broken.length * 18) : 0;
  return recordMatchOutcome(world, { venue: m.options.venue, winner, loser, broken, damageDebt: debt });
}

// advanceWorld(world, days) — time passes between shows: open venues
// recover a little on their own; closed venues are repaired properly
// (a repair event, condition restored to a worked-on 70, not a pristine
// 100 — a repaired venue remembers it was wrecked).
export function advanceWorld(world, days = 1) {
  const steps = Math.max(0, Math.trunc(days));
  for (let i = 0; i < steps; i++) {
    world.day += 1;
    for (const [id, state] of Object.entries(world.venues)) {
      if (state.closed) {
        state.condition = 70;
        state.closed = false;
        state.repairs += 1;
        pushEvent(world, "repair", id, `${venueGraph[id].name} repaired and reopened`, world.day);
      } else if (state.condition < 100) {
        state.condition = clamp100(state.condition + 3);
      }
    }
  }
  return world;
}

// Where a booking goes when its venue is closed: the nearest open,
// playable neighbour in the graph (fewest hops, graph order breaks ties).
export function rerouteVenue(world, venue) {
  if (!knownVenue(venue)) return null;
  if (!world.venues[venue]?.closed) return venue;
  const seen = new Set([venue]);
  let frontier = [venue];
  while (frontier.length) {
    const next = [];
    for (const id of frontier)
      for (const edge of venueGraph[id].edges) {
        if (seen.has(edge)) continue;
        seen.add(edge);
        if (playable.has(edge) && !world.venues[edge]?.closed) return edge;
        next.push(edge);
      }
    frontier = next;
  }
  return null;
}

// Shortest walkable path between two world nodes (BFS over the graph
// the Showground draws), or null when disconnected.
export function venuePath(from, to) {
  if (!knownVenue(from) || !knownVenue(to)) return null;
  if (from === to) return [from];
  const prev = new Map([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const id = queue.shift();
    for (const edge of venueGraph[id].edges) {
      if (prev.has(edge)) continue;
      prev.set(edge, id);
      if (edge === to) {
        const path = [to];
        for (let p = id; p != null; p = prev.get(p)) path.unshift(p);
        return path;
      }
      queue.push(edge);
    }
  }
  return null;
}

export function worldLine(world) {
  const open = Object.values(world.venues).filter((v) => !v.closed).length;
  const shows = Object.values(world.venues).reduce((sum, v) => sum + v.shows, 0);
  const breaks = Object.values(world.venues).reduce((sum, v) => sum + v.breaks, 0);
  return [`Day ${world.day}`, `${shows} shows`, `${breaks} breaks`,
    `${open}/${Object.keys(venueGraph).length} venues open`].join(" · ");
}

export function serializeWorld(world) {
  return { v: WORLD_VERSION, day: world.day, seq: world.seq, venues: world.venues,
    fighters: world.fighters, events: world.events.slice(-80) };
}

export function readWorld(record) {
  const world = createWorld();
  if (!record || typeof record !== "object") return world;
  world.day = count(record.day);
  world.seq = count(record.seq);
  for (const [id, row] of Object.entries(record.venues ?? {})) {
    if (!knownVenue(id) || !row || typeof row !== "object") continue;
    world.venues[id] = { condition: clamp100(Number.isFinite(row.condition) ? row.condition : 100),
      shows: count(row.shows), breaks: count(row.breaks), repairs: count(row.repairs),
      closed: row.closed === true, lastShowDay: count(row.lastShowDay) };
  }
  for (const [id, row] of Object.entries(record.fighters ?? {})) {
    if (!knownFighter(id) || !row || typeof row !== "object") continue;
    const venueWins = {}, venueShows = {};
    for (const [venue, n] of Object.entries(row.venueWins ?? {})) if (knownVenue(venue)) venueWins[venue] = count(n);
    for (const [venue, n] of Object.entries(row.venueShows ?? {})) if (knownVenue(venue)) venueShows[venue] = count(n);
    world.fighters[id] = { reputation: clamp100(Number.isFinite(row.reputation) ? row.reputation : 0),
      venueWins, venueShows,
      mastered: (Array.isArray(row.mastered) ? row.mastered : []).filter(knownVenue) };
  }
  world.events = (Array.isArray(record.events) ? record.events : []).slice(-80)
    .filter((e) => e && typeof e === "object" && knownVenue(e.venue) && typeof e.text === "string")
    .map((e) => ({ seq: count(e.seq), day: count(e.day), type: String(e.type ?? "show"),
      venue: e.venue, text: e.text.slice(0, 160) }));
  return world;
}
