// tools/live.mjs
// Public, read-only production check. Never use the live ladder for test matches.
import assert from "node:assert/strict";
import {setTimeout as sleep} from "node:timers/promises";
import {readFile} from "node:fs/promises";
import {createMatch,currentRules} from "../src/simulation.js";
import {resumeAt} from "../src/turning-point.js";

const origin = "https://frwf2.ja1.io";
const {version}=JSON.parse(await readFile(new URL("../package.json",import.meta.url),"utf8"));
async function get(path) {
  const r=await fetch(new URL(path,origin),{cache:"no-store",signal:AbortSignal.timeout(12000)});
  assert.equal(r.status,200,path+" returned HTTP "+r.status);
  assert.equal(new URL(r.url).origin,origin);
  if(path.startsWith("/api/"))assert.match(r.headers.get("cache-control")??"",/no-store/);
  return r;
}
async function verify(){
  const release=await (await get("/api/release")).json();
  console.log("Worker release",release);
  assert.equal(release.version,version);
  assert.equal(release.rules,currentRules);
  assert.ok(release.workerVersion && release.builtAt);
  const html=await (await get("/?mode=training&drill=switch")).text();
  assert.match(html,/id="watch-switch"/);
  const bundle=html.match(/<script[^>]*\bsrc="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(bundle,"Missing compiled game bundle");
  assert.match((await get(bundle)).headers.get("content-type")??"",/javascript/);
  const lab=await (await get("/api/fight-lab")).json();
  assert.equal(lab.rules,currentRules);
  assert.equal(lab.latest?.count,8);
  assert.ok(lab.match || lab.latest.flagged.length===8);
  if(lab.match?.point) {
    const m=createMatch(lab.match);
    resumeAt(m,lab.match.point);
    assert.ok(m.players[0].stamina>=18);
    console.log("Verified takeover",m.options.ids,m.options.venue,m.tick,lab.match.point.hp);
  }
  console.log("Fight Lab rotation",lab.latest.at,"seed",lab.match?.seed,"flagged",lab.latest.flagged.length);
  const ladder=await (await get("/api/ladder")).json();
  assert.ok(Array.isArray(ladder.rows)&&ladder.rows.length<=10);
  const roster=await (await get("/api/wrestlers")).json();
  assert.ok(Array.isArray(roster.items));
  console.log("Verified match desk, bundle, ladder and catalog at",origin);
}
const attempts=process.argv.includes("--rollout")?15:1;
for(let i=1;i<=attempts;i++){
  try{await verify();break;}
  catch(error){
    if(i===attempts)throw error;
    console.warn(error.message);
    await sleep(15000);
  }
}
