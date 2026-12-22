// tests/rig-contact.test.js
// Measure the fitted skeletons with the same inputs and pose order as the arena.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Line3, PerspectiveCamera, Ray, Scene, Vector3 } from "three";
import { poseCard } from "../src/ensemble.js";
import { ImpactFX } from "../src/ringside.js";
import { Highlight, packFrame, readFrame, sampleFrame } from "../src/broadcast.js";
import { tableGap, tableSize } from "../src/table.js";
import { throwTicks } from "../src/movebook.js";
import { fitOfficial, officialPose, followOfficial } from "../src/official.js";
import { clearance, replayFrame, liftFrame, pinFrame, countView } from "../src/framing.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { buildActor, pose } from "../src/actors.js";
import { strikeContact } from "../src/contact.js";
import art from "../src/data/visuals.json" with { type: "json" };
import { moves, roster, moveAt } from "../src/league.js";
import { contactZone } from "../src/impact.js";
import { signaturePhase, throwStage } from "../src/performance.js";
import { createMatch, step } from "../src/simulation.js";

async function rig(id, creation = null) {
  const bytes = await readFile(new URL("../public" + art.fighters[id].model, import.meta.url));
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const { scene } = await new GLTFLoader().parseAsync(data, "");
  return buildActor(id, scene, { creation });
}

const position = (bone) => bone.getWorldPosition(new Vector3());

function hook(actor, opponent, x, guard, range = 1.1, stride = 1, angle = Math.PI / 2) {
  const m = createMatch({ ids: [actor.id, opponent.id] });
  actor.rules=opponent.rules=m.version;
  const [a, b] = m.players;
  a.x = -(b.x = Math.sin(angle) * range * 0.5);
  a.z = -(b.z = Math.cos(angle) * range * 0.5);
  a.angle = angle;
  b.angle = angle + Math.PI;
  const label = [actor.id, opponent.id, x, guard, range, stride].join(" / ");
  for (let tick = 0; tick < 20; tick++) {
    step(m, [tick === 0 ? { act: "punch", x } : {}, { guard }]);
    if (m.tick % stride && !a.hit) continue;
    pose(actor, a, m.tick, b);
    pose(opponent, b, m.tick, a);
    strikeContact(actor, a, opponent, b);
    if (!a.hit) continue;
    assert.equal(m.events.at(-1).type, guard ? "block" : "punch");
    assert.equal(m.tick, 9, label);
    assert.equal(a.action, x > 0 ? "right_hook" : "left_hook", label);
    for (const foot of actor.contacts)
      assert.ok(Math.abs(position(foot.leg.tip).y - foot.ankle.y) < 0.006, label);
    const arm = actor.contacts[x > 0 ? 1 : 0].arm;
    const wrist = position(arm.tip);
    const target = guard
      ? opponent.bones[x > 0 ? "leftHand" : "rightHand"]
      : opponent.bones.head;
    assert.ok(wrist.distanceTo(position(arm.upper)) <= arm.first + arm.second + 1e-5);
    const heads = position(actor.bones.head).distanceTo(position(opponent.bones.head));
    assert.ok(heads > 0.23, label + " head clearance " + heads);
    const gap = wrist.distanceTo(position(target));
    assert.ok(gap > (guard ? 0.065 : 0.14), label + " penetrates target");
    return gap;
  }
  assert.fail("No contact for " + actor.id);
}

function walk(actor, stride, height, slide) {
  const f = createMatch({ ids: [actor.id, "dale"] }).players[0];
  Object.assign(f, { angle: 0, x: 0, speed: 2.4 });
  const marks = [null, null];
  for (let tick = 0; tick <= 120; tick += stride) {
    f.distance = f.z = tick * 0.04;
    pose(actor, f, tick);
    for (const [i, foot] of actor.contacts.entries()) {
      if (tick < 30 || foot.phase >= 0.53) {
        marks[i] = null;
        continue;
      }
      const ankle = position(foot.leg.tip);
      marks[i] ??= ankle;
      height.push(Math.abs(ankle.y - foot.ankle.y));
      slide.push(ankle.distanceTo(marks[i]));
    }
  }
}

function report(name, samples) {
  assert.ok(samples.length && samples.every(Number.isFinite));
  samples.sort((a, b) => a - b);
  const p95 = samples[Math.ceil(samples.length * 0.95) - 1];
  const mm = (v) => Math.round(v * 1000);
  console.log(name, samples.length, "samples, p95", mm(p95), "mm, max", mm(samples.at(-1)), "mm");
  return { p95, max: samples.at(-1) };
}

test("roster footwork and both hooks against the shortest and tallest rigs", async () => {
  const sorted = roster.toSorted((a, b) => a.physics.standingHeightM - b.physics.standingHeightM);
  const opponents = [await rig(sorted[0].id), await rig(sorted.at(-1).id)];
  const clean = [], guard = [], height = [], slide = [];
  for (const { id } of roster) {
    const actor = await rig(id);
    const face = actor.surfaces[0];
    const { athleteSurface, color, position:vertices } = face.mesh.geometry.attributes;
    const eyes = [0,0];
    for (let j=0;j<vertices.count;j++) {
      if (athleteSurface.getX(j) < 1.5) continue;
      eyes[+(vertices.getX(j)>0)]++;
      assert.equal(color.getX(j),1);
      assert.equal(color.getY(j),1);
      assert.equal(color.getZ(j),1);
    }
    assert.deepEqual(eyes,[561,561],id);
    const injured = createMatch({ids:[id,"dale"]}).players[0];
    injured.wear = [.75,.41];
    pose(actor,injured,12,null,true);
    assert.deepEqual(face.wear.value.toArray(),injured.wear);
    pose(actor,injured,13,null,false);
    assert.deepEqual(face.wear.value.toArray(),[0,0]);
    for (const stepSize of [1, 2, 3]) walk(actor, stepSize, height, slide);
    for (const opponent of opponents) {
      for (const side of [-1, 1]) {
        clean.push(hook(actor, opponent, side, false));
        guard.push(hook(actor, opponent, side, true));
      }
    }
    actor.release();
  }
  for (const opponent of opponents) opponent.release();
  const head = report("Wrist to head joint", clean);
  const block = report("Wrist to facing guard wrist", guard);
  const lift = report("Support ankle height error", height);
  const drift = report("Support ankle travel", slide);
  assert.equal(clean.length, roster.length * 4);
  assert.equal(guard.length, clean.length);
  assert.ok(head.p95 < 0.20 && head.max < 0.23);
  assert.ok(block.p95 < 0.11 && block.max < 0.13);
  assert.ok(lift.max < 0.002 && drift.max < 0.002);
  assert.ok(slide.length > 4000);
});

test("custom builds keep the facing hand through a rotated, sparsely sampled step", async () => {
  const build = (motion) => ({ build: "powerhouse", motion, color: "#41203a", trim: "#eadf44" });
  const small = await rig("chelsea", build("wrecking_ball"));
  const tall = await rig("atlas", build("vex"));
  for (const [actor, opponent] of [[small, tall], [tall, small]]) {
    for (const x of [-1, 1]) {
      for (const angle of [0, -2.3]) {
        assert.ok(hook(actor, opponent, x, false, 1.1, 3, angle) < 0.25);
        assert.ok(hook(actor, opponent, x, true, 1.1, 2, angle) < 0.14);
      }
    }
  }
  small.release();
  tall.release();
});

test("all signature pairs and carried releases sample the same pose clock", () => {
  for (const { id } of roster) {
    const action = "signature_" + id;
    for (const fromCarry of [false, true]) {
      for (const age of [0, 6, 25, 48, 60, 61]) {
        const u = Math.min(1, age / 60);
        const expected = signaturePhase(action, fromCarry ? 0.46 + 0.54 * u : u);
        assert.equal(throwStage({ action, age, duration: 60, fromCarry }), expected);
      }
    }
  }
});

