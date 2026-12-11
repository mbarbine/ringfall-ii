import { boardCue } from "./house.js";
import { displayName } from "./creations.js";
import { venues } from "./league.js";
// Repaint the arena's existing screen only when its actual broadcast message changes.
export function liveVenue(arena, m) {
  const board = arena.houseBoard;
  if (!board || arena.venueId !== m.options.venue) return;
  const cue = boardCue(m),
    venue = venues[m.options.venue],
    fighter = cue && m.players[cue.slot];
  const title = (cue ? cue.label : venue.name).toUpperCase();
  const sub = cue && fighter ? displayName(fighter) : "FRWF  /  RINGFALL II";
  if (board.userData.line !== title + "|" + sub) {
    const map = board.material.map,
      g = map.image.getContext("2d");
    g.fillStyle = "#141416";
    g.fillRect(0, 0, 1024, 192);
    g.fillStyle = "#" + venue.color.toString(16).padStart(6, "0");
    g.fillRect(0, 0, 18, 192);
    g.fillStyle = "#f1ecdd";
    g.font = "italic 900 95px Arial Black, sans-serif";
    g.fillText(title, 38, 112, 945);
    g.fillStyle = "#dfad72";
    g.font = "700 42px monospace";
    g.fillText(sub.toUpperCase(), 46, 165, 940);
    map.needsUpdate = true;
    board.userData.line = title + "|" + sub;
  }
  const lamps = arena.houseLamps;
  if (lamps?.objects !== m.objects || lamps?.tick !== m.tick) {
    const fade = (kind) => {
      const at = m.objects?.find((o) => o.kind === kind)?.brokenAt;
      return at == null ? 0 : Math.min(1, Math.max(0, (m.tick - at) / 27));
    };
    arena.key.intensity = 3.1 - fade("lampLeft") * 0.97;
    arena.rim.intensity = 2.8 - fade("lampRight") * 1.36;
    arena.houseLamps = { objects: m.objects, tick: m.tick };
  }
}
