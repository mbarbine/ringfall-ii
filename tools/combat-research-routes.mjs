// tools/combat-research-routes.mjs
// Compare selector outputs with actual preset inventories. No commands run here.
import { moves, venues } from '../src/league.js';
import { envSwingMove, envThrustMove, envThrowMove, envImpactMove } from '../src/environment-moves.js';
import { equipment, setPieces } from '../src/environment.js';
import { objectProfiles } from '../src/object-combat.js';

export function environmentalRoutes() {
  const results = new Map();
  const ids = Object.keys(venues);
  const inventory = ids.map(id => [id, setPieces(id)]);
  for (const [id, move] of Object.entries(moves)) {
    if (!move.environment) continue;
    const { kind } = move.environment;
    const held = [
      [envSwingMove(kind, false), 'Swing'],
      [envSwingMove(kind, true), 'Guarded swing'],
      [envThrustMove(kind), 'Thrust'],
      [envThrowMove(kind), 'Hurl']
    ].find(([candidate]) => candidate === id);
    const landing = [envImpactMove(kind, false), envImpactMove(kind, true)].includes(id);
    let selector = 'No matching selector';
    if (held) selector = held[1];
    if (landing) selector = 'Impact tag';
    const heldVenues = inventory.filter(([,pieces]) =>
      equipment[kind]?.portable && objectProfiles[kind] && pieces.some(piece => piece.kind === kind)
    ).map(([venue]) => venue);
    const route = landing ? 'impact' : !held ? 'unmapped' : heldVenues.length ? 'held' : 'no-portable-fixture';
    results.set(id, { selector, route, heldVenues: held ? heldVenues : [] });
  }
  return results;
}