test("a complete autonomous card keeps rigid links, sustained pins and room frames in sync", async () => {
  const ids = ["beer_bandit_bill", "atlas"];
  const options = { ids, seed: 17, difficulty: "hard", rules: 6 };
  const actors = await Promise.all(ids.map(id => rig(id)));
  const m = createMatch(options), unattended = createMatch(options);
  let snapshot = createMatch(options), previous = [], serial = 0;
  const clock = [], gaps = [], hips = [], heads = [], strides = [];
  while (!m.result && m.tick < 10800) {
    step(m);
    step(unattended);
    poseCard(actors, m);
    if (m.tick % 4 === 0 || m.result) {
      const packet = JSON.parse(JSON.stringify(packFrame(m, serial)));
      serial = m.serial;
      const next = readFrame(snapshot, packet);
      const between = sampleFrame(snapshot,next,(snapshot.tick+next.tick)/2);
      for (const [i,p] of m.players.entries()) {
        for (const key of ["x","z","mode","age","hp","duration","target"])
          assert.equal(next.players[i][key],p[key]);
        assert.equal(next.players[i].pressSide ?? null,p.pressSide ?? null);
        assert.ok(Number.isFinite(between.players[i].angle));
      }
      if (snapshot.pin?.path && next.pin?.path)
        assert.equal(between.pin.entry,(snapshot.pin.entry+next.pin.entry)/2);
      clock.push(...packet.e.map(e=>e.type));
      snapshot=next;
    }
    const now = [];
    for (const [i,actor] of actors.entries()) {
      const f=m.players[i], p=actor.bones, partner=actors[1-i];
      const row = [p.pelvis,p.head,p.leftFoot,p.rightFoot].map(position);
      if (previous[i]) {
        const delta = row.map((point,j)=>point.distanceTo(previous[i].row[j]));
        hips.push(delta[0]);
        heads.push(delta[1]);
        if (f.mode==="ready" && previous[i].mode==="ready") strides.push(...delta.slice(2));
      }
      now.push({row,mode:f.mode});
      for (const {leg,arm} of actor.contacts) {
        for (const chain of [leg,arm]) {
          const [a,b,c]=[chain.upper,chain.lower,chain.tip].map(position);
          assert.ok(Math.abs(a.distanceTo(b)-chain.first)<1e-5);
          assert.ok(Math.abs(b.distanceTo(c)-chain.second)<1e-5);
        }
      }
      if (f.mode==="cover" && m.pin?.age>0) {
        const j=f.pressSide===1?0:1;
        gaps.push(position(actor.contacts[j].arm.tip).distanceTo(position(partner.contacts[j].leg.lower)));
        assert.ok(position(actor.contacts[1-j].arm.tip).y<.11);
        assert.ok(row[1].y>.28 && row[1].y<.8);
      }
    }
    previous=now;
  }
  assert.ok(m.result);
  assert.deepEqual(m, unattended);
  assert.deepEqual(m.result, snapshot.result);
  for (const key of ["throw","press","cover","escape","block","punch","kick","reversal","near-fall"])
    assert.ok(clock.includes(key), key);
  assert.ok(gaps.length >= 180 && report("Hand to hooked knee", gaps).max < .145);
  assert.ok(report("Hip motion per tick",hips).max<.30);
  assert.ok(report("Head motion per tick",heads).max<.40);
  assert.ok(report("Foot motion per walking tick",strides).max<.25);
  for (const actor of actors) actor.release();
});

test("the backstage pickup maintains a grip without driving the head through the spine", async () => {
  const ids=["chad","dale"];
  const actors=await Promise.all(ids.map(id=>rig(id)));
  const m=createMatch({ids,venue:"backstage"});
  m.players[0].x=-.5;
  m.players[1].x=.5;
  const [receiver,carrier]=actors;
  const camera=new PerspectiveCamera(34,0.81,.05,100), target=new Vector3();
  let samples=0, retreat=0;
  const last=position(receiver.bones.pelvis);
  for(let i=0;i<=120;i++) {
    if(i) step(m,[{}, i===1?{act:"grapple"}:i===13?{act:"prop"}:i===51?{act:"punch"}:{}]);
    poseCard(actors,m);
    const pelvis=position(receiver.bones.pelvis);
    if (i>0) assert.ok(last.distanceTo(pelvis)<.32, "pickup or release jumped at "+i);
    last.copy(pelvis);
    replayFrame(actors,target,camera.position,camera.aspect,-.35,0);
    camera.lookAt(target);
    retreat=clearance(camera,actors,1/60,retreat,true);
    camera.updateMatrixWorld(true);
    for (const a of actors) for (const part of ["head","pelvis","leftFoot","rightFoot"]) {
      const v=position(a.bones[part]).project(camera);
      assert.ok(Math.abs(v.x)<.9 && v.y>-.64 && v.y<.84,"HUD overlap at "+i);
    }
    const f=m.players[0];
    if (f.mode!=="thrown" || throwStage(f)<.53 || throwStage(f)>.68) continue;
    const head=position(carrier.bones.head);
    const line=new Line3(pelvis,position(receiver.bones.chest));
    assert.ok(line.closestPointToPoint(head,true,new Vector3()).distanceTo(head)>.29);
    for(const [j,c] of carrier.contacts.entries()) {
      const leg=receiver.contacts[1-j].leg;
      const grip=position(leg.upper).lerp(position(leg.lower),.33);
      assert.ok(position(c.arm.tip).distanceTo(grip)<.15);
    }
    samples++;
  }
  assert.ok(samples>=10);
  assert.ok(m.events.some(e=>e.type==="throw"));
  for(const actor of actors) actor.release();
});

test("the Cyclone back kick extends toward the opponent, even with the torso turned away", async()=>{
  const ids=["dale","chad"];
  const actors=await Promise.all(ids.map(id=>rig(id)));
  const m=createMatch({ids});
  const [a,b]=m.players;
  Object.assign(a,{mode:"attack",angle:0,x:0,z:0,target:1,kicks:1,action:"spinning_back_kick",duration:53});
  Object.assign(b,{angle:Math.PI,x:0,z:1.12});
  let reach=0;
  for (let t=0;t<53;t++) {
    m.tick=a.age=t;
    poseCard(actors,m);
    const chain=actors[0].contacts[1].leg;
    const boot=position(chain.tip),hip=position(chain.upper);
    if(t>=14 && t<=18) reach=Math.max(reach,boot.z-hip.z);
    if (t>=11 && t<27) assert.ok(boot.z>hip.z-.08,"backwards kick at "+t);
  }
  assert.ok(reach>.68);
  for(const actor of actors) actor.release();
});

test("trip and both drag directions load below standing height, land and flow into a pinfall", async () => {
  const ids = ["chad","dale"], actors = await Promise.all(ids.map(id=>rig(id)));
  for (const x of [-1,0,1]) {
    const m = createMatch({rules:25,ids});
    const [a,b] = m.players;
    a.x = -.5;
    b.x = .5;
    // A late fall still has to land and complete all three counts.
    const start = m.tick = 1800;
    b.hp = 43;
    let turn, lowest = 2, lift = 0, clearance = 2, prior, maxDelta = 0;
    while (!m.result && m.tick-start < 400) {
      const cmd = m.tick===start ? {act:"grapple"} : m.tick-start===21 ? {act:"action",guard:true,x}
        : b.mode==="down" ? {act:"action"} : {};
      step(m,[cmd,{}]);
      poseCard(actors,m);
      const [owner,receiver] = actors;
      const hip = position(receiver.bones.pelvis);
      if (prior) maxDelta = Math.max(maxDelta,prior.distanceTo(hip));
      prior = hip;
      if (b.mode !== "thrown") continue;
      assert.equal(a.action,x?"arm_drag":"takedown");
      const line = new Line3(hip,position(receiver.bones.head));
      const head = position(owner.bones.head);
      clearance = Math.min(clearance,line.closestPointToPoint(head,true,new Vector3()).distanceTo(head));
      for (const c of receiver.contacts)
        assert.ok(position(c.leg.tip).y >= c.ankle.y - .01, "floor penetration "+m.tick);
      lowest = Math.min(lowest,position(owner.bones.pelvis).y);
      lift = Math.max(lift,hip.y);
      turn = Math.atan2(Math.sin(b.angle - a.angle - Math.PI),Math.cos(b.angle - a.angle - Math.PI));
    }
    assert.ok(lowest<.74 && lift<1.12, JSON.stringify({lowest,lift}));
    assert.ok(clearance>.22, "head to trunk "+clearance);
    assert.ok(maxDelta<.18, "hip step "+maxDelta);
    assert.ok(x ? turn*x > 1 : Math.abs(turn)<.27);
    assert.equal(m.result?.method,"Pinfall");
    assert.equal(m.events.filter(e=>e.type==="count").length,3);
  }
  actors.forEach(a=>a.release());
});

test("live rules track both hands and boots through a whole unassisted match",async()=>{
  for (const [seed,rules] of [[87,7],[17,8],[87,8],[42,8],[42,9],[87,9],[87,10],[7,10],[17,11],[11,11]]) {
    const ids=["beer_bandit_bill","atlas"];
    const m=createMatch({seed,ids,difficulty:"hard",rules});
    const actors=await Promise.all(ids.map(id=>rig(id)));
    const travel=[[],[],[],[]], prior=[], events=new Set();
    while (!m.result && m.tick<15000) {
      step(m);
      poseCard(actors,m);
      for (const event of m.events) events.add(event.type);
      for (const [i,actor] of actors.entries()) {
        const now=["pelvis","head","leftHand","rightHand","leftFoot","rightFoot"].map(key=>position(actor.bones[key]));
        if (prior[i]) now.forEach((p,j)=>travel[j<2?j:j<4?2:3].push(p.distanceTo(prior[i][j])));
        prior[i]=now;
      }
    }
    assert.ok(m.result);
    const limits=[.27,.36,.28,.26];
    travel.forEach((a,i)=>assert.ok(report(seed+" "+["hips","head","wrist","ankle"][i],a).max<limits[i]));
    const expected=rules===9 && seed===87 ?
      ["press","throw","grip","block","reversal","takeoff","dive-hit","corner-hit","switch","signature"] :
      ["press","throw","grip","block","reversal","escape"];
    for (const type of expected) assert.ok(events.has(type),type);
    if ((seed===87 && rules===7) || (seed===42 && rules===8)) for (const type of ["switch","whip","rope"]) assert.ok(events.has(type));
    actors.forEach(a=>a.release());
  }
});

