// edge/persona-forge.js
// Workers AI persona cards and match recaps for the AI combat pass, in
// the Corner Coach pattern: inference is coalesced and cached in
// Durable Object storage, output is strictly validated, and the
// authored template (src/persona-forge.js) serves whenever inference
// is unavailable or off-shape. Generated text is presentation only.
import { personaCard, buildPersonaPrompt, templatePersona,
  buildRecapPrompt, templateRecap } from "../src/persona-forge.js";

const DAY = 86400000;
const MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";
const validText = (text) =>
  typeof text === "string" && text.length >= 30 && text.length <= 600 &&
  !/https?:\/\//.test(text);

async function generate(env, prompt, fallback) {
  try {
    if (env?.AI) {
      const result = await env.AI.run(MODEL, {
        messages: [
          { role: "system", content: prompt.system },
          { role: "user", content: prompt.user },
        ],
        temperature: .4,
        max_tokens: 140,
      });
      const text = (result?.response ?? "").trim();
      if (validText(text)) return { text, source: "Workers AI" };
    }
  } catch { /* authored text stays available when inference is not */ }
  return { text: fallback, source: "Playbook" };
}

async function cached(env, storage, key, make) {
  const prior = await storage.get(key);
  if (prior?.until > Date.now()) return prior.note;
  const note = await make();
  await storage.put(key, {
    until: Date.now() + (note.source === "Workers AI" ? 7 * DAY : 60000),
    note,
  });
  return note;
}

export async function forgePersona(env, storage, id) {
  const card = personaCard(id);
  if (!card) return null;
  const note = await cached(env, storage, "persona/" + id, () =>
    generate(env, buildPersonaPrompt(card), templatePersona(card)));
  return { ...note, card };
}

export async function forgeRecap(env, storage, record, stamp) {
  if (!record) return null;
  const note = await cached(env, storage, "recap/" + stamp, () =>
    generate(env, buildRecapPrompt(record), templateRecap(record)));
  return { ...note, stamp };
}
