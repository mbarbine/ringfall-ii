import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  createMatch,
  step,
  nearest,
  apronWindow,
  partnerSpot,
} from "../src/simulation.js";
import { hitBalance } from "../src/impact.js";
import { contactPose } from "../src/response.js";
import { exertion, bindAthlete, updateAthlete } from "../src/athlete.js";
import { fighters, moves } from "../src/league.js";
import art from "../src/data/visuals.json" with { type: "json" };
import {
  readGauntlet,
  gauntletCard,
  chooseCorner,
  finishGauntlet,
} from "../src/gauntlet.js";
import { packFrame, readFrame } from "../src/broadcast.js";
const none = [{}, {}, {}, {}];
test("mass changes impact displacement while legacy replay preserves the original distances", () => {
  const measure = (id, rules) => {
    const m = createMatch({ ids: ["chad", id] });
    const [a, b] = m.players;
    a.action = "right_hook";
    hitBalance(a, b, moves.right_hook, 50, rules);
    return b.reaction.travel;
  };
  assert.ok(measure("wrecking_ball", 3) < measure("sonny", 3));
  assert.equal(measure("wrecking_ball", 2), measure("sonny", 2));
  const hit = { zone: "head", side: 1, duration: 14, impulse: 1 };
  assert.ok(contactPose(hit, 2).yaw > contactPose(hit, 2).brace);
  assert.ok(contactPose(hit, 9).brace > contactPose(hit, 9).yaw);
  assert.ok(contactPose({ ...hit, zone: "body" }, 6).spine > 0);
  assert.ok(
    contactPose({ ...hit, zone: "leg" }, 6).sink > contactPose(hit, 6).sink,
  );
  assert.equal(contactPose(hit, 45), null);
});
test("confirmed hooks mark the struck side, a guard leaves it clear, and both fit the network frame", () => {
  const m = createMatch();
  const [a, b] = m.players;
  a.x = 0;
  b.x = 0.83;
  function hit(guard) {
    Object.assign(a, {
      mode: "attack",
      age: 11,
      duration: 48,
      target: 1,
      angle: Math.PI / 2,
      action: "right_hook",
      hit: false,
      strikeKey: "P",
    });
    Object.assign(b, { mode: "ready", guard, angle: -Math.PI / 2 });
    step(m, [{}, { guard }]);
  }
  hit(true);
  assert.equal(b.wear, undefined);
  assert.ok(b.guardContact);
  hit(false);
  const first = b.wear;
  assert.equal(first[0], 0);
  assert.equal(m.events.findLast((e) => e.type === "punch").mark, false);
  hit(false);
  hit(false);
  assert.ok(b.wear[1] > first[1]);
  assert.ok(m.events.findLast((e) => e.type === "punch").mark);
  const decoded = readFrame(createMatch(), packFrame(m));
  assert.deepEqual(decoded.players[1].wear, b.wear);
});
test("the original GLB keeps its face shape and boots when adding muscle flex and optional wear", async () => {
  const bytes = await readFile(
    new URL("../public" + art.fighters.chad.model, import.meta.url),
  );
  const gltf = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    "",
  );
  gltf.scene.updateMatrixWorld(true);
  let athlete, hair;
  gltf.scene.traverse((o) => {
    if (o.isSkinnedMesh) {
      if (o.material.name === "hair") hair = o;
      else athlete = o;
    }
  });
  assert.equal(bindAthlete(hair, fighters.chad.physics), null);
  const source = athlete.geometry.attributes.position.array.slice();
  const surface = bindAthlete(athlete, fighters.chad.physics);
  const g = athlete.geometry,
    idx = g.attributes.skinIndex,
    w = g.attributes.skinWeight,
    pos = g.attributes.position,
    mask = g.attributes.athleteSurface;
  let arm = 0,
    face = 0,
    boot = 0;
  for (let i = 0; i < pos.count; i++) {
    if (w.getX(i) < 0.999) continue;
    const bone = athlete.skeleton.bones[idx.getX(i)].name;
    if (bone === "head") {
      assert.equal(source[i * 3], pos.getX(i));
      face++;
    }
    if (bone === "leftFoot") {
      assert.equal(mask.getX(i) + mask.getY(i), 0);
      boot++;
    }
    if (
      bone === "leftUpperArm" &&
      Math.abs(pos.getX(i) - source[i * 3]) > 0.00001
    )
      arm++;
  }
  assert.ok(arm && face && boot);
  const f = createMatch().players[0];
  f.wear = [0.75, 0.6];
  updateAthlete(surface, f, 0.85, true);
  assert.equal(athlete.morphTargetInfluences[0], 0.85);
  assert.equal(surface.wear.value.x, 0.75);
  updateAthlete(surface, f, 0, false);
  assert.equal(surface.wear.value.x, 0);
  assert.ok(
    exertion({ ...f, hp: 20, stamina: 10, distance: 90 }) > exertion(f),
  );
});
test("one player clears an entire branching gauntlet, carries the corner on reload and banks a crown", () => {
  for (const choice of ["tape", "crowd"]) {
    let run = readGauntlet();
    for (let i = 0; i < 4; i++) {
      const m = createMatch(gauntletCard("chad", run));
      assert.equal(m.players[0].hp, run.hp);
      if (i === 1) {
        assert.equal(m.options.format, choice === "tape" ? "brawl" : "sprint");
        assert.equal(m.players[0].hype, choice === "tape" ? 30 : 62);
      }
      m.players[0].hp = 41;
      m.players[0].hype = 30;
      m.players[0].wear = [0.53, 0];
      m.result = { winner: 0 };
      run = finishGauntlet(run, m);
      if (i < 3) {
        assert.ok(run.corner);
        run = chooseCorner(
          readGauntlet(JSON.parse(JSON.stringify(run))),
          choice,
        );
      }
    }
    assert.equal(run.best, 4);
    assert.equal(run.crowns, 1);
    assert.equal(run.stage, 0);
    const lost = finishGauntlet(
      { ...run, stage: 2 },
      { result: { winner: 1 } },
    );
    assert.equal(lost.stage, 0);
    assert.equal(lost.crowns, 1);
  }
});
test("an elimination whip crosses the rope and can be saved on the cue or lost without stopping the field", () => {
  for (const save of [true, false]) {
    const m = createMatch({ mode: "royale", venue: "dome" });
    const [a, b, other] = m.players;
    a.x = b.x = 2;
    a.z = 1.8;
    b.z = 2.7;
    a.mode = "grip";
    a.target = 1;
    b.mode = "held";
    b.target = 0;
    a.duration = b.duration = 80;
    step(m, [{ act: "corner", z: 1 }, {}, {}, {}]);
    assert.equal(b.mode, "whipped");
    let cue = false;
    const start = other.x;
    for (let t = 0; t < 250; t++) {
      const act =
        save && b.mode === "apron" && apronWindow(b.age) ? "action" : null;
      cue ||= !!act;
      step(m, [{}, { act }, { x: 0.5 }, {}]);
    }
    assert.ok(m.events.some((e) => e.type === "apron"));
    assert.notEqual(other.x, start);
    assert.equal(b.eliminated, !save);
    assert.equal(m.phase, "live");
    if (save) {
      assert.ok(cue);
      assert.equal(b.outside, false);
      assert.equal(b.mode, "ready");
    } else assert.equal(b.outside, true);
  }
});
test("Tornado Tag keeps teammates out of targeting, resolves a three-wrestler powerbomb and lets a partner break a cover", () => {
  const m = createMatch({ mode: "tag" });
  const [a, b, mate, rival] = m.players;
  Object.assign(a, { x: 0, z: 0, mode: "grip", target: 1, duration: 90 });
  Object.assign(b, { x: 0.6, z: 0, mode: "held", target: 0, duration: 90 });
  Object.assign(mate, { x: 0.3, z: 0.5 });
  Object.assign(rival, { x: 4, z: 3 });
  assert.equal(nearest(m, a), b);
  assert.equal(partnerSpot(m, mate).kind, "tandem");
  step(m, [{}, {}, { act: "action" }, {}]);
  assert.equal(mate.mode, "assist");
  for (let i = 0; i < 110; i++) step(m, none);
  assert.ok(m.events.some((e) => e.type === "team-finish"));
  assert.ok(mate.hits);
  Object.assign(a, { mode: "covered", x: 0, z: 0, duration: 180 });
  Object.assign(rival, { mode: "cover", x: 0.3, z: 0, duration: 180 });
  Object.assign(mate, { x: -0.5, z: 0, mode: "ready" });
  m.pin = { attacker: 3, defender: 0, age: 55, kicks: 0 };
  step(m, [{}, {}, { act: "action" }, {}]);
  assert.equal(m.pin, null);
  assert.ok(m.events.some((e) => e.type === "pin-save"));
  m.limit = m.tick + 1;
  m.players.forEach((p, i) => (p.hp = i % 2 ? 42 : 60));
  step(m, none);
  assert.equal(m.result.team, 0);
});