// Sample from a cold seek on the contact tick, independent of the preceding animation.
function atContact(actor, opponent, frame, x, guard, seek = true) {
  if (seek) {
    for (const rig of [actor, opponent]) {
      rig.transition.tick = -99;
      rig.lastGround = null;
    }
    poseCard([actor, opponent], frame);
  }
  const wrist = position(actor.contacts[x > 0 ? 1 : 0].arm.tip);
  const target = guard ? opponent.bones[x > 0 ? "leftHand" : "rightHand"] : opponent.bones.head;
  const clearance = position(actor.bones.head).distanceTo(position(opponent.bones.head));
  return [wrist.distanceTo(position(target)), clearance];
}

test("every ordered pairing clears both heads and agrees across local, room and highlight poses", async () => {
  const cast = () => Promise.all(roster.map(({ id }) => rig(id)));
  const [actors, opponents] = await Promise.all([cast(), cast()]);
  let minimum = Infinity, count = 0;
  for (const actor of actors) {
    for (const opponent of opponents) {
      const angle = (2 * Math.PI * ((count / 4) % 17)) / 17;
      for (const x of [-1, 1]) {
        for (const guard of [false, true]) {
          const card = { ids: [actor.id, opponent.id] };
          const m = createMatch(card);
          const [a, b] = m.players;
          b.x = Math.sin(angle) * 0.55;
          b.z = Math.cos(angle) * 0.55;
          a.x = -b.x;
          a.z = -b.z;
          a.angle = angle;
          b.angle = angle + Math.PI;
          const highlight = new Highlight();
          for (let t = 0; t < 9; t++) {
            step(m, [t ? {} : { act: "punch", x }, { guard }]);
            highlight.record(m);
          }
          const label = [actor.id, opponent.id, x, guard].join(" / ");
          assert.equal(m.events.at(-1)?.type, guard ? "block" : "punch", label);
          const room = readFrame(createMatch(card), JSON.parse(JSON.stringify(packFrame(m))));
          const measure = frame => atContact(actor, opponent, frame, x, guard);
          const [distance, clearance] = measure(m);
          assert.ok(clearance > 0.26, label + " heads " + clearance);
          assert.ok(distance < (guard ? 0.13 : 0.23), label + " contact " + distance);
          for (const sample of [room, highlight.history.at(-1)]) {
            const [gap, heads] = measure(sample);
            assert.ok(Math.abs(gap - distance) < 0.001, label);
            assert.ok(Math.abs(heads - clearance) < 0.001, label);
          }
          minimum = Math.min(minimum, clearance);
          count++;
        }
      }
    }
  }
  assert.equal(count, roster.length ** 2 * 4);
  console.log(count, "exchanges, minimum head-joint separation", Math.round(minimum * 1000), "mm");
  for (const actor of [...actors, ...opponents]) actor.release();
});

function movingHook(actor, opponent, range, x, target, animate = false) {
  const m = createMatch({ ids: [actor.id, opponent.id] });
  actor.rules=opponent.rules=m.version;
  const [a, b] = m.players;
  a.x = -range / 2;
  b.x = range / 2;
  a.z = b.z = 0;
  a.angle = Math.PI / 2;
  b.angle = -Math.PI / 2;
  const pair = [actor, opponent];
  for (let t = 0; t < 20 && !a.hit; t++) {
    step(m, [t ? {} : { act: "punch", x }, target]);
    if (animate) poseCard(pair, m);
  }
  // A retreat or sidestep can evade a strike. Only scored hits should connect.
  if (!a.hit) return null;
  const label = [actor.id, opponent.id, range, x, JSON.stringify(target), m.tick].join(" / ");
  assert.equal(m.events.at(-1)?.type, target.guard ? "block" : "punch", label);
  const [gap, heads] = atContact(actor, opponent, m, x, target.guard, !animate);
  assert.ok(gap < (target.guard ? 0.13 : 0.23), label + " contact " + gap);
  assert.ok(heads > 0.24, label + " heads " + heads);
  return { gap, heads };
}

test("moving opponents stay within hook reach across the cast and at the edge of range", async () => {
  const cast = () => Promise.all(roster.map(({ id }) => rig(id)));
  const [actors, opponents] = await Promise.all([cast(), cast()]);
  const paths = [{}, { x: -1 }, { x: 1 }, { z: -1 }, { z: 1 }];
  const starts = [0.86, 1.1, 1.25, 1.4, 1.55];
  const targets = paths.flatMap(path => [{ ...path, guard: false }, { ...path, guard: true }]);
  let attempts = 0, minimum = Infinity;
  const hits = [], blocks = [];
  for (const actor of actors) for (const opponent of opponents) {
    for (const range of starts) for (const x of [-1, 1]) {
      for (const target of targets) {
        attempts++;
        const shot = movingHook(actor, opponent, range, x, target);
        if (!shot) continue;
        (target.guard ? blocks : hits).push(shot.gap);
        minimum = Math.min(minimum, shot.heads);
      }
    }
  }
  const count = hits.length + blocks.length;
  assert.equal(attempts, roster.length ** 2 * paths.length * starts.length * 4);
  assert.ok(count > attempts / 2 && count < attempts);
  report("Hooks across five paths", hits);
  report("Blocks across five paths", blocks);
  console.log(attempts, "attempts,", count, "contacts, minimum head-joint separation", Math.round(minimum * 1000), "mm");
  // Also play the shortest mirror match from the wind-up, including both lateral paths.
  const index = roster.findIndex(f => f.id === "chelsea");
  for (const target of [{ x: 1, guard: true }, { z: 1 }, { z: -1 }]) {
    assert.ok(movingHook(actors[index], opponents[index], 1.4, -1, target, true));
  }
  for (const actor of [...actors, ...opponents]) actor.release();
});

test("catch grips, mat recovery and high kicks use fitted bodies and clear the deck",async()=>{
  for (const ids of [["chad","dale"],["atlas","beer_bandit_bill"],["beer_bandit_bill","atlas"]]) {
    const actors=await Promise.all(ids.map(id=>rig(id)));
    const m=createMatch({ids}), [a,b]=m.players;
    a.x=-6.14;a.outside=true;b.x=-5.4;
    let sat=false, ready=false;
    for(let i=0;i<150;i++) {
      step(m,[i===0?{act:"grapple"}:{}, i===51?{act:"action"}:{}]);
      poseCard(actors,m);
      if(i===22){
        const ankle=position(actors[1].bones.leftFoot);
        const distances=actors[0].contacts.map(c=>position(c.arm.tip).distanceTo(ankle));
        assert.ok(Math.min(...distances)<.13 && Math.max(...distances)<.26,ids+" "+distances);
      }
      if (i>48 && b.mode==="down") {
        const height=position(actors[1].bones.pelvis).y;
        const crown=position(actors[1].bones.head).y;
        assert.ok(height>=.1 && crown>.1);
        if (height<.42 && crown>.58) sat=true;
      }
      if(i>50 && b.mode==="ready")ready=true;
    }
    assert.ok(sat && ready);
    const kick=createMatch({ids});
    kick.players[0].x=-.51;kick.players[1].x=.51;
    for(let i=0;i<45;i++){
      step(kick,[i===0?{act:"kick",z:-1}:{},{}]);
      poseCard(actors,kick);
      const c=actors[0].contacts[1];
      assert.ok(position(c.leg.tip).y>=c.ankle.y-.015,ids+" boot at "+i);
    }
    actors.forEach(a=>a.release());
  }
});

test("contact uses the striking wrist, knee or boot on the first damage frame",async()=>{
  const ids=["chad","dale"];
  const actors=await Promise.all(ids.map(id=>rig(id)));
  const [actor,opponent]=actors;
  try {
    for(const id of ["jab","chop","high_punch","low_punch","uppercut","head_bop",
      "side_kick","high_kick","low_kick","roundhouse","spinning_back_kick",
      "return_high_cross","return_sweep_kick","check_hook","corkscrew_uppercut","switch_low_kick","pendulum_high_kick","rail_cross","shovel_hook","step_kick","arc_kick","jumping_knee","flying_knee_strike"]) {
      for(const range of [1.1,1.35]) {
        const m=createMatch({ids}),[a,b]=m.players;
        const kick=moves[id].animationKey==="kick";
        a.x=-range/2; b.x=range/2;
        Object.assign(a,{mode:"attack",angle:Math.PI/2,age:0,duration:90,action:id,target:1,
          strikeKey:kick?"K":"P",chain:1,kicks:1});
        while(!a.hit && m.tick<40) {
          step(m,[{},{}]);
          poseCard(actors,m);
        }
        assert.ok(a.hit && b.hp<100,id);
        const limb=actor.contacts[actor.strikeSide<0?0:1];
        const chain=kick?limb.leg:limb.arm;
        const tip=/knee/.test(id)?chain.lower:chain.tip;
        const target=opponent.bones[({head:"head",leg:id.startsWith("inside_")?"rightShin":"leftShin",body:"chest"})[contactZone(id)]];
        const gap=position(tip).distanceTo(position(target));
        const limit=/knee/.test(id)?.24:id==="uppercut"?.22:.18;
        if(id==="spinning_back_kick"){
          // Here the ankle is behind a rigid heel. Measure the visible boot
          // against the shirt, retaining the roster-wide reach bound too.
          const contact=surfaceGap(actor,opponent,/^right(Foot|Shin)$/,tip);
          assert.ok(gap<.225 && contact>=-.065 && contact<=.015,id+" at "+range+"m surface gap "+contact);
        } else assert.ok(gap<limit,id+" at "+range+"m missed the target joint by "+gap);
        assert.ok(position(chain.upper).distanceTo(position(chain.tip))<=chain.first+chain.second+.001,id);
      }
    }
    const m=createMatch({ids}),[a,b]=m.players;
    a.x=-.875;b.x=.875;
    for(let i=0;i<50;i++) step(m,[i?{}:{act:"kick",z:-1},{}]);
    assert.equal(b.hp,100);
    assert.ok(m.events.some(e=>e.move==="high_kick" && e.outcome==="short"));
  } finally {
    actors.forEach(a=>a.release());
  }
});

