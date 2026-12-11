// Each private two-player invite has one fixed-step simulation authority.
import pkg from "../package.json" with { type: "json" };
import {
  createMatch,
  step,
  cleanInput,
  currentRules,
  HZ,
} from "../src/simulation.js";
export { CornerCoach } from "./corner.js";
import { lessons } from "../src/corner.js";
export { WrestlerRegistry } from "./creators.js";
import { design } from "../src/creations.js";
import { packFrame } from "../src/broadcast.js";
import { fighters, venues } from "../src/league.js";
const reply = (data, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/release") {
      if (request.method !== "GET")
        return reply({ error: "GET required" }, 405);
      return reply({
        game: "Front Royal Wrestling Federation · Ringfall II",
        version: pkg.version,
        rules: currentRules,
        workerVersion: env.CF_VERSION_METADATA?.id ?? null,
        builtAt: env.CF_VERSION_METADATA?.timestamp ?? null,
      });
    }
    if (url.pathname === "/api/corner") {
      if (request.method !== "GET")
        return reply({ error: "GET required" }, 405);
      if (!Object.hasOwn(lessons, url.searchParams.get("lesson")))
        return reply({ error: "Unknown lesson" }, 400);
      return env.CORNER.get(env.CORNER.idFromName("federation-corner")).fetch(
        request,
      );
    }
    if (url.pathname === "/api/wrestlers") {
      if (request.method === "POST") {
        if (request.headers.get("origin") !== url.origin)
          return reply({ error: "Use the game origin" }, 403);
        if (!request.headers.get("content-type")?.includes("application/json"))
          return reply({ error: "JSON required" }, 415);
        const reader = request.body?.getReader();
        if (!reader) return reply({ error: "Design required" }, 400);
        const chunks = [];
        let size = 0;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 2048) {
            await reader.cancel();
            return reply({ error: "Design too large" }, 413);
          }
          chunks.push(value);
        }
        request = new Request(request, { body: new Blob(chunks) });
      }
      return env.WRESTLERS.get(
        env.WRESTLERS.idFromName("public-catalog"),
      ).fetch(request);
    }
    if (url.pathname === "/api/rooms" && request.method === "POST") {
      if (request.headers.get("origin") !== url.origin)
        return reply({ error: "Use the game origin" }, 403);
      const code = crypto.randomUUID(),
        host = crypto.randomUUID();
      let card;
      try {
        card = await request.json();
      } catch {
        return reply({ error: "Invalid match card" }, 400);
      }
      if (
        !Array.isArray(card?.ids) ||
        card.ids.length !== 2 ||
        card.ids.some((id) => !Object.hasOwn(fighters, id)) ||
        !Object.hasOwn(venues, card.venue)
      )
        return reply({ error: "Unknown wrestler or venue" }, 400);
      const room = env.RING.get(env.RING.idFromName(code));
      const created = await room.fetch("https://room/setup", {
        method: "POST",
        body: JSON.stringify({
          host,
          venue: card.venue,
          ids: card.ids,
          format: card.format,
          designs: card.ids.map((id, i) => {
            const d = design(card.designs?.[i]);
            return d?.base === id ? d : null;
          }),
        }),
      });
      return created.ok
        ? reply({ code, host }, 201)
        : reply({ error: "Room unavailable" }, 503);
    }
    const match = url.pathname.match(/^\/api\/rooms\/([0-9a-f-]{36})$/);
    if (match) {
      if (request.headers.get("origin") !== url.origin)
        return reply({ error: "Use the game origin" }, 403);
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket")
        return reply({ error: "WebSocket required" }, 426);
      return env.RING.get(env.RING.idFromName(match[1])).fetch(request);
    }
    if (url.pathname.startsWith("/api/"))
      return reply({ error: "Unknown route" }, 404);
    return env.ASSETS.fetch(request);
  },
};
export class RingRoom {
  constructor(ctx) {
    this.ctx = ctx;
    this.clients = new Map();
    this.compact = new Set();
    this.sentEvent = 0;
    this.inputs = [{}, {}];
    this.tickTimer = null;
    this.closed = false;
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/setup" && request.method === "POST") {
      const card = await request.json();
      await this.ctx.storage.put("card", {
        ...card,
        expires: Date.now() + 15 * 60_000,
      });
      await this.ctx.storage.setAlarm(Date.now() + 15 * 60_000);
      return reply({ ready: true });
    }
    const card = await this.ctx.storage.get("card");
    if (!card || this.closed || Date.now() > card.expires)
      return reply({ error: "Invite expired" }, 410);
    const token = url.searchParams.get("host"),
      slot = token === card.host ? 0 : 1;
    if (token && slot !== 0) return reply({ error: "Invalid host" }, 403);
    if (this.clients.has(slot)) return reply({ error: "Seat occupied" }, 409);
    const pair = new WebSocketPair(),
      peer = pair[1];
    peer.accept();
    this.clients.set(slot, peer);
    if (url.searchParams.get("v") === "2") this.compact.add(slot);
    peer.send(JSON.stringify({ type: "seat", slot }));
    let last = -1,
      windowAt = Date.now(),
      messages = 0;
    peer.addEventListener("message", (e) => {
      if (typeof e.data !== "string" || e.data.length > 300) return;
      if (Date.now() - windowAt >= 1000) {
        messages = 0;
        windowAt = Date.now();
      }
      if (++messages > 90) return;
      let value;
      try {
        value = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!Number.isSafeInteger(value?.seq) || value.seq <= last) return;
      last = value.seq;
      const clean = cleanInput(value);
      this.inputs[slot] = { ...clean, act: clean.act ?? this.inputs[slot].act };
    });
    const leave = () => this.leave(slot);
    peer.addEventListener("close", leave);
    peer.addEventListener("error", leave);
    if (this.clients.size === 2) {
      this.match = createMatch({
        mode: "online",
        ids: card.ids,
        format: card.format,
        designs: card.designs,
        venue: card.venue,
        seed: crypto.getRandomValues(new Uint32Array(1))[0],
      });
      this.broadcast({ type: "start", match: this.match });
      await this.ctx.storage.setAlarm(Date.now() + 5 * 60_000);
      let last = Date.now(),
        credit = 0;
      this.tickTimer = setInterval(() => {
        const now = Date.now();
        credit = Math.min(12, credit + ((now - last) * HZ) / 1000);
        last = now;
        while (credit >= 1 && this.match.phase === "live") {
          credit--;
          step(this.match, this.inputs);
          this.inputs.forEach((i) => {
            i.act = null;
          });
          if (this.match.tick % 4 === 0 || this.match.phase === "result")
            this.sendFrame();
        }
        if (this.match.phase === "result") this.finish();
      }, 1000 / 30);
    }
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  broadcast(data) {
    const message = JSON.stringify(data);
    for (const peer of this.clients.values()) {
      try {
        peer.send(message);
      } catch {
        /* Close event releases the seat. */
      }
    }
  }
  sendFrame() {
    let full, compact;
    for (const [slot, peer] of this.clients) {
      const packet = this.compact.has(slot)
        ? (compact ??= JSON.stringify({
            type: "sample",
            frame: packFrame(
              this.match,
              this.sentEvent,
              this.sentObjects,
              this.sentMarks,
            ),
          }))
        : (full ??= JSON.stringify({ type: "frame", match: this.match }));
      try {
        peer.send(packet);
      } catch {}
    }
    this.sentEvent = this.match.serial;
    this.sentObjects = this.match.objects;
    this.sentMarks = this.match.marks;
  }
  async alarm() {
    this.finish();
  }
  finish() {
    clearInterval(this.tickTimer);
    this.closed = true;
    for (const peer of this.clients.values()) {
      try {
        peer.close(1000, "Ring closed");
      } catch {}
    }
    this.ctx.waitUntil(
      Promise.all([
        this.ctx.storage.delete("card"),
        this.ctx.storage.deleteAlarm(),
      ]),
    );
  }
  leave(slot) {
    if (!this.clients.delete(slot)) return;
    this.compact.delete(slot);
    if (this.match && !this.closed) {
      this.match.phase = "result";
      this.match.result = {
        winner: 1 - slot,
        method: "Forfeit",
        tick: this.match.tick,
      };
      this.sendFrame();
      this.finish();
    }
  }
}
