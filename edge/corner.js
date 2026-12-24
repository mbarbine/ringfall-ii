import { lessons } from "../src/corner.js";
import { optionalAiRun } from "./optional-ai.js";
const cues = {
  switch:["Watch for rear control.","Wait for the pivot.","A reversal spends stamina."],
  pressure:["Press once per beat.","Watch the pressure build.","Let go between beats."],
  iron:["Read the meter.","Every successful escape drains pressure.","Survive the sixth beat."],
  combos: [
    "Listen for the first hit before continuing.",
    "Keep the same opponent in front of you.",
    "Give each button a distinct press.",
  ],
  defense: [
    "Watch the wind-up.",
    "Face your opponent.",
    "Leave time to recover your stamina.",
  ],
  throws: [
    "Secure the grip first.",
    "Choose the throw before you commit.",
    "Stay near the landing.",
  ],
  rope: [
    "Start at center ring.",
    "Watch for the rope reaction.",
    "Give yourself room for the return.",
  ],
  brawl: [
    "Watch the beat indicator.",
    "Each successful press needs its own beat.",
    "Save your comeback timing for the count.",
  ],
  strike: [
    "Close the gap first.",
    "Wait for the recovery.",
    "Choose which side to strike from.",
  ],
  corner: [
    "Wait for the turnbuckle impact.",
    "A missed rush leaves you open.",
    "Be ready to cover the landing.",
  ],
};
const DAY = 86400000;
// One object coalesces concurrent inference and reuses each lesson across players.
export class CornerCoach {
  constructor(ctx, env) {
    this.storage = ctx.storage;
    this.ai = env.AI;
    this.pending = new Map();
  }
  async fetch(request) {
    const key = new URL(request.url).searchParams.get("lesson");
    if (!Object.hasOwn(lessons, key))
      return Response.json({ error: "Unknown lesson" }, { status: 400 });
    const cacheKey = "v2/" + key,
      prior = await this.storage.get(cacheKey);
    if (prior?.until > Date.now()) return this.response(prior.note);
    let requestNote = this.pending.get(key);
    if (!requestNote) {
      requestNote = this.generate(key, cacheKey).finally(() =>
        this.pending.delete(key),
      );
      this.pending.set(key, requestNote);
    }
    return this.response(await requestNote);
  }
  response(note) {
    return Response.json(note, {
      headers: {
        "Cache-Control":
          note.source === "Workers AI"
            ? "public, max-age=3600"
            : "public, max-age=60",
      },
    });
  }
  async generate(key, cacheKey) {
    const lesson = lessons[key];
    let note = { lesson: key, source: "Playbook", text: lesson.tip };
    try {
      if (this.ai) {
        const result = await optionalAiRun(this.ai,
          "@cf/meta/llama-3.1-8b-instruct-fast",
          {
            messages: [
              {
                role: "system",
                content:
                  "You select an instructional cue for a fictional video game. Given the game rule and three approved cues, pick the cue that best helps someone repeat this drill. Reply with only the digit 1, 2 or 3.",
              },
              {
                role: "user",
                content:
                  lesson.title +
                  "\n" +
                  lesson.tip +
                  "\n" +
                  cues[key].map((cue, i) => i + 1 + ". " + cue).join("\n"),
              },
            ],
            temperature: 0,
            max_tokens: 8,
          },
        );
        const choice = /^\s*([123])[.)]?\s*$/.exec(result?.response ?? "");
        if (choice)
          note = {
            lesson: key,
            source: "Workers AI",
            text: cues[key][Number(choice[1]) - 1] + " " + lesson.tip,
          };
      }
    } catch {
      /* Authored coaching stays available when inference is unavailable. */
    }
    await this.storage.put(cacheKey, {
      until: Date.now() + (note.source === "Workers AI" ? 7 * DAY : 60000),
      note,
    });
    return note;
  }
}