test("different heights keep short and long strikes in reach without stretching a bone",async()=>{
  assert.equal(contactZone("shining_wizard_kick"),"head");
  assert.equal(contactZone("low_shin_kick"),"leg");
  // A spear is a torso collision. A wrist-to-chest metric cannot measure it.
  const close=process.env.FRWF_GEOMETRY_SWEEP==="close";
  const strikes=Object.values(moves).filter(m=>["quick","heavy"].includes(m.category) && m.id!=="spear" &&
    (!close || /high_kick|superkick|wheel_kick|heel_drop|crescent|axe|roundhouse|hook_kick/.test(m.id)));
  const distances=[];
  const sweep=close || process.env.FRWF_GEOMETRY_SWEEP==="1";
  const pairs=sweep ? roster.flatMap(a=>roster.filter(b=>b.id!==a.id).map(b=>[a.id,b.id])) :
    [["chelsea","atlas"],["atlas","chelsea"],["chad","dale"]];
  const ranges=close ? [.74] : sweep ? [1.1] : [.85,1.1,1.35,1.55,1.75];
  let completed=0;
  if(sweep)console.log("Geometry sweep at",ranges[0],"m:",pairs.length,"pairs ×",strikes.length,"strikes");
  for(const ids of pairs) {
    const actors=await Promise.all(ids.map(id=>rig(id)));
    const [actor,opponent]=actors;
    try {
      for(const move of strikes) for(const range of ranges) {
        const m=createMatch({ids}),[a,b]=m.players;
        a.x=-range/2; b.x=range/2;
        for(let i=0;i<10;i++) {
          step(m,[{},{}]);
          poseCard(actors,m);
        }
        const id=move.id, kick=move.animationKey==="kick" && id!=="rebound";
        Object.assign(a,{mode:"attack",angle:Math.PI/2,age:0,duration:90,action:id,target:1,
          strikeKey:kick?"K":"P",chain:1,kicks:1});
        while(!a.hit && m.tick<50) {
          step(m,[{},{}]);
          poseCard(actors,m);
        }
        const context=ids.join(" vs ")+" "+id+" at "+range;
        if (!a.hit) {
          assert.ok(range>1.1 && b.hp===100,context);
          continue;
        }
        const limb=actor.contacts[actor.strikeSide<0?0:1];
        const chain=kick?limb.leg:limb.arm;
        const tip=id==="headbutt"?actor.bones.head:/knee|wizard/.test(id)?chain.lower:chain.tip;
        const target=opponent.bones[({head:"head",leg:id.startsWith("inside_")?"rightShin":"leftShin",body:"chest"})[contactZone(id)]];
        const gap=position(tip).distanceTo(position(target));
        distances.push(gap);
        assert.ok(gap<(id==="headbutt"?.255:.225),context+" gap "+gap);
        if (id==="headbutt") assert.ok(gap>.18,context+" head separation "+gap);
        assert.ok(position(chain.upper).distanceTo(position(chain.tip))<=chain.first+chain.second+.001,context);
      }
    } finally {
      actors.forEach(a=>a.release());
    }
    // Report only fully checked pairs. A terminated sweep still has a usable progress log.
    completed++;
    if(sweep && (completed===1 || completed%10===0 || completed===pairs.length)){
      console.log("Geometry progress",completed,"of",pairs.length,"pairs,",distances.length,"contacts checked");
    }
  }
  if(sweep)assert.equal(distances.length,pairs.length*strikes.length);
  report(strikes.length+" strikes, "+pairs.length+" size pairings",distances);
});

test("Guard and Grab follows the opponent’s stance through head contact and separation",async()=>{
  for (const ids of [["chad","josh"],["sonny_young","josh"],["sonny","chelsea"],["wrecking_ball","john"]]) {
    const actors=await Promise.all(ids.map(id=>rig(id)));
    try {
      const m=createMatch({ids}),[a,b]=m.players;
      a.x=-.55; b.x=.55;
      let atImpact, separation;
      for(let i=0;i<35;i++) {
        step(m,[i===10?{guard:true,act:"grapple"}:{},{}]);
        poseCard(actors,m);
        const gap=position(actors[0].bones.head).distanceTo(position(actors[1].bones.head));
        assert.ok(gap>.175,ids+" heads too close at tick "+m.tick+" gap "+gap);
        const e=m.events.at(-1);
        if (e?.outcome==="hit" && e.t===m.tick) {
          assert.equal(e.move,"headbutt");
          atImpact=gap;
        }
        if(e && m.tick===e.t+8) separation=gap;
      }
      assert.ok(atImpact<.245 && separation>atImpact+.025,ids+" "+[atImpact,separation]);
    } finally {
      actors.forEach(actor=>actor.release());
    }
  }
});

test("the same press swings through air, stops on guard, or moves the defender", async () => {
  const actors = await Promise.all(["chad", "dale"].map(id => rig(id)));
  const [source, victim] = actors;
  const effects = new ImpactFX(new Scene());
  try {
    for (const [act, x, z, name, target] of [
      ["punch",-1,0,"left_hook","head"], ["punch",0,-1,"uppercut","head"],
      ["punch",0,0,"jab","chest"], ["kick",0,-1,"high_kick","head"],
      ["kick",1,0,"side_kick","chest"], ["kick",0,1,"calf_kick","leftShin"],
    ]) {
      const part = act === "kick" ? "leg" : "arm";
      const index = name === "left_hook" ? 0 : 1;
      const tip = source.contacts[index][part].tip;
      for (const result of ["hit","block","short"]) {
        const m = createMatch(), [f,p] = m.players;
        const guard = result === "block";
        f.x = -(p.x = result === "short" ? 1.2 : .55);
        const mark = victim.bones[guard && target !== "leftShin"
          ? index ? "leftHand" : "rightHand" : target];
        // A checked calf kick meets the raised shin between knee and ankle.
        const distanceToMark=point=>{
          if(!guard || target!=="leftShin")return point.distanceTo(position(mark));
          const shin=new Line3(position(mark),position(victim.bones.leftFoot));
          return point.distanceTo(shin.closestPointToPoint(point,true,new Vector3()));
        };
        let start, at, head, gap, recoil = 0, forward = 0, highest = 0, separation = 0;
        const context = name + " " + result;
        for (let i=0; i<65; i++) {
          step(m,[i === 10 ? {act,x,z} : {}, {guard}]);
          poseCard(actors,m);
          effects.draw(m,actors,true,false);
          if (i === 9) start = position(tip);
          if (i < 10) continue;
          const point = position(tip);
          if (f.action) assert.equal(f.action,name);
          forward = Math.max(forward,point.x-start.x);
          highest = Math.max(highest,point.y);
          if (f.hit && !at) {
            at = m.tick;
            gap = distanceToMark(point);
            head = position(victim.bones.head);
            assert.ok(gap < (guard ? .12 : .22),context + " gap " + gap);
            assert.ok(effects.light.sprite.visible,context);
            assert.equal(effects.light.sprite.material.map,guard ? effects.light.deflect : effects.light.strike);
            assert.ok(effects.origin.distanceTo(point)<.12,context);
            effects.draw(m,actors,false,false);
            assert.ok(!effects.drops.visible && !effects.light.sprite.visible);
          }
          if (!at) assert.equal(effects.light.sprite.visible,false);
          if (at && m.tick-at <= 9) recoil=Math.max(recoil,position(victim.bones.head).distanceTo(head));
          if (at && m.tick-at === 12) separation = distanceToMark(point);
        }
        assert.ok(forward>.45,context+" extension "+forward);
        if (name === "high_kick") assert.ok(highest>1.52,context);
        if (name === "calf_kick") assert.ok(highest<.9,context);
        assert.equal(m.events.find(e=>e.move===name)?.outcome,result,context);
        assert.equal(effects.light.sprite.visible,false);
        if (result === "short") {
          assert.equal(p.hp,100);
          assert.ok(!at && !p.reaction && !p.guardContact);
        } else {
          assert.ok(p.hp<100 && separation>gap+.06,context);
          if (guard) assert.ok(!p.reaction && p.guardContact && recoil<.24,context);
          else assert.ok(recoil > (target==="head" ? .32 : .12),context+" recoil "+recoil);
        }
      }
    }
  } finally {
    actors.forEach(a=>a.release());
  }
});