test("either corner can call the tandem with either partner holding the opponent", () => {
  for (const owner of [0, 1, 2, 3]) {
    const m = createMatch({ mode: "tag" }),
      mate = (owner + 2) % 4,
      opponent = owner ^ 1;
    const a = m.players[owner],
      b = m.players[opponent],
      assist = m.players[mate];
    Object.assign(a, {
      x: 0,
      z: 0,
      mode: "grip",
      duration: 65,
      target: opponent,
    });
    Object.assign(b, {
      x: 0.7,
      z: 0,
      mode: "held",
      duration: 65,
      target: owner,
    });
    Object.assign(assist, { x: 0.2, z: 0.6 });
    const input = none.slice();
    input[mate] = { act: "action" };
    step(m, input);
    for (let i = 0; i < 125; i++) step(m, none);
    assert.equal(
      m.events.filter((e) => e.type === "team-finish").length,
      1,
      String(owner),
    );
    assert.equal(assist.hits, 1, String(owner));
  }
});

test("a depleted defender needs two distinct beats and earns a near-fall on the last count", () => {
  const m = createMatch({rules:23});
  const [a, b] = m.players;
  Object.assign(a, { mode: "cover", target: 1, duration: 180 });
  Object.assign(b, { mode: "covered", target: 0, duration: 180, hp: 20 });
  m.tick = 2200;
  m.pin = { attacker: 0, defender: 1, age: 99, kicks: 0 };
  for (let i = 0; i < 9; i++) step(m, [{}, { act: "action" }]);
  assert.equal(m.pin.kicks, 1);
  while (m.pin.age < 163) step(m, none);
  step(m, [{}, { act: "action" }]);
  assert.equal(m.pin, null);
  assert.equal(m.events.at(-1).type, "near-fall");
});

test("the saved sprint corner adds the booked HP and hype exactly once before any live damage", () => {
  const saved = { stage: 1, corner: true, hp: 43, hype: 30, best: 1, wear: [0.35, 0] };
  const first = chooseCorner(readGauntlet(saved), "crowd");
  const again = chooseCorner(readGauntlet(JSON.parse(JSON.stringify(first))), "crowd");
  assert.deepEqual([first.hp, first.hype, first.corner], [51, 62, false]);
  assert.deepEqual(again, first);
  assert.equal(saved.hp, 43);
  const card = gauntletCard("chad", again);
  const m = createMatch({ ...card, seed: 17 });
  assert.deepEqual([m.tick, m.options.venue, m.options.format], [0, "turkey_dome", "sprint"]);
  assert.deepEqual([m.players[0].hp, m.players[0].hype, m.players[0].wear], [51, 62, [0.35, 0]]);
  for (let i = 0; i < 600 && m.players[0].hp === 51; i++) step(m, { 0: {} });
  assert.ok(m.players[0].hp < 51);
  assert.deepEqual([m.options.carry.hp, m.options.carry.hype], [51, 62]);
});
