// Exercise the public HTTP and WebSocket entry points of an isolated local Worker.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
// A client with explicit Origin support is required to exercise browser-origin validation.
const { WebSocket } = await import("ws");
const port = Number(process.env.FRWF_EDGE_PORT || 8791),
  origin = "http://127.0.0.1:" + port;
const child = spawn(
  process.execPath,
  [
    fileURLToPath(
      new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url),
    ),
    "dev",
    "--local",
    "--ip",
    "127.0.0.1",
    "--port",
    String(port),
  ],
  {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  },
);
let output = "";
child.stdout.on("data", (d) => (output = (output + d).slice(-5000)));
child.stderr.on("data", (d) => (output = (output + d).slice(-5000)));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (body, site = origin) =>
  fetch(origin + "/api/rooms", {
    method: "POST",
    headers: { origin: site, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const rooms = [];
async function connect(url) {
  const s = new WebSocket(url, { origin });
  rooms.push(s);
  const messages = [];
  s.on("message", (d) => messages.push(JSON.parse(d)));
  await once(s, "open");
  return {
    s,
    messages,
    async read(pred) {
      for (let i = 0; i < 200; i++) {
        const v = messages.find(pred);
        if (v) return v;
        await wait(25);
      }
      throw Error("Room message timeout");
    },
  };
}
try {
  let running = false;
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) break;
    try {
      if ((await fetch(origin + "/")).ok) {
        running = true;
        break;
      }
    } catch {}
    await wait(200);
  }
  if (!running) throw Error("Worker startup failed. " + output);
  const card = { ids: ["chad", "dale"], venue: "dome" };
  assert.equal((await post(card, "https://other.invalid")).status, 403);
  assert.equal((await post({ ...card, ids: ["unknown", "dale"] })).status, 400);
  const r = await post(card);
  assert.equal(r.status, 201);
  const { code, host } = await r.json();
  const url = origin.replace("http:", "ws:") + "/api/rooms/" + code;
  const a = await connect(url + "?host=" + host),
    b = await connect(url);
  const start = await a.read((e) => e.type === "start");
  assert.deepEqual(start.match.options.ids, card.ids);
  assert.equal((await a.read((e) => e.type === "seat")).slot, 0);
  assert.equal((await b.read((e) => e.type === "seat")).slot, 1);
  const startX = start.match.players[0].x;
  a.s.send(JSON.stringify({ seq: 1, x: 1, run: true }));
  const frame = await b.read(
    (e) => e.type === "frame" && e.match.players[0].x > startX + 0.3,
  );
  assert.ok(frame.match.tick > 0);
  a.s.close();
  const final = await b.read(
    (e) => e.type === "frame" && e.match.phase === "result",
  );
  assert.equal(final.match.result.winner, 1);
  assert.equal(final.match.result.method, "Forfeit");
  console.log(
    "Two-client Worker room passed setup, movement replication, origin checks and forfeit.",
  );
} finally {
  for (const s of rooms) s.terminate();
  child.kill("SIGTERM");
}