test("inside knees and hooks reach the torso or the actual blocking hand",async()=>{
  for(const ids of [["dale","chad"],["chad","dale"],["chelsea","atlas"],["atlas","chelsea"]]) {
    const actors=await Promise.all(ids.map(id=>rig(id))),[owner,victim]=actors;
    for(const guard of [false,true]) for (const act of ["punch","kick"]) for (const range of [.72,1.03,1.35]) {
      const m=createMatch({rules:25,ids}),[f,p]=m.players;
      f.x=range/2; p.x=-range/2;
      const end=act==="punch"?31:35;
      for(let i=0;i<=end;i++) {
        step(m,[i===3?{act:"grapple"}:i===19?{act,guard:true}:{},{guard}]);
        poseCard(actors,m);
      }
      assert.equal(m.events.at(-1).outcome,guard?"block":"hit");
      const side=f.inside.side===1?1:0, part=owner.contacts[side];
      const tip=position(act==="punch"?part.arm.tip:part.leg.lower);
      const torso=new Line3(position(victim.bones.pelvis),position(victim.bones.chest));
      const goal=guard?position(victim.contacts[1-side].arm.tip):torso.closestPointToPoint(tip,true,new Vector3());
      const gap=tip.distanceTo(goal);
      assert.ok(guard?gap>.06 && gap<.13:gap>.10 && gap<.22,[ids,act,guard,range,gap].join(" / "));
    }
    actors.forEach(a=>a.release());
  }
});

test("Jungle lift keeps Dale planted, the receiver's wrists aligned and both faces in frame",async()=>{
  const ids=["dale","chad"],actors=await Promise.all(ids.map(id=>rig(id))),[owner,receiver]=actors;
  const m=createMatch({ids}),[f,p]=m.players;
  f.x=-2.18; p.x=-3.21; f.hype=100;
  let frames=0;
  for(let t=0;t<140;t++) {
    step(m,[t===18?{act:"grapple"}:t===36?{guard:true,act:"kick"}:t===54?{act:"action"}:{},{}]);
    poseCard(actors,m);
    if(f.mode!=="throw" || f.age<6 || f.age/f.duration>.68) continue;
    assert.equal(f.action,"signature_dale");
    for(const {leg,ankle} of owner.contacts) {
      assert.ok(position(leg.lower).y>.22);
      assert.ok(Math.abs(position(leg.tip).y-ankle.y)<.02);
    }
    const arm=receiver.contacts[0].arm;
    const hand=position(arm.tip);
    const axis=position(receiver.body.getObjectByName("leftMiddle1")).sub(hand);
    assert.ok(hand.sub(position(arm.lower)).angleTo(axis)<.36);
    if (f.age<14) continue;
    for (const aspect of [16/9,9/16]) {
      const camera=new PerspectiveCamera(34,aspect,.05,100),target=new Vector3();
      liftFrame(owner,receiver,target,camera.position,aspect,0,f.age/f.duration);
      camera.lookAt(target);
      camera.updateMatrixWorld(true);
      for(const actor of actors) {
        const head=position(actor.bones.head).project(camera);
        assert.ok(Math.max(Math.abs(head.x),Math.abs(head.y))<.9);
      }
    }
    frames++;
  }
  assert.ok(frames>=19);
  actors.forEach(a=>a.release());
});

// Check the deformed render mesh, including hair. A joint centre can be
// clear of the table while the visible crown still intersects the wood.
function lowestVertex(actor, include) {
  const point=new Vector3();
  let bottom=Infinity;
  actor.root.updateMatrixWorld(true);
  actor.body.traverse(mesh=>{
    if (!mesh.isSkinnedMesh || !mesh.visible) return;
    mesh.skeleton.update();
    const bind=mesh.geometry.attributes.position;
    for (let i=0;i<bind.count;i++) {
      mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
      if (point.y<bottom && include(point,bind,i)) bottom=point.y;
    }
  });
  return bottom;
}

test("inverted lifts keep the crown above the timber and both boots inside the shot", async()=>{
  const ids=["chad","chad_young"];
  for (const action of ["piledriver","jackhammer","german_suplex"]) {
    const actors=await Promise.all(ids.map(id=>rig(id))),[owner,receiver]=actors;
    const m=createMatch({ids,venue:"yard",rules:12}),[a,d]=m.players;
    const duration=throwTicks(action);
    Object.assign(a,{x:0,z:-1.91,angle:Math.PI,mode:"throw",action,target:1,duration});
    Object.assign(d,{x:0,z:-2.72,angle:0,mode:"thrown",action,target:0,duration});
    let near=Infinity,prev,frames=0;
    for(let t=1;t<=duration;t++) {
      step(m,[{},{}]);
      poseCard(actors,m);
      const head=position(receiver.bones.head);
      assert.ok(head.y>.126,action+" underground at "+t);
      if(prev)assert.ok(prev.distanceTo(head)<.36,action+" discontinuity "+t);
      prev=head;
      if(!m.table.broken && tableGap(m.table,head)<.38) {
        const bottom=lowestVertex(receiver,p=>tableGap(m.table,p)===0);
        assert.ok(bottom>=tableSize.height,action+" clipping at "+t+" / "+bottom);
        near=Math.min(near,bottom);
      }
      const phase=t/duration;
      if(phase<.48 || phase>.65)continue;
      if(action!=="german_suplex") {
        const face=position(owner.bones.head);
        const spine=new Line3(position(receiver.bones.pelvis),position(receiver.bones.chest));
        const gap=spine.closestPointToPoint(face,true,new Vector3()).distanceTo(face);
        assert.ok(gap>.28,action+" face-to-spine "+gap);
      }
      for (const aspect of [16/9,9/16]) {
        const cam=new PerspectiveCamera(34,aspect,.05,100),target=new Vector3();
        if(!liftFrame(owner,receiver,target,cam.position,aspect,-1.28,phase))continue;
        cam.lookAt(target);
        clearance(cam,actors,1/60,0,false);
        cam.updateMatrixWorld(true);
        for(const actor of actors)for(const key of ["head","leftFoot","rightFoot","leftHand","rightHand"]) {
          const v=position(actor.bones[key]).project(cam);
          assert.ok(Math.abs(v.x)<.89 && Math.abs(v.y)<.83,action+" cropped "+key);
        }
        frames++;
      }
    }
    assert.ok(frames>=10,action+" views "+frames);
    if(action!=="german_suplex"){
      assert.ok(near<tableSize.height+.13,action+" missed the table "+near);
      assert.equal(m.events.filter(e=>e.type==="break").length,1);
      assert.equal(m.events.filter(e=>e.type==="throw").length,1);
      assert.equal(m.events.find(e=>e.type==="throw").t,duration);
      assert.ok(m.table.brokeAt<duration);
    }
    actors.forEach(a=>a.release());
  }
});

test("the two sides of a cover plant the knees, brace the hand and leave the folded leg clear",async()=>{
  for(const ids of [["chad","chad_young"],["mondo","holly_claw"],["nova","dale"]]){
    const actors=await Promise.all(ids.map(id=>rig(id))),[owner,receiver]=actors;
    for(const side of [-1,1]) {
      const m=createMatch({ids,venue:"yard",rules:12}),[a,d]=m.players;
      m.tick=1880;
      Object.assign(d,{x:0,z:0,angle:0,mode:"down",landed:true,age:30,duration:240,hp:31});
      Object.assign(a,{x:-side,z:-.88,angle:side*Math.PI/2});
      for(let t=0;t<250 && !m.result;t++) {
        step(m,[t===4?{act:"action"}:{},{}]);
        poseCard(actors,m);
        if(!m.pin || !m.pin.age) continue;
        assert.equal(m.pin.path.side,side);
        const i=side===1?0:1;
        const hook=position(receiver.contacts[i].leg.lower);
        const gap=hook.distanceTo(position(owner.bones.pelvis));
        assert.ok(gap>.29,ids+" knee through hip "+gap);
        assert.ok(position(owner.contacts[i].arm.tip).distanceTo(hook)<.15);
        for(const c of owner.contacts) {
          const y=position(c.leg.lower).y;
          assert.ok(y>.072 && y<.144,ids+" knee "+y);
        }
        if(m.pin.age===60) {
          const toes=lowestVertex(owner,(_,bind,k)=>bind.getY(k)<.18);
          assert.ok(Math.abs(toes)<.041,ids+" boots "+toes);
          for (const [aspect,phone] of [[1.8,false],[744/331,true],[355/476,true]]) {
            const cam=new PerspectiveCamera(34,aspect,.05,100),target=new Vector3();
            pinFrame(d,side,target,cam.position,false,aspect,phone);
            cam.lookAt(target);
            clearance(cam,actors,1/60,0,false);
            cam.updateMatrixWorld(true);
            for(const x of actors) {
              const v=position(x.bones.head).project(cam);
              assert.ok(Math.abs(v.x)<.67 && Math.abs(v.y)<.68);
              if (phone) for (const c of x.contacts) {
                const boot=position(c.leg.tip).project(cam);
                assert.ok(boot.y>-.66,ids+" boot behind kick-out panel "+boot.y);
              }
            }
          }
        }
      }
      assert.equal(m.result?.method,"Pinfall");
      assert.equal(countView(m).age,180);
    }
    actors.forEach(a=>a.release());
  }
});

