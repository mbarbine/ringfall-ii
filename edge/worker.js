// Each private two-player invite has one fixed-step simulation authority.
import { createMatch, step, cleanInput, HZ } from "../src/simulation.js";
import { fighters, venues } from "../src/league.js";
const reply = (data, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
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
        body: JSON.stringify({ host, venue: card.venue, ids: card.ids }),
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
        venue: card.venue,
        seed: crypto.getRandomValues(new Uint32Array(1))[0],
      });
      this.broadcast({ type: "start", match: this.match });
      this.tickTimer = setInterval(() => {
        step(this.match, this.inputs);
        this.inputs.forEach((i) => {
          i.act = null;
        });
        if (this.match.tick % 4 === 0 || this.match.phase === "result")
          this.broadcast({ type: "frame", match: this.match });
        if (this.match.phase === "result") this.finish();
      }, 1000 / HZ);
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
  finish() {
    clearInterval(this.tickTimer);
    this.closed = true;
    this.ctx.storage.delete("card");
  }
  leave(slot) {
    if (!this.clients.delete(slot)) return;
    if (this.match && !this.closed) {
      this.match.phase = "result";
      this.match.result = {
        winner: 1 - slot,
        method: "Forfeit",
        tick: this.match.tick,
      };
      this.broadcast({ type: "frame", match: this.match });
      this.finish();
    }
  }
}
