// src/persona-forge.js
// Offline/presentation text surfaces for the AI combat pass: CPU
// persona cards and post-match recaps. Pure builders — a prompt for
// generated colour text plus a complete authored-template fallback
// that reads only data the game already has (archetypes, telemetry).
// Generated text is presentation only; nothing here is parsed back
// into a decision (docs/ai-combat-pass.md, charter Phase 6 fence).
import { archetypeOf } from "./cpu-personalities.js";
import { fighters } from "./league.js";

const TRAITS = {
  brawler: ["walks through the first exchange to start a fight", "trusts the hook more than the game plan"],
  technician: ["counts your habits out loud", "wins the boring minutes on purpose"],
  powerhouse: ["treats furniture as a negotiating position", "ends arguments with one lift"],
  highflyer: ["only respects gravity on weekdays", "would rather miss spectacularly than win quietly"],
  opportunist: ["keeps one eye on the nearest chair at all times", "arrives exactly when you are looking the other way"],
  showman: ["fights the crowd first and you second", "has never once checked whether the taunt was necessary"],
  defensive: ["lets you throw the first three, on purpose", "keeps a receipt for every habit you repeat"],
  unpredictable: ["changes the plan mid-sentence", "even the referee is guessing"],
  allrounder: ["a little of everything, no warning which", "borrows a page from whoever won last"],
};

export function personaCard(id) {
  const fighter = fighters[id];
  const persona = archetypeOf(id);
  if (!fighter) return null;
  return {
    id, name: fighter.name ?? id, archetype: persona.key, label: persona.label,
    traits: TRAITS[persona.key] ?? TRAITS.allrounder,
    style: {
      family: persona.family, risk: persona.risk, env: persona.env,
      taunt: persona.taunt, adapt: persona.adapt,
    },
  };
}

export function buildPersonaPrompt(card) {
  return {
    system: "You write one short persona card for a fictional backyard-wrestling video game. " +
      "Use only the facts given. Two or three sentences, plain and punchy, no hype words, no emojis. " +
      "Reply with the card text only.",
    user: `${card.name} fights as a ${card.label}. Traits: ${card.traits.join("; ")}. ` +
      `Preferred strike family: ${card.style.family ?? "mixed"}. ` +
      `Risk appetite ${card.style.risk}, environment use ${card.style.env}, showboating ${card.style.taunt}.`,
  };
}

export function templatePersona(card) {
  return `${card.name} — ${card.label}. ${card.traits[0][0].toUpperCase()}${card.traits[0].slice(1)}; ` +
    `${card.traits[1]}.`;
}

export function buildRecapPrompt(record) {
  const [a, b] = record.fighters;
  const winner = record.fighters[record.result?.winner ?? 0];
  const loser = record.fighters[1 - (record.result?.winner ?? 0)];
  return {
    system: "You write a two-sentence post-match recap for a fictional wrestling video game. " +
      "Use only the facts given: the finish, the winner, the big moments counted below. " +
      "Plain ringside voice, no hype words, no emojis. Reply with the recap only.",
    user: `${winner.id} beat ${loser.id} by ${record.result?.method ?? "decision"} after ` +
      `${Math.round(record.lengthTicks / 60)} seconds at ${record.venue}. ` +
      `${a.id}: ${a.stats.landed} landed, ${a.stats.signatures} signatures, ${a.stats.env} environment uses, ${a.stats.taunts} taunts. ` +
      `${b.id}: ${b.stats.landed} landed, ${b.stats.signatures} signatures, ${b.stats.env} environment uses, ${b.stats.taunts} taunts.`,
  };
}

export function templateRecap(record) {
  const winner = record.fighters[record.result?.winner ?? 0];
  const loser = record.fighters[1 - (record.result?.winner ?? 0)];
  if (!winner || !loser) return "The bout ended without a recorded finish.";
  const spots = winner.stats.signatures + winner.stats.env + loser.stats.signatures + loser.stats.env;
  return `${winner.id} beat ${loser.id} by ${record.result?.method ?? "decision"} in ` +
    `${Math.round(record.lengthTicks / 60)} seconds at ${record.venue}. ` +
    (spots > 2 ? `The furniture and the signatures both got involved — ${spots} big spots in all.`
               : `A straight-ahead fight: ${winner.stats.landed} landed shots for the winner, ${loser.stats.landed} for ${loser.id}.`);
}
