// Exercise the public HTTP and WebSocket entry points of an isolated local Worker.
import { currentRules } from "../src/simulation.js";
import {adrenalineDefaults} from "../src/adrenaline.js";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
// A client with explicit Origin support is required to exercise browser-origin validation.
const { WebSocket } = await import("ws");
const port = Number(process.env.FRWF_EDGE_PORT || 8791),
  origin = "http://127.0.0.1:" + port;
// Catalog quotas, room leases and ratings belong to this run alone.
const persistence = await mkdtemp(join(tmpdir(), "frwf-rooms-"));
const child = spawn(
  process.execPath,
  [
    fileURLToPath(
      new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url),
    ),
    "dev",
    "--env",
    "local",
    "--local",
    "--persist-to", persistence,
    "--ip",
    "127.0.0.1",
    "--port",
    String(port),
    // Let the OS allocate the inspector socket without scanning host interfaces.
    "--inspector-port",
    "0",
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
    headers: { origin: site, "Content-Type": "application/json", "x-ringfall-rules":String(currentRules) },
    body: JSON.stringify(body),
  });
const rooms = [];
const heartbeats=[];
async function connect(url) {
  const negotiated=new URL(url);
  negotiated.searchParams.set("rules",String(currentRules));
  const s = new WebSocket(negotiated, { origin });
  rooms.push(s);
  const messages = [];
  s.on("message", (d) => messages.push(JSON.parse(d)));
  await once(s, "open");
  return {
    s,
    messages,
    async read(pred, timeout=5000) {
      for (let i = 0; i < timeout/25; i++) {
        const v = messages.find(pred);
        if (v) return v;
        await wait(25);
      }
      const recent=messages.slice(-4).map(m=>({type:m.type,tick:m.frame?.t??m.match?.tick,
        result:m.frame?.result?.method??m.match?.result?.method,waiting:m.waiting}));
      throw Error("Room message timeout after "+timeout+" ms; recent="+JSON.stringify(recent)+"; Worker="+output.slice(-1500));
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
  const release = await fetch(origin + "/api/release");
  assert.equal(release.headers.get("cache-control"), "no-store");
  const metadata = await release.json();
  assert.equal(metadata.rules, currentRules);
  assert.match(metadata.version, /^\d+\.\d+\.\d+$/);
  assert.equal(
    (await fetch(origin + "/api/release", { method: "POST" })).status,
    405,
  );
  const report=()=>fetch(origin+"/api/fight-lab").then(r=>r.json());
  assert.equal((await fetch(origin+"/api/fight-lab",{method:"POST"})).status,405);
  let feature=await report();
  for(let n=0;n<35 && !feature.latest;n++){await wait(400);feature=await report();}
  assert.equal(feature.rules,currentRules);
  assert.equal(feature.latest?.count,8);
  assert.ok(feature.match || feature.latest.flagged.length===8);
  assert.equal(feature.latest.trial.scope,"spectator-cpu");
  assert.equal(feature.latest.trial.pairs.length,8);
  console.log("Fight Lab rotation",feature.latest.at,feature.match?.seed);
  assert.equal((await fetch(origin+"/api/show",{method:"POST"})).status,405);
  const broadcast=()=>fetch(origin+"/api/show").then(r=>r.json());
  let show=await broadcast();
  for(let n=0;n<35 && !show.current;n++){await wait(400);show=await broadcast();}
  assert.equal(show.rules,currentRules);
  assert.ok(show.current && show.next,"The channel books current and next without browser compute");
  assert.equal(show.current.end,show.next.start);
  assert.ok(show.current.start<=show.now && show.current.end>show.now);
  assert.ok(!Object.hasOwn(show.current,"winner") && !Object.hasOwn(show.current,"finish"));
  assert.deepEqual((await broadcast()).current,show.current,"Viewers share the same booked seed");
  console.log("Continuous channel",show.current.seed,show.next.seed,show.current.strategy);
  const data = {
    name: "House Test",
    base: "chad",
    motion: "sonny",
    build: "flyer",
    color: "#113355",
    trim: "#ccaa77",
  };
  const publish = (body) =>
    fetch(origin + "/api/wrestlers", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal((await publish({ ...data, build: "unbounded" })).status, 400);
  const published = await publish(data);
  assert.ok(
    [200, 201].includes(published.status),
    "creation status " + published.status,
  );
  const shared = await published.json();
  assert.equal(
    (await (await fetch(origin + "/api/wrestlers?id=" + shared.id)).json())
      .name,
    data.name,
  );
  assert.ok(
    (await (await fetch(origin + "/api/wrestlers")).json()).items.some(
      (c) => c.id === shared.id,
    ),
  );
  assert.equal((await (await publish(data)).json()).id, shared.id);
  const owner=crypto.randomUUID(),rivalKey=crypto.randomUUID();
  const custom={...data,owner,name:"Test "+owner.slice(0,10)};
  const firstDesign=await publish(custom);
  assert.equal(firstDesign.status,201);
  const created=await firstDesign.json();
  assert.ok(!("owner" in created));
  const path=origin+"/api/wrestlers";
  const search=()=>fetch(path+"?q="+encodeURIComponent(custom.name.toUpperCase())).then(r=>r.json());
  assert.deepEqual((await search()).items,[created]);
  assert.equal((await publish({...custom,owner:rivalKey})).status,200);
  const operation=(action,key=owner)=>publish({action,owner:key,id:created.id});
  assert.equal((await operation("withdraw",rivalKey)).status,403);
  assert.equal((await operation("report",rivalKey)).status,200);
  assert.equal((await operation("withdraw")).status,200);
  assert.deepEqual((await search()).items,[]);
  assert.equal((await fetch(path+"?id="+created.id)).status,404);
  assert.equal((await publish(custom)).status,409);
  assert.equal((await operation("restore")).status,200);
  assert.deepEqual((await search()).items,[created]);
  const card = {
    ids: ["chad", "dale"],
    venue: "dome",
    format: "best-of-three",
    designs: [shared, null],
    adrenaline:{...adrenalineDefaults,durationSeconds:12,fatigueThreshold:80},
  };
  assert.equal((await post(card, "https://other.invalid")).status, 403);
  assert.equal((await post({ ...card, ids: ["unknown", "dale"] })).status, 400);
  const r = await post(card);
  assert.equal(r.status, 201);
  const { code, host } = await r.json();
  const url = origin.replace("http:", "ws:") + "/api/rooms/" + code;
  const a = await connect(url + "?v=2&host=" + host),
    b = await connect(url);
  const start = await a.read((e) => e.type === "start");
  assert.deepEqual(start.match.options.ids, card.ids);
  assert.equal(start.match.options.format, card.format);
  assert.deepEqual(start.match.options.adrenaline,card.adrenaline);
  assert.deepEqual(start.match.adrenaline,{used:false});
  assert.equal(start.match.players[0].design.name, data.name);
  assert.equal(start.match.players[0].stats.speed, 75);
  const compact = await a.read((m) => m.type === "sample");
  assert.ok(compact.frame.t > 0 && compact.frame.p.length === 2);
  assert.deepEqual(compact.frame.adrenaline,{used:false});
  assert.equal((await a.read((e) => e.type === "seat")).slot, 0);
  assert.equal((await b.read((e) => e.type === "seat")).slot, 1);
  const startX = start.match.players[0].x;
  a.s.send(JSON.stringify({ seq: 1, x: 1, run: true }));
  const frame = await b.read(
    (e) => e.type === "frame" && e.match.players[0].x > startX + 0.3,
  );
  assert.ok(frame.match.tick > 0);
  const observed = (predicate) =>
    b.read((packet) => packet.type === "frame" && predicate(packet.match));
  await observed((m) => Math.abs(m.players[0].x - m.players[1].x) < 1.2);
  a.s.send(JSON.stringify({ seq: 2, act: "grapple" }));
  await observed((m) => m.players[1].mode === "held");
  a.s.send(JSON.stringify({ seq: 3, act: "corner", x: 1, z: -1 }));
  await observed((m) => m.players[1].mode === "cornered");
  a.s.send(JSON.stringify({ seq: 4, act: "punch" }));
  await observed(
    (m) =>
      m.players[0].mode === "rush" &&
      m.players[0].duration - m.players[0].age <= 21,
  );
  b.s.send(JSON.stringify({ seq: 1, act: "dodge" }));
  const miss = await observed((m) =>
    m.events.some((e) => e.type === "pad-crash"),
  );
  assert.equal(miss.match.players[1].hp, 100);
  const compactMiss = await a.read(
    (e) =>
      e.type === "sample" && e.frame.e.some((ev) => ev.type === "pad-crash"),
  );
  assert.ok(compactMiss.frame.t > 0);
  a.s.close();
  const final = await b.read(
    (e) => e.type === "frame" && e.match.phase === "result",
  );
  assert.equal(final.match.result.winner, 1);
  assert.equal(final.match.result.method, "Forfeit");
  const fresh = await (
    await post({ ...card, venue: "backstage", format: "brawl" })
  ).json();
  const nextURL = origin.replace("http:", "ws:") + "/api/rooms/" + fresh.code;
  const carrier = await connect(nextURL + "?v=2&host=" + fresh.host),
    defender = await connect(nextURL);
  await carrier.read((p) => p.type === "start");
  const sees = (pred) =>
    defender.read((p) => p.type === "frame" && pred(p.match));
  let carrierSeq=0,held={};
  const send = (_seq, input) => {
    held={...input,act:null};
    carrier.s.send(JSON.stringify({seq:++carrierSeq,...input}));
  };
  // A carry is steered for longer than the held-input lease. Real clients
  // refresh held state without repeating an action edge every 250ms.
  heartbeats.push(setInterval(()=>{
    if(carrier.s.readyState===WebSocket.OPEN)
      carrier.s.send(JSON.stringify({seq:++carrierSeq,...held}));
  },250));
  send(1, { x: 1, run: true });
  await sees((m) => Math.abs(m.players[0].x - m.players[1].x) < 1.18);
  send(2, { act: "grapple" });
  await sees((m) => m.players[0].mode === "grip");
  send(3, { act: "prop" });
  const hoisted = await sees((m) => m.players[1].mode === "carried");
  const p = hoisted.match.players[0],
    dx = -p.x,
    dz = -3.6 - p.z,
    rng = Math.hypot(dx, dz);
  send(4, { x: dx / rng, z: dz / rng });
  await sees((m) => {
    const f = m.players[0];
    return (
      f.mode === "carrier" &&
      f.age > 18 &&
      Math.hypot(
        f.x + 1.36 * Math.sin(f.angle),
        f.z + 1.36 * Math.cos(f.angle) + 3.6,
      ) < 0.78
    );
  });
  send(5, { act: "punch" });
  const fracture = await carrier.read(p => p.type === "sample" && p.frame.broken &&
    p.frame.e.some(e => e.type === "break" && e.prop === "table"));
  const full = await sees(m => m.table.broken && m.marks?.length > 0);
  const impact = await carrier.read(
    p => p.type === "sample" && p.frame.broken && p.frame.marks?.length > 0,
  );
  const at = fracture.frame.e.find(e => e.type === "break" && e.prop === "table").t;
  assert.equal(at, full.match.table.brokeAt);
  assert.equal(at, impact.frame.brokeAt);
  assert.ok(at < impact.frame.marks[0].t);
  assert.deepEqual(impact.frame.marks,full.match.marks);
  assert.equal(full.match.events.filter(e => e.prop === "table").length,1);
  carrier.s.close();
  await defender.read((p) => p.type === "frame" && p.match.phase === "result");
  const endpoint=origin.replace("http:", "ws:")+"/api/rooms/";
  const iron = await (await post({...card,format:"ironman-5"})).json();
  const redCorner = await connect(endpoint + iron.code + "?v=3&host=" + iron.host);
  const blueCorner = await connect(endpoint + iron.code + "?v=3");
  for (const player of [redCorner,blueCorner]) {
    const {match} = await player.read(e=>e.type === "start");
    assert.equal(match.limit,18000);
    assert.equal(match.options.format,"ironman-5");
    assert.deepEqual(match.score,[0,0]);
  }
  redCorner.s.close(1000);
  const early = await blueCorner.read(e=>e.type === "sample" && e.frame.result);
  assert.equal(early.frame.result.method,"Forfeit");
  assert.equal(early.frame.result.winner,1);
  blueCorner.s.close(1000);
  const tag=await (await post({...card,mode:"tag",ids:["chad","dale","mondo","sonny"]})).json();
  const team=[];
  for(let i=0;i<4;i++)team.push(await connect(endpoint+tag.code+"?v=3"+(i?"":"&host="+tag.host)));
  for(const [i,player] of team.entries()){
    assert.equal((await player.read(e=>e.type==="seat")).slot,i);
    const {match}=await player.read(e=>e.type==="start");
    assert.equal(match.options.mode,"tag");
    assert.deepEqual(match.options.adrenaline,card.adrenaline);
  }
  const guestSeat=await team[2].read(e=>e.type==="seat");
  assert.equal((await team[1].read(e=>e.type==="sample")).frame.p.length,4);
  team[2].s.close(4001,"Connection dropped");
  await team[0].read(e=>e.type==="connection"&&e.waiting===1);
  const heldTick=team[0].messages.filter(m=>m.type==="sample").at(-1).frame.t;
  await wait(250);
  assert.equal(team[0].messages.filter(m=>m.type==="sample").at(-1).frame.t,heldTick);
  const back=await connect(endpoint+tag.code+"?v=3&resume="+guestSeat.ticket);
  assert.equal((await back.read(e=>e.type==="seat")).slot,2);
  const resumed=await back.read(e=>e.type==="start");
  assert.ok(resumed.resumed);
  assert.deepEqual(resumed.match.options.adrenaline,card.adrenaline);
  await back.read(e=>e.type==="sample"&&e.frame.t>heldTick);
  back.s.send(JSON.stringify({type:"leave"}));
  for(const client of [team[0],team[1],team[3]]){
    const final=await client.read(e=>e.type==="sample"&&e.frame.result);
    assert.equal(final.frame.result.team,1);
    assert.equal(final.frame.result.method,"Forfeit");
  }
  const query=async(token,action="join")=>{
    const res=await fetch(origin+"/api/ladder",{method:"POST",headers:{origin,"content-type":"application/json",
      "x-ringfall-rules":String(currentRules)},body:JSON.stringify({id:"chad",action,token})});
    assert.equal(res.status,200);
    return res.json();
  };
  const red=crypto.randomUUID(),blue=crypto.randomUUID();
  assert.ok((await query(red)).queued);
  const blueSlot=await query(blue),redSlot=await query(red);
  assert.equal(redSlot.code,blueSlot.code);assert.notEqual(redSlot.host,blueSlot.host);
  const one=await connect(endpoint+redSlot.code+"?v=3&host="+redSlot.host);
  const two=await connect(endpoint+blueSlot.code+"?v=3&host="+blueSlot.host);
  const rankedStart=await one.read(e=>e.type==="start");
  assert.equal(rankedStart.match.options.format,"standard");
  assert.deepEqual(rankedStart.match.options.adrenaline,adrenalineDefaults);
  assert.equal((await two.read(e=>e.type==="seat")).slot,1);
  one.s.send(JSON.stringify({type:"result",winner:1}));
  two.s.send(JSON.stringify({type:"leave"}));
  assert.deepEqual((await one.read(e=>e.type==="rank")).ratings,[1012,988]);
  const sheet=await query(red,"profile");
  assert.equal(sheet.wins,1);assert.equal(sheet.played,1);
  assert.equal((await query(blue,"profile")).rating,988);
  const leaders=await (await fetch(origin+"/api/ladder")).json();
  assert.ok(!JSON.stringify(leaders).includes(red));
  // Keep time on the actual Worker. A duplicate vote must never restart a room.
  const sprint=await (await post({...card,format:"sprint"})).json();
  const first=await connect(endpoint+sprint.code+"?v=3&host="+sprint.host);
  const second=await connect(endpoint+sprint.code+"?v=3");
  await first.read(e=>e.type==="start");
  first.s.send(JSON.stringify({seq:30,guard:true}));
  const bell=await first.read(e=>e.type==="sample"&&e.frame.result,Number(process.env.FRWF_SPRINT_TIMEOUT_MS)||95000);
  assert.equal(bell.frame.t,3600);
  first.s.send(JSON.stringify({type:"rematch"}));
  first.s.send(JSON.stringify({type:"rematch"}));
  await second.read(e=>e.type==="votes"&&e.count===1);
  assert.equal(second.messages.filter(e=>e.type==="start").length,1);
  first.messages.length=0;
  second.s.send(JSON.stringify({type:"rematch"}));
  const reopened=await first.read(e=>e.type==="start");
  assert.equal(reopened.match.tick,0);
  assert.deepEqual(reopened.match.options.adrenaline,card.adrenaline);
  assert.deepEqual(reopened.match.adrenaline,{used:false});
  // A rematch shares the original socket. The same seat's delayed seq 1
  // must not move the wrestler after seq 30 from the previous round.
  first.s.send(JSON.stringify({seq:1,x:1,run:true}));
  const still=await first.read(e=>e.type==="sample"&&e.frame.t>=24);
  const rematchX=reopened.match.players[0].x;
  const rematchOpening=first.messages.filter(e=>e.type==="sample"&&e.frame.t<=still.frame.t);
  assert.ok(rematchOpening.length>=2);
  for(const {frame} of rematchOpening)assert.ok(Math.abs(frame.p[0][0]-rematchX)<.01,"A stale packet moved the rematch seat");
  first.s.send(JSON.stringify({seq:31,x:1,run:true}));
  await first.read(e=>e.type==="sample"&&e.frame.t>still.frame.t&&e.frame.p[0][0]>rematchX+.25);
  console.log("Sprint, unanimous rematch, stale packet rejection and fresh movement passed.");
  console.log("Four seats, resume, team forfeit and server-owned ratings passed.");
  console.log(
    "Two mixed-protocol rooms passed movement, corner escape, a steered carry through the backstage table, shared surface damage, origin checks and forfeit.",
  );
} finally {
  for(const timer of heartbeats)clearInterval(timer);
  for (const s of rooms) s.terminate();
  if (child.exitCode === null && child.signalCode === null) {
    const closed = once(child, "close");
    child.kill("SIGTERM");
    await closed;
  }
  await rm(persistence, {recursive:true, force:true, maxRetries:3});
}