test("the official's boots touch down and the counting hand lands on each beat",async()=>{
  const ref=fitOfficial(await rig("vex"));
  for (const t of [42,60,102,120,162,180]) {
    officialPose(ref,t,1,0,0);
    const y=position(ref.rig.bones.rightHand).y;
    const boots=lowestVertex(ref.rig,(_,bind,k)=>bind.getY(k)<.18);
    assert.ok(Math.abs(boots)<.02);
    if(t%60) assert.ok(y>.9);
    else {
      assert.ok(y>.06 && y<.10);
      const wrist=position(ref.rig.bones.rightHand);
      const palm=lowestVertex(ref.rig,p=>p.distanceToSquared(wrist)<.19**2);
      assert.ok(Math.abs(palm)<.025,"palm "+palm);
    }
  }
  ref.release();
});

test("Yard 174506 plays through the table, a kick-out and the third count without intervention",async()=>{
  const ids=["holly_claw","mondo"];
  const m=createMatch({ids,venue:"yard",rules:12,difficulty:"hard",seed:174506});
  const actors=await Promise.all(ids.map(id=>rig(id)));
  const ref=fitOfficial(await rig("vex"));
  const slaps=[],breaks=[];
  let escapes=0,mins=Infinity;
  while(!m.result && m.tick<5400) {
    step(m);
    const [a,b]=m.players;
    if(m.tick<3330)continue;
    poseCard(actors,m);
    const count=countView(m);
    followOfficial(ref,m,(a.x+b.x)/2,(a.z+b.z)/2,1/60,m.tick===3330,false,count);
    if (b.mode==="thrown" && !m.table.broken && b.age/b.duration>.6) {
      const y=lowestVertex(actors[1],p=>tableGap(m.table,p)===0);
      mins=Math.min(y,mins);
      assert.ok(y>=tableSize.height,"timber penetration at "+m.tick);
    }
    for(const e of m.events) {
      if(e.t!==m.tick)continue;
      if(e.type==="break" && e.prop==="table")breaks.push(e.t);
      if(e.type==="escape")escapes++;
      if(e.type!=="count")continue;
      slaps.push(e.t);
      const hand=position(ref.rig.bones.rightHand);
      const head=position(actors[count.defender].bones.head);
      assert.ok(hand.y<.10,"late count "+e.t+" / "+hand.y);
      assert.ok(hand.distanceTo(head)<1.55,"count too far from shoulders at "+e.t+" / "+hand.distanceTo(head));
    }
  }
  assert.ok(mins<tableSize.height+.13);
  assert.deepEqual(breaks,[3442]);
  assert.equal(escapes,1);
  assert.deepEqual(slaps,[4812,5107,5167,5227]);
  assert.equal(m.result.method,"Pinfall");
  ref.release();
  actors.forEach(a=>a.release());
});

test("every roster build clears the solid table on the piledriver and jackhammer",async()=>{
  const owner=await rig("chad");
  let cases=0,lowest=Infinity;
  for(const {id} of roster) {
    const receiver=await rig(id);
    for(const action of ["piledriver","jackhammer"]) {
      const m=createMatch({ids:["chad",id],venue:"yard",rules:12});
      const [a,d]=m.players,duration=throwTicks(action);
      Object.assign(a,{x:0,z:-1.91,angle:Math.PI,mode:"throw",action,target:1,duration});
      Object.assign(d,{x:0,z:-2.72,angle:0,mode:"thrown",action,target:0,duration});
      let closest=Infinity,previous;
      for(let tick=1;tick<=duration;tick++) {
        step(m,[{},{}]);
        poseCard([owner,receiver],m);
        const head=position(receiver.bones.head);
        if(previous) assert.ok(previous.distanceTo(head)<.36,id+" "+action+" jump "+tick);
        previous=head;
        if(m.table.broken || tableGap(m.table,head)>.42)continue;
        // Independent oracle uses the skinned and fitted mesh, including
        // blended vertices. It does not use the runtime head collision data.
        const y=lowestVertex(receiver,p=>tableGap(m.table,p)===0);
        assert.ok(y>=tableSize.height,[id,action,tick,y].join(" / "));
        closest=Math.min(closest,y-tableSize.height);
      }
      assert.ok(closest<.13 && m.table.broken,id+" "+action+" missed");
      lowest=Math.min(lowest,closest);
      cases++;
    }
    receiver.release();
  }
  owner.release();
  assert.equal(cases,roster.length*2);
  console.log(cases+" inverted table landings, minimum surface clearance "+Math.floor(lowest*1000)+" mm");
});

test("a tap deflects the firing hand, separates the wrists and carries through to a counter",async()=>{
  const ids=["chad","dale"], actors=await Promise.all(ids.map(id=>rig(id)));
  try {
    for(const act of ["punch","kick"]) {
      const m=createMatch({mode:"training",drill:"parry",ids});
      let touch,far=0;
      for(let t=1;t<=110 && !m.result;t++){
        step(m,{0:t===74?{guard:true}:t===92?{act}:{}});
        poseCard(actors,m);
        const [a,b]=actors;
        const dist=position(b.bones.rightHand).distanceTo(position(a.bones.leftHand));
        if(t===78) {
          assert.equal(m.events.at(-1).type,"parry");
          touch=dist;
          assert.ok(touch<.15,"parry gap "+touch);
        }
        if(t>78 && t<92)far=Math.max(far,dist);
        if(m.result) {
          const strike=a.contacts[a.strikeSide<0?0:1];
          const part=act==="punch"?strike.arm:strike.leg;
          const goal=act==="punch"?b.bones.head:b.bones.leftShin;
          const gap=position(part.tip).distanceTo(position(goal));
          assert.ok(gap<.20,act+" gap "+gap);
        }
      }
      assert.ok(far>touch+.15,"the firing hand should release");
      assert.equal(m.result?.method,"Drill complete");
    }
  } finally {actors.forEach(a=>a.release());}
});

test("close parries leave room for the crescent to unfold on both sides in a live CPU exchange",async()=>{
  for(const [ids,venue,seed,tick] of [
    [["sonny","nova"],"dome",83030,331],
    [["brick","dale_young"],"yard",83042,567]
  ]) {
    const actors=await Promise.all(ids.map(id=>rig(id)));
    try {
      const m=createMatch({ids,venue,seed,difficulty:"hard",rules:15});
      while(m.tick<tick && !m.result) {
        step(m);
        if(m.tick>=tick-22) poseCard(actors,m);
      }
      const e=m.events.find(e=>e.t===tick && e.counter && e.move==="wheel_kick");
      assert.ok(e?.loss>0, "missing crescent at "+seed);
      const actor=actors[e.attacker], partner=actors[e.defender];
      const lead=actor.contacts[actor.kickingSide<0?0:1].leg;
      const hip=position(lead.upper), boot=position(lead.tip);
      assert.ok(boot.distanceTo(position(partner.bones.head))<.18, "boot missed the head at "+seed);
      assert.ok(Math.hypot(boot.x-hip.x,boot.z-hip.z)>.40, "knee crowded the trunk at "+seed);
      assert.ok(hip.distanceTo(boot)<=lead.first+lead.second+.001);
    } finally {
      actors.forEach(actor=>actor.release());
    }
  }
});

test("shoulder holds, eight releases and both dismounts have continuous pelvis paths across body sizes",async()=>{
  const {landings}=await import("../src/carry.js");
  for(const ids of [["chad","dale"],["wrecking_ball","sonny"],["sonny","wrecking_ball"]]) {
    const actors=await Promise.all(ids.map(id=>rig(id)));
    const [owner,rider]=actors;
    for(let i=0;i<landings.length+2;i++) {
      const m=createMatch({rules:25,ids,mode:"training",drill:"wreckage"});
      const lane=landings[i];
      let previous;
      for(let j=0;j<140;j++) {
        const act=j===5?"grapple":j===17?"prop":j===22?lane?.act:null;
        step(m,[{act,guard:i>=4 && j===22},!lane && j===45?{act:"grapple",guard:i===9}:{}]);
        poseCard(actors,m);
        const belt=position(rider.bones.pelvis), head=position(rider.bones.head);
        if(previous && j>=17) {
          const label=ids.join("/")+" "+(lane?.id??i)+" tick "+j;
          const crown=position(owner.bones.head);
          const torso=new Line3(belt,position(rider.bones.chest).lerp(belt,-.36));
          const point=torso.closestPointToPoint(crown,true,new Vector3());
          assert.ok(crown.distanceTo(point)>.31,label+" crown inside trunk");
          assert.ok(belt.distanceTo(previous.belt)<.215,label+" belt popped");
          assert.ok(head.distanceTo(previous.head)<.235,label+" head popped");
        }
        previous={belt,head};
        if(j>45 && ["ready","down"].includes(m.players[1].mode))break;
        if(!lane && j===67)break;
      }
      assert.equal(m.players[1].mode,lane?"down":i===8?"ready":"grip");
    }
    for(const a of actors)a.release();
  }
});

