// Staged native controls with real current-rules receipts and fitted GLTF
// actors. These samples do not claim a device, browser paint or full route.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {ACTIONS,canCover,createMatch,currentRules,step,stepMountPractice} from "../src/simulation.js";
import {localCombatCommand} from "../src/local-combat-context.js";
import {rushRoute} from "../src/breakneck.js";
import {legalLocalSenton} from "../src/mat-exchange.js";
import {venues} from "../src/league.js";
import {kineticPolicy} from "../src/kinetic-recovery.js";
import {equipmentPolicy} from "../src/held-combat.js";
import {meshPolicy} from "../src/climb.js";
import {gripPolicy} from "../src/grip-policy.js";
import {guardPolicy} from "../src/guard-response.js";
import {ringsidePolicy} from "../src/ringside-kit.js";
import {groundStrikePolicy} from "../src/ground-strikes.js";
import {liveLockFault} from "../src/hold-stability.js";
import {mountedFrame} from "../src/mounted-action.js";
import {tracedPlayer} from "./helpers/combat-trace-fixture.js";
import art from "../src/data/visuals.json" with {type:"json"};

const sources=new Map();
async function rig(id){
  const path=art.fighters[id].model;
  if(!sources.has(path)){
    const file=await readFile(new URL("../public"+path,import.meta.url));
    const bytes=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength);
    sources.set(path,(await new GLTFLoader().parseAsync(bytes,"")).scene);
  }
  return buildActor(id,sources.get(path));
}
const terminal=new Set(["started","rejected","expired","canceled"]);
const controls=ACTIONS.filter(act=>!["punch","kick"].includes(act));
function opening(venue,ids,seat,act){
  const m=createMatch({ids,venue,mode:"singles",rules:currentRules,seed:17,closeStart:true,
    equipmentPolicy,traversal:meshPolicy,kineticPolicy,gripPolicy,guardPolicy,
    groundStrikes:groundStrikePolicy,ringside:ringsidePolicy,holdCorner:true,
    spacing:"footwork-v3",directRoutes:"ring-v2",strikeFalls:true});
  const f=m.players[seat],v=venues[venue];
  // Isolate legal contextual starting conditions. No changes after tick 0.
  if(act==="action")f.hype=85;
  if(act==="corner"&&v.ring)Object.assign(f,{x:v.x-.45,z:v.z-.45});
  if(act==="prop"){
    const o=m.objects.find(o=>o.kind==="chair");
    Object.assign(f,{x:o.x-.35,z:o.z,outside:o.outside,angle:Math.PI/2});
  }
  return m;
}
function route(actors,venue,seat,act){
  const ids=actors.map(a=>a.id),m=opening(venue,ids,seat,act),f=m.players[seat];
  const replay=opening(venue,ids,seat,act),label=[venue,ids,seat,act].join(" / ");
  const j=tracedPlayer(m,seat,undefined,(game,packet)=>{
    // The local host translates the physical Corner button at a ring post
    // into an inward Action. Feed the recorder the delivered command.
    const physical=packet[seat];
    const delivered=localCombatCommand(game,f,game.players[1-seat],physical,venues[venue],
      rushRoute,canCover,legalLocalSenton);
    j.input.noteTranslation(physical,delivered);
    packet[seat]=delivered;
    step(replay,structuredClone(packet));step(game,packet);
  });
  poseCard(actors,m);
  const events=[];
  for(let t=0;t<360&&m.phase==="live";t++){
    const serial=m.serial;
    const cmd=t===0?{act}:f.mode==="perched"&&f.age===24?{act:"action"}:{};
    j.advance(cmd);
    assert.equal(liveLockFault(m.lock,m.players,m.tick),null,label);
    const fresh=m.events.filter(e=>e.n>serial&&e.attacker===seat&&e.outcome);
    events.push(...fresh);
    if(fresh.length||f.age<=2||m.tick%6===0){
      poseCard(actors,m);j.submit(actors);
    }
    if(m.tick>30&&f.mode==="ready"&&!m.lock&&!m.pin&&!f.pendingPresses?.length)break;
  }
  assert.deepEqual(m,replay,label+" observer and fitting preserve exact state");
  assert.ok(m.phase==="result"||f.mode==="ready",label+" returned control");
  const report=j.trace.report(),row=report.rows[0],audit=j.audit.report();
  assert.equal(report.invalid,0,label);assert.equal(audit.invalid,0,label);
  const receipts=f.inputReceipts.filter(r=>r.pressId===row.pressId&&terminal.has(r.status));
  assert.equal(receipts.length,1,label+" has one terminal disposition");
  const [r]=receipts;
  assert.equal(row.decision.status,r.status,label);
  if(act==="corner"){
    const ring=!!venues[venue].ring;
    assert.equal(row.input.act,"corner",label);
    assert.equal(row.input.dispatched.act,ring?"action":"corner",label);
    assert.equal(r.status,ring?"started":"rejected",label);
    if(ring)assert.equal(row.start.mode,"perched",label);
  }
  if(r.status==="started"){
    assert.equal(row.start.instance,r.actionInstance,label);
    assert.equal(row.start.tick,r.tick,label);
    assert.equal(row.start.move,r.move??null,label);
    if(Number.isInteger(row.start.target))assert.equal(row.start.target,1-seat,label);
    assert.ok(row.end,label+" exact transition or match result");
    assert.ok(row.presentation?.frames>=2,label+" sampled own action at least twice");
    assert.ok(row.presentation?.motionM>.001,label+" measured moving limbs relative to the pelvis");
    if(["headbutt","smack","kung"].includes(act)){
      assert.equal(events.length,1,label);
      assert.equal(row.results.length,1,label);
      assert.equal(row.results[0].n,events[0].n,label);
      assert.equal(row.results[0].pose?.tick,events[0].t,label);
      assert.ok(Math.abs(row.results[0].hpLoss-events[0].loss)<.011,label);
    }
  }else{
    assert.equal(r.status,"rejected",label);
    assert.ok(row.decision.reason,label);
    assert.equal(row.start,undefined,label);assert.equal(row.presentation,undefined,label);
  }
  return {act,status:r.status,move:r.move??null,reason:r.reason??null,frames:row.presentation?.frames??0,
    elapsed:m.tick,contacts:row.results.length};
}

