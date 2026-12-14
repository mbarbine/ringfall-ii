// tools/live.mjs
// Public, read-only production check. Never use the live ladder for test matches.
import assert from "node:assert/strict";
import {setTimeout as sleep} from "node:timers/promises";
import {readFile} from "node:fs/promises";
import {createMatch,currentRules} from "../src/simulation.js";
import {resumeAt} from "../src/turning-point.js";
import {fighters,venues} from "../src/league.js";
import {formats} from "../src/show.js";
import {strategies} from "../src/trials.js";
import {freshnessGrace} from "../edge/health.js";

const origin = "https://frwf2.ja1.io";
const {version}=JSON.parse(await readFile(new URL("../package.json",import.meta.url),"utf8"));
async function get(path) {
  const r=await fetch(new URL(path,origin),{cache:"no-store",signal:AbortSignal.timeout(12000)});
  assert.equal(r.status,200,path+" returned HTTP "+r.status);
  assert.equal(new URL(r.url).origin,origin);
  if(path.startsWith("/api/"))assert.match(r.headers.get("cache-control")??"",/no-store/);
  return r;
}
function verifyShowCard(card,name) {
  assert.ok(card,name+" has not been booked");
  // Exact public fields keep private outcomes and measured sequences off air.
  assert.deepEqual(Object.keys(card).sort(),
    ["ids","venue","format","seed","rules","difficulty","strategy","start","end"].sort(),name+" public fields");
  assert.ok(Array.isArray(card.ids) && card.ids.length===2 && card.ids[0]!==card.ids[1] &&
    card.ids.every(id=>typeof id==="string" && Object.hasOwn(fighters,id)),name+" wrestlers");
  assert.ok(Object.hasOwn(venues,card.venue),name+" venue");
  assert.ok(formats.includes(card.format),name+" format");
  assert.ok(Number.isInteger(card.seed) && card.seed>=0 && card.seed<=0xffffffff,name+" seed");
  assert.equal(card.rules,currentRules,name+" rules");
  assert.equal(card.difficulty,"hard",name+" difficulty");
  assert.ok(strategies.includes(card.strategy),name+" strategy");
  assert.ok(Number.isSafeInteger(card.start) && card.start>=0 &&
    Number.isSafeInteger(card.end) && card.end>card.start,name+" schedule");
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
  const trial=lab.latest.trial;
  assert.equal(trial?.schema,1,"Fight Lab trial schema");
  assert.equal(trial.scope,"spectator-cpu");
  assert.ok(["retain","promote","rollback"].includes(trial.decision),"Fight Lab policy decision");
  for(const key of ["incumbent","challenger","selected"])
    assert.ok(strategies.includes(trial[key]),"Fight Lab "+key+" strategy");
  for(const gate of ["complete","training","holdouts","quality"]) {
    assert.equal(typeof trial.gates?.[gate],"boolean","Fight Lab "+gate+" gate");
    if(trial.decision==="promote")assert.equal(trial.gates[gate],true,"Promotion requires "+gate);
  }
  assert.equal(trial.selected,trial.decision==="promote"?trial.challenger:
    trial.decision==="rollback"?"classic":trial.incumbent,"Fight Lab selected policy");
  const rotation=6*60*60*1000;
  assert.ok(Number.isSafeInteger(lab.latest.at) && lab.latest.at>=0 && lab.latest.at%rotation===0,
    "Fight Lab UTC rotation slot");
  assert.equal(lab.nextAt,lab.latest.at+rotation,"Fight Lab next six-hour rotation");
  assert.ok(lab.latest.at<=Date.now()+60000 && Date.now()-lab.latest.at<=rotation+freshnessGrace,
    "Fight Lab latest evaluation is stale or from the future");
  assert.equal(lab.health?.status,"ready","Fight Lab scheduler is not healthy");
  assert.ok(Number.isSafeInteger(lab.health.nextAttemptAt),"Fight Lab has no scheduled wake-up");
  if(lab.match?.point) {
    const m=createMatch(lab.match);
    resumeAt(m,lab.match.point);
    assert.ok(m.players[0].stamina>=18);
    console.log("Verified takeover",m.options.ids,m.options.venue,m.tick,lab.match.point.hp);
  }
  console.log("Fight Lab rotation",lab.latest.at,"seed",lab.match?.seed,"flagged",lab.latest.flagged.length,
    "policy",trial.decision,trial.selected);
  const show=await (await get("/api/show")).json();
  assert.equal(show.rules,currentRules);
  assert.ok(Number.isSafeInteger(show.now) && show.now>=0,"Broadcast time");
  verifyShowCard(show.current,"Current broadcast");
  verifyShowCard(show.next,"Next broadcast");
  assert.ok(show.current.start<=show.now && show.now<show.current.end,"Broadcast is on air");
  assert.equal(show.current.end,show.next.start,"Broadcast cards are continuous");
  assert.equal(show.health?.status,"ready","Broadcast booking is degraded");
  assert.ok(Number.isSafeInteger(show.health.nextAttemptAt),"Broadcast has no scheduled wake-up");
  console.log("Verified broadcast",show.current.seed,show.next.seed,show.current.strategy);
  const ladder=await (await get("/api/ladder")).json();
  assert.ok(Array.isArray(ladder.rows)&&ladder.rows.length<=10);
  const roster=await (await get("/api/wrestlers")).json();
  assert.ok(Array.isArray(roster.items));
  console.log("Verified match desk, shared show, policy, bundle, ladder and catalog at",origin);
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