test("live pickups from the floor keep head and hips on a continuous arc and boots above the mat",async()=>{
  const ids=["chad","dale"];
  const actors=await Promise.all(ids.map(id=>rig(id)));
  let lifts=0;
  for(const seed of [7192,7195,7200,7202]) {
    const m=createMatch({ids,seed,venue:"yard",difficulty:"hard",rules:17});
    let last;
    while(!m.result && m.tick<m.limit) {
      step(m);
      const rider=m.players.find(f=>f.rack?.origin || f.mode==="down");
      if(!rider) {last=null;continue;}
      poseCard(actors,m);
      const actor=actors[rider.slot], head=position(actor.bones.head), belt=position(actor.bones.pelvis);
      if(rider.rack?.origin && rider.age<=20) {
        const label=seed+" pickup tick "+m.tick;
        if(!rider.age)lifts++;
        assert.equal(last?.slot,rider.slot,label);
        assert.ok(head.distanceTo(last.head)<.32,label+" head");
        assert.ok(belt.distanceTo(last.belt)<.23,label+" pelvis");
        for(const bone of ["leftFoot","rightFoot","leftShin","rightShin"])
          assert.ok(position(actor.bones[bone]).y>.08,label+" "+bone);
      }
      last={slot:rider.slot,head,belt};
    }
  }
  assert.ok(lifts>=4);
  for(const a of actors)a.release();
});

test("Underground 60148 clears the table lane in motion and on seek",async()=>{
  const {clearLiftYaw}=await import("../src/director.js");
  const ref=fitOfficial(await rig("vex"));
  for(const seeking of [false,true]){
    const m=createMatch({ids:["chad","dale"],venue:"underground",seed:60148,rules:18,difficulty:"hard"});
    let axis;
    while(m.tick<159) {
      step(m);
      const [a,b]=m.players;
      const cx=(a.x+b.x)/2,cz=(a.z+b.z)/2;
      if(seeking && m.tick<130)continue;
      followOfficial(ref,m,cx,cz,1/60,seeking || m.tick===1,false);
      if(m.tick<130)continue;
      const official=ref.referee.position;
      // A cut nearly in line with the referee must still show the
      // landing. Keep that angle as the wrestlers follow through.
      const x=official.x-cx,z=official.z-cz;
      axis??=clearLiftYaw(1.4,x,z);
      assert.ok(x>2.45,"official failed to take the flank at "+m.tick+" x="+x);
      assert.ok(Math.abs(x*Math.cos(axis)-z*Math.sin(axis))>1,"obstructed frame "+m.tick);
      assert.ok(official.z>-2.31,"walked through the rail");
      if(!m.table.broken)assert.ok(tableGap(m.table,official)>.3);
    }
    assert.ok(m.events.some(e=>e.type==="break" && e.t===145));
    assert.equal(m.events.at(-1).move,"powerbomb");
  }
  ref.release();
});

test("standing strikes lead with the limb, keep support and finish the step without chasing recoil",async()=>{
  const ids=["chad","dale"];
  const actors=await Promise.all(ids.map(id=>rig(id)));
  const [actor]=actors;
  try {
    for(const [act,x,z,id] of [
      ["punch",0,0,"jab"],["punch",0,-1,"uppercut"],["punch",1,0,"right_hook"],
      ["kick",0,0,"low_kick"],["kick",0,-1,"high_kick"],["kick",0,1,"calf_kick"],["kick",1,0,"side_kick"]
    ]) {
      const m=createMatch({ids}),[a,b]=m.players;
      a.x=-(b.x=.64);
      const kick=act==="kick";
      const wind=Math.ceil(60*moveAt(id,m.version).anticipationDuration);
      const boot=actor.contacts[0],lead=actor.contacts[1];
      let readyHead,readyHand,start,impact,mark,front;
      for(let i=-12;i<=wind+24;i++) {
        step(m,[i===0?{act,x,z}:{},{}]);
        poseCard(actors,m);
        const head=position(actor.bones.head), hand=position(lead.arm.tip);
        const support=position(boot.leg.tip), free=position(lead.leg.tip);
        if(i<0) {
          readyHead=head.x;
          readyHand=hand.x;
          start=position(actor.bones.pelvis).x;
          continue;
        }
        const label=id+" +"+i;
        if(a.mode==="attack" || i<=wind)assert.equal(a.action,id);
        else {assert.equal(a.mode,"ready");continue;}
        assert.ok(free.y>=lead.ankle.y-.006,label+" foot below deck");
        if(i<=wind*.3)assert.ok(head.x-readyHead<.10,label+" early head dive");
        if(id==="jab" && i===2)assert.ok(hand.x-readyHand>.056 && hand.x-readyHand>head.x-readyHead,label);
        if(i===wind-3)front=(kick?free:hand).x;
        if(i===wind) {
          assert.ok(a.hit && b.hp<100,label);
          assert.ok(position(actor.bones.pelvis).x-start<.50,label+" overstep");
          assert.ok(head.x-readyHead < (kick?.27:.45),label+" head travel");
          assert.ok(Math.abs(free.y-lead.ankle.y)<.006 || kick,label+" airborne rear foot");
          impact=(kick?free:hand).x;
          if(id==="jab")assert.ok(impact-front>.11,label+" stalled before contact");
          mark=support;
        }
        if(i>=wind) {
          assert.ok(Math.abs(support.y-boot.ankle.y)<.006,label+" floating support");
          assert.ok(support.distanceTo(mark)<.008,label+" slipping support");
          if(kick) assert.ok(free.x-impact<.035,label+" second extension");
          if(kick && i>=wind+22)assert.ok(Math.abs(free.y-lead.ankle.y)<.006,label+" failed to settle");
        }
      }
    }
  } finally { actors.forEach(a=>a.release()); }
});

// On this side-on card player one attacks along +X. Cast along that
// axis at each striking vertex to measure the visible torso surface,
// independent of animation joints, FX, text or awarded damage.
function surfaceGap(actor,opponent,part,joint) {
  const origin=position(joint),samples=[],point=new Vector3();
  const striker=actor.surfaces[0].mesh,receiver=opponent.surfaces[0].mesh;
  for(const a of [actor,opponent]) a.root.updateMatrixWorld(true);
  const vertex=(mesh,i)=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld);
  const bone=(mesh,i)=>mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(i)].name;
  for(let i=0;i<striker.geometry.attributes.position.count;i++){
    if(!part.test(bone(striker,i)))continue;
    const v=vertex(striker,i);
    if(v.distanceTo(origin)<=.18)samples.push(v);
  }
  const index=receiver.geometry.index.array,verts=[];
  const meshPoint=i=>verts[i]??=vertex(receiver,i);
  const ray=new Ray(new Vector3(),new Vector3(1,0,0));
  let gap=Infinity;
  for(let i=0;i<index.length;i+=3){
    if(!/^(chest|abdomen)$/.test(bone(receiver,index[i])))continue;
    const a=meshPoint(index[i]),b=meshPoint(index[i+1]),c=meshPoint(index[i+2]);
    const low=Math.min(a.y,b.y,c.y),high=Math.max(a.y,b.y,c.y);
    const left=Math.min(a.z,b.z,c.z),right=Math.max(a.z,b.z,c.z);
    for(const v of samples){
      if(v.y<low || v.y>high || v.z<left || v.z>right) continue;
      ray.origin.set(origin.x-2,v.y,v.z);
      if(ray.intersectTriangle(a,b,c,false,point))gap=Math.min(gap,point.x-v.x);
    }
  }
  return gap;
}

test("a live sprint and turn keep the fitted head, shoulder, knee and boots on their paths",async()=>{
  const ids=["chad","dale"],actors=await Promise.all(ids.map(id=>rig(id)));
  const [actor,rival]=actors,limb=actor.contacts[1],boot=actor.contacts[0];
  try {
    for(const [act,id,wind,travel] of [
      ["punch","rebound",11,.15],["kick","jumping_knee",15,.15],
      ["grapple","spear",16,.19],["kick","spinning_back_kick",15,.10],
    ]) {
      const m=createMatch({ids,venue:"dome",seed:7200}),[a,b]=m.players;
      const run=id!=="spinning_back_kick";
      a.x=run?-2.45:-.64;
      b.x=run?.75:.64;
      const part=({
        rebound:/^right(Hand|Forearm|Thumb|Index|Middle|Ring|Little)/,
        spear:/^(rightUpperArm|chest)$/, jumping_knee:/^right(Thigh|Shin)$/,
        spinning_back_kick:/^right(Foot|Shin)$/,
      })[id];
      const strike=id==="spear"?limb.arm.upper:id==="rebound"?limb.arm.tip:
        run?limb.leg.lower:limb.leg.tip;
      let previous,plant,peak=0;
      for(let i=-36;i<=40;i++){
        const command=i===0 ? {act,x:1,run,guard:!run} : run && i<0 && i>=-24 ? {x:1,run:true} : {};
        step(m,[command,{}]);
        poseCard(actors,m);
        const head=position(actor.bones.head);
        const support=position(boot.leg.tip),free=position(limb.leg.tip);
        const label=id+" "+i;
        if(i>=0){
          if(i<=wind+2)peak=Math.max(peak,head.distanceTo(previous));
          assert.ok(free.y>=limb.ankle.y-.006,label+" under mat");
          if(i<wind)assert.equal(b.hp,100,label);
          if (i>=wind-2 && i<=wind+1) {
            const gap=surfaceGap(actor,rival,part,strike);
            if(i===wind)assert.ok(gap>=-.065 && gap<=.015,label+" missed or buried limb "+gap);
            else assert.ok(gap>=0,label+" contact outside impact "+gap);
          }
          if(i===wind){
            assert.equal(a.action,id);
            assert.ok(a.confirmed && b.hp<100,label);
            const gap=position(strike).distanceTo(position(rival.bones.chest));
            assert.ok(gap<(id==="spear"?.266:.218),label+" joint gap "+gap);
            if(id==="jumping_knee")assert.ok(support.y>boot.ankle.y+.19,label);
            if(id==="spear")assert.ok(head.distanceTo(position(rival.bones.head))>.33,label);
            plant=support;
          }
          if(i>wind && i<=wind+12 && id!=="jumping_knee")
            assert.ok(plant.distanceTo(support)<.008,label+" moving support");
          if(i===40)assert.ok(Math.abs(free.y-limb.ankle.y)<.01 && Math.abs(support.y-boot.ankle.y)<.01,label+" landing");
        }
        previous=head;
      }
      assert.ok(peak<travel,id+" peak head travel "+peak);
    }
  } finally { actors.forEach(a=>a.release()); }
});