for(const [source,other] of [["holly_claw","dale"],["chelsea","wrecking_ball"],["wrecking_ball","chelsea"]])
test(source+" against "+other+" exercises the remaining native controls in both seats and all venues",async t=>{
  const actor=await rig(source),partner=await rig(other),rows=[];
  try{
    for(const venue of Object.keys(venues))for(const seat of [0,1]){
      const actors=seat?[partner,actor]:[actor,partner];
      for(const act of controls)rows.push({seat,venue,...route(actors,venue,seat,act)});
    }
    assert.equal(rows.length,controls.length*Object.keys(venues).length*2);
    assert.deepEqual(new Set(rows.filter(r=>r.status==="started").map(r=>r.act)),new Set(controls));
    t.diagnostic(JSON.stringify({source,other,seed:17,staged:true,rows}));
  }finally{actor.release();partner.release();}
});

function mounted(seat,free){
  const m=createMatch({ids:["chad","dale"],mode:free?"training":"singles",
    drill:free?"mat":undefined,rules:currentRules,seed:705,venue:"dome"});
  Object.assign(m.players[seat],{x:0,z:-1.35,angle:0,stamina:100,mode:"ready",age:0});
  Object.assign(m.players[1-seat],{x:0,z:.55,angle:0,mode:"down",duration:300,age:30,
    landed:true,wake:null,matSafeUntil:0,stamina:100,hp:100});
  return m;
}
for(const seat of [0,1])for(const free of [false,true])
test("seat "+seat+" "+(free?"open mat":"scripted mount")+" assigns each distinct contact to its own press",async()=>{
  const m=mounted(seat,free),f=m.players[seat],actors=await Promise.all(m.options.ids.map(rig));
  const j=tracedPlayer(m,seat,undefined,free?stepMountPractice:step);
  const blows=free?["punch","kick","smack","slam","headbutt"]:["punch","kick","punch"];
  function advance(command={}){
    assert.ok(m.tick<260,"finite mount horizon");
    const pressId=j.advance(command);
    poseCard(actors,m);j.submit(actors);
    return pressId;
  }
  try{
    const parent=advance(free?{act:"jump"}:{act:"punch",guard:true});
    assert.equal(f.action,"mount");
    const ids=[];
    if(free)while(!f.matPlay.landed)advance();
    for(const act of blows){
      const id=advance({act});ids.push(id);
      if(!free)continue;
      while(f.matPlay.freeStrike)advance();
      assert.equal(mountedFrame(f)?.pressId,id);
      const bad={...f,inputReceipts:f.inputReceipts.map(r=>r.pressId===id?{...r,tick:r.tick+1}:r)};
      assert.equal(mountedFrame(bad),undefined,"a pending or future beat cannot borrow this pose");
      while(f.age<=f.matPlay.freeReady)advance();
    }
    if(free){
      advance({act:"grapple"});advance({act:"grapple"});advance({act:"dodge"});
    }else while(f.mode==="mat")advance();
    assert.equal(f.mode,"ready");
    const report=j.trace.report(),audit=j.audit.report();
    const start=report.rows.find(r=>r.pressId===parent).start;
    const hits=m.events.filter(e=>e.mat&&e.move?.startsWith("mat_")&&e.attacker===seat&&e.outcome);
    assert.equal(hits.length,ids.length);
    assert.equal(report.invalid,0);assert.equal(audit.invalid,0);
    for(const [i,id] of ids.entries()){
      const row=report.rows.find(r=>r.pressId===id),actual=hits[i],result=row.results[0];
      assert.equal(row.start.instance,start.instance);
      assert.equal(row.start.mounted,true);assert.equal(row.start.move,actual.move);
      assert.equal(row.start.tick,actual.t);assert.equal(row.window.tick,actual.t);
      assert.equal(row.results.length,1);assert.equal(result.n,actual.n);
      assert.equal(result.pose?.tick,actual.t);
      assert.ok(Number.isFinite(result.pose.geometry?.jointGapM));
      assert.ok(Math.abs(result.hpLoss-result.loss)<.011);
      assert.equal(row.end.reason,"beat-complete");
      assert.ok(row.recovery.tick>actual.t&&row.end.tick>row.recovery.tick);
      assert.equal(audit.rows.find(r=>r.pressId===id).kind,"mounted");
      assert.ok(row.presentation.frames>=2&&row.presentation.motionM>.001);
    }
    if(free){
      assert.deepEqual(report.rows.slice(-3).map(r=>r.decision.effect),["Mat hold","Hold released","Dismounted"]);
      assert.ok(report.rows.slice(-3).every(r=>!r.presentation&&!r.start));
    }
  }finally{for(const actor of actors)actor.release();}
});
