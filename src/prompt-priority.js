// src/prompt-priority.js
// One actionable prompt at a time. Every surface that can ask the
// player for an input classifies its candidate into exactly one of
// these classes; the arbiter keeps the highest-priority eligible one
// and drops the rest, so two prompts never compete for the same eyes
// in the same moment.
//
// Priority, highest first:
//   defense  — an urgent defensive window is closing (counter, slip,
//              kick-out, parry catch). Its countdown and its button
//              travel together inside the one candidate.
//   queued   — an action the player already committed is being
//              reported back (queued follow-up, booked landing).
//   move     — an eligible move is being offered (strike, grapple,
//              cover, climb). A candidate is only eligible when the
//              named action would actually happen — a Climb candidate
//              in the band where Action exits instead is ineligible
//              and must be marked eligible:false by its producer.
//   recovery — status narration ("Recovering", "Watch the landing").
//              It never displaces an actionable prompt.
//
// Ties keep the earliest candidate, so producers control precedence
// inside a class by ordering.
export const PROMPT_PRIORITY = ["defense", "queued", "move", "recovery"];

export function choosePrompt(candidates) {
  let best = null, bestRank = Infinity;
  for (const candidate of candidates ?? []) {
    if (!candidate || candidate.eligible === false || !candidate.text) continue;
    const rank = PROMPT_PRIORITY.indexOf(candidate.kind);
    if (rank < 0 || rank >= bestRank) continue;
    best = candidate;
    bestRank = rank;
  }
  return best;
}