test("a wide collar tie steps in on both sides and walks back out at the expiry",async()=>{
  const ids=["chad","dale"],actors=await Promise.all(ids.map(id=>rig(id)));
  try {
    const m=createMatch({ids,venue:"dome"}),[a,b]=m.players;
    a.x=-(b.x=.695);
    let first,previous;
    for(let i=-12;i<=66;i++) {
      step(m,[i===0?{act:"grapple"}:{},{}]);
      poseCard(actors,m);
      const feet=actors.flatMap(actor=>actor.contacts.map(c=>position(c.leg.tip)));
      if (i===-1)first=feet;
      if(i>=0)for(const [j,ankle] of feet.entries()){
        const sign=j<2?1:-1;
        const forward=sign*(ankle.x-first[j].x);
        assert.ok(ankle.distanceTo(previous[j])<.13,"ankle jump "+j+" at "+i);
        if(i===15)assert.ok(forward>.16 && forward<.40,"unloaded step "+j+" "+forward);
        if(i===66)assert.ok(Math.abs(forward)<.035,"release "+j+" "+forward);
      }
      previous=feet;
    }
    assert.equal(a.mode,"ready");
    assert.equal(b.mode,"ready");
  } finally { actors.forEach(a=>a.release()); }
});

test("directional inside contacts finish on a torso, face or blocking wrist across the four styles",async()=>{
  const seen=new Set();
  for(const [id,x,z] of [["steve",1,0],["vex",0,1],["thomas",-1,0],["atlas",.56,.01]]) {
    const ids=[id,"chad"],actors=await Promise.all(ids.map(v=>rig(v))),[a,d]=actors;
    try {
      for(const act of ["punch","kick"])for(const guard of [true,false]) {
        const m=createMatch({ids}),[f,p]=m.players;
        f.x=-.52;p.x=.52;
        let pressed=false,measured=false;
        for(let i=0;i<100;i++) {
          const ready=f.mode==="grip" && m.tick>=(f.gripReadyAt??Infinity);
          const command=i===1?{act:"grapple"}:!pressed&&ready?{act,guard:true,x,z}:{};
          if(command.act===act)pressed=true;
          step(m,[command,{guard}]);
          poseCard(actors,m);
          if(!f.inside?.outcome)continue;
          const event=m.events.at(-1);
          seen.add(event.move);
          const side=f.inside.side>0?1:0;
          const limb=a.contacts[side];
          const tip=position(act==="punch"?limb.arm.tip:limb.leg.lower);
          const trunk=new Line3(position(d.bones.pelvis),position(d.bones.chest));
          const goal=guard?position(d.contacts[1-side].arm.tip):
            event.zone==="head"?position(d.bones.head):trunk.closestPointToPoint(tip,true,new Vector3());
          const gap=tip.distanceTo(goal);
          assert.ok(gap>.045 && gap<(guard?.153:.238),[event.move,guard,gap].join("/"));
          measured=true;
          break;
        }
        assert.ok(pressed && measured,[id,act,guard,"inside contact never started"].join("/"));
      }
    } finally {actors.forEach(a=>a.release());}
  }
  assert.equal(seen.size,8,[...seen].join(","));
});

test("trapped hands stay on the controlling forearms across clutch beats and effort taps",async()=>{
  const {palmCenter}=await import("../src/contact-patches.js");
  for(const ids of [["chad","dale"],["sonny","wrecking_ball"],["wrecking_ball","sonny"]]){
    const actors=await Promise.all(ids.map(id=>rig(id)));
    const [defender,owner]=actors;
    const m=createMatch({mode:"training",drill:"clutch",seed:21,ids});
    try {
      for(let i=0;i<54;i++){
        step(m,[i===17 || i===33?{act:"kick"}:{},{}]);
        poseCard(actors,m);
        if(i<12)continue;
        assert.equal(m.players[0].mode,"trapped");
        for(const [side,{arm}] of defender.contacts.entries()){
          const wrist=owner.contacts[side].arm;
          const palm=palmCenter(arm,new Vector3());
          const segment=new Line3(position(wrist.lower),position(wrist.tip));
          const gap=segment.closestPointToPoint(palm,true,new Vector3()).distanceTo(palm);
          assert.ok(gap<.11,ids.join("/")+" "+i+" hand "+side+" gap "+gap);
          assert.ok(position(arm.upper).distanceTo(position(arm.tip))<=arm.first+arm.second+.001);
        }
      }
    }finally{for(const a of actors)a.release();}
  }
});

test("current weave drill applies alternating two-boot support through actual paired pose rendering",async()=>{
  const {parryAdvice}=await import("../src/controls.js");
  const ids=["chad","dale"],actors=await Promise.all(ids.map(id=>rig(id)));
  const m=createMatch({ids,mode:"training",drill:"weave"});
  let samples=0,swings=0;
  try{
    for(let i=0;i<450&&m.phase==="live";i++){
      const f=m.players[0],cue=parryAdvice(m,f,{},true);
      step(m,{0:cue.stage==="catch"?{act:"dodge",z:-1}:cue.stage==="reply"?{act:"punch"}:{}});
      for(const a of actors)a.qualification={};
      poseCard(actors,m);
      const marks=actors[0].qualification.defensiveSupport;
      if(!marks?.every(mark=>mark.kind==="weave")||marks.length!==2)continue;
      samples++;
      assert.ok(marks.every(mark=>Number.isFinite(mark.error)&&mark.goal.every(Number.isFinite)));
      assert.ok(marks.filter(mark=>mark.swing).length<=1);
      if(marks.some(mark=>mark.swing))swings++;
    }
    assert.ok(samples>0,"no actual weave solver samples");
    assert.ok(swings>0,"no actual weave swing samples");
    assert.ok(m.events.some(e=>e.weave&&e.outcome==="evade")||m.progress>0,"no verified evasion");
  }finally{actors.forEach(a=>a.release());}
});

test("guard check, redirect, guard break and moving strike use real fitted rigs",async()=>{
 const {captureAttackEntry}=await import("../src/combat-entry.js");
 const ids=["chad","dale"],actors=await Promise.all(ids.map(id=>rig(id)));
 try{
  for(const seat of [0,1]){
   const m=createMatch({ids,rules:39,closeStart:true}),f=m.players[seat],p=m.players[1-seat],a=actors[seat];
   Object.assign(f,{x:0,z:0,angle:0,vx:0,vz:4,speed:4});
   Object.assign(p,{x:0,z:1.2,angle:Math.PI});
   const base=structuredClone(m),s=seat===0?1:-1;
   for(const kind of ["redirect","check","break","entry"]){
    const card=structuredClone(base),q=card.players[seat];
    for(let age=1;age<=7;age++){
     card.tick=100+age;
     Object.assign(q,{age,mode:"ready",guard:false,guardContact:null});
     if(kind==="redirect")q.guardContact={t:100,parry:true,redirect:s,side:s,force:.54,start:{x:0,z:0},goal:{x:.24*s,z:0}};
     if(kind==="check")q.guardContact={t:100,parry:true,check:true,side:s,force:.54};
     if(kind==="break")Object.assign(q,{mode:"stun",duration:21,actionStartedAt:100,guardContact:{t:100,brokenGuard:true,side:s,force:.8}});
     if(kind==="entry")Object.assign(q,{mode:"attack",action:"jab",strikeKey:"P",target:1-seat,duration:35,actionStartedAt:100,attackEntry:captureAttackEntry(f,p,moveAt("jab",39))});
     for(const actor of actors)actor.qualification={};
     poseCard(actors,card);
     if(kind==="redirect"||kind==="check"){
      const marks=a.qualification.defensiveSupport;
      assert.equal(marks?.length,2);
      assert.ok(marks.every(v=>v.kind===kind&&Number.isFinite(v.error)));
      assert.ok(marks.filter(v=>v.swing).length<=1);
     }else if(kind==="break")assert.ok(a.qualification.guardBreak?.weight>0);
     else if(age===1)assert.ok(a.qualification.attackEntry?.weight>0);
     for(const foot of a.contacts)assert.ok(position(foot.leg.tip).toArray().every(Number.isFinite));
    }
   }
  }
 }finally{actors.forEach(a=>a.release());}
});
