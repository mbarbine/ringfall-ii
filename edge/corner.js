import { lessons } from "../src/corner.js";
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
    const cacheKey = "v1/" + key,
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
        const result = await this.ai.run(
          "@cf/meta/llama-3.1-8b-instruct-fast",
          {
            messages: [
              {
                role: "system",
                content:
                  "You are the ringside corner coach in the fictional controller-based game FRWF Ringfall II. Give the player a brisk two-sentence coaching note for the next round. Use only the game buttons and rules supplied below. Mention the relevant button by its exact name. No real-world fighting instruction, invented controls, headings or quotation marks.",
              },
              {
                role: "user",
                content: lesson.title + ". Game rule: " + lesson.tip,
              },
            ],
            max_tokens: 100,
            temperature: 0.35,
          },
        );
        const text = result?.response?.trim();
        if (text && text.length <= 650)
          note = { lesson: key, source: "Workers AI", text };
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
