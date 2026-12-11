import {
  roster,
  fighters,
  venues,
  drills,
  unlocked,
  unlockCode,
  balance,
  moves,
} from "./league.js";
import { createMatch, step, DT, cleanInput } from "./simulation.js";
import { Highlight, readFrame, sampleFrame } from "./broadcast.js";
import { setVenuePlate } from "./venue-images.js";
import { lessons, review } from "./corner.js";
import { displayName } from "./creations.js";
import { installCreator } from "./creator-ui.js";
import { recipes } from "./impact.js";
import { motion } from "./motion.js";
import { directions, throwChoice, standingStrike } from "./movebook.js";
import {
  circuitCard,
  readRun,
  advanceRun,
  billing,
  circuitLength,
  venueBooking,
} from "./circuit.js";
import { Input } from "./input.js";
const $ = (id) => document.getElementById(id);
const storage = {
  get(k, f) {
    try {
      return JSON.parse(localStorage.getItem("ringfall2." + k)) ?? f;
    } catch {
      return f;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem("ringfall2." + k, JSON.stringify(v));
    } catch {
      /* Private browsing can disable storage. */
    }
  },
};
let mode = "singles",
  screen = "desk",
  arena,
  match,
  ground,
  paused = false,
  serial = 0,
  epoch = 0,
  eventsSeen = 0;
let highlights = new Highlight(),
  showing = null,
  restoreOverlay = null,
  netPrevious = null,
  localPrevious = null,
  netArrival = 0;
let autoReplay = storage.get(
  "autoReplay",
  !matchMedia("(prefers-reduced-motion: reduce)").matches,
);
const visits = storage.get("showground", {});
let excursion = null;
let campaign = null,
  runs = storage.get("circuit", {}),
  blood = storage.get("blood", true);
let ws,
  netSeq = 0,
  seat = 0,
  lastNet = 0,
  credit = 0,
  recording = [],
  lastInput = "",
  lastReplay = storage.get("replay", null),
  replay = null,
  replayIndex = 0,
  replayInput = {};
let frameAt = performance.now(),
  flags = storage.get("unlocks", {}),
  record = storage.get("record", { wins: 0, bouts: 0 }),
  sound = storage.get("sound", false),
  audioCtx;
const input = new Input(() => screen === "game" && !paused && !$("help").open);
const music = new Audio("/audio/hollow-point-ritual.ccd7b9b89eee.mp3");
music.loop = true;
music.volume = 0.1;
const crowd = new Audio("/audio/frwf-crowd.ef8d497c5c43.mp3");
crowd.volume = 0.31;
function audio(on) {
  sound = on;
  storage.set("sound", on);
  $("audio").textContent = on ? "Sound on" : "Sound off";
  $("audio").setAttribute("aria-pressed", String(on));
  if (on) {
    try {
      audioCtx ??= new AudioContext();
      audioCtx.resume().catch(() => {});
    } catch {}
    if (screen === "game") music.play().catch(() => {});
  } else {
    music.pause();
    crowd.pause();
  }
}
function tone(freq, len = 0.1) {
  if (!sound || !audioCtx) return;
  const now = audioCtx.currentTime,
    o = audioCtx.createOscillator(),
    g = audioCtx.createGain();
  o.frequency.setValueAtTime(freq, now);
  o.frequency.exponentialRampToValueAtTime(
    Math.max(35, freq * 0.35),
    now + len,
  );
  g.gain.setValueAtTime(0.09, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + len);
  o.connect(g).connect(audioCtx.destination);
  o.start();
  o.stop(now + len);
}
let impactNoise;
function matImpact(throughTable, strike = null) {
  if (!audioCtx || !sound) return;
  const now = audioCtx.currentTime;
  if (!impactNoise) {
    impactNoise = audioCtx.createBuffer(
      1,
      Math.ceil(audioCtx.sampleRate * 0.42),
      audioCtx.sampleRate,
    );
    const samples = impactNoise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const noise = audioCtx.createBufferSource(),
    filter = audioCtx.createBiquadFilter();
  const gain = audioCtx.createGain();
  noise.buffer = impactNoise;
  filter.type = "lowpass";
  const color =
    strike === "block"
      ? 880
      : strike === "punch"
        ? 3150
        : strike === "kick"
          ? 2050
          : throughTable
            ? 4400
            : 1700;
  const length =
    strike === "punch"
      ? 0.105
      : strike === "block"
        ? 0.08
        : strike === "kick"
          ? 0.17
          : 0.38;
  filter.frequency.setValueAtTime(color, now);
  filter.frequency.exponentialRampToValueAtTime(180, now + 0.27);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(
    strike === "block"
      ? 0.13
      : strike === "punch"
        ? 0.23
        : throughTable
          ? 0.56
          : 0.32,
    now + 0.005,
  );
  gain.gain.exponentialRampToValueAtTime(0.001, now + length);
  noise.connect(filter).connect(gain).connect(audioCtx.destination);
  noise.start(now);
  noise.stop(now + length + 0.01);
  tone(
    strike === "punch" ? 139 : strike === "kick" ? 88 : throughTable ? 113 : 91,
    strike ? length : 0.27,
  );
}
function option(select, val, label) {
  select.add(new Option(label, val));
}
const customs = new Map();
const selectedDesign = (key) => customs.get($(key).value) ?? null;
const selectedBase = (key) => selectedDesign(key)?.base ?? $(key).value;
function fillRoster() {
  for (const [id, fallback] of [
    ["player", "chad"],
    ["opponent", "dale"],
  ]) {
    const select = $(id),
      value = select.value || fallback;
    select.replaceChildren();
    roster
      .filter((f) => unlocked(f, flags))
      .forEach((f) => option(select, f.id, f.name));
    for (const [id, c] of customs) option(select, id, c.name + " · custom");
    select.value = value;
  }
  updateCard();
}
function updateCard() {
  for (const [field, s] of [
    ["player", "a"],
    ["opponent", "b"],
  ]) {
    const f = fighters[selectedBase(field)];
    if (!f) continue;
    const el = $("portrait-" + s);
    el.style.backgroundImage =
      'url("' + (f.portrait?.url ?? "/archive/tournament-opening.png") + '")';
    el.style.backgroundPosition = f.portrait?.position ?? "center";
    $("bio-" + s).textContent =
      motion[selectedDesign(field)?.motion ?? f.id].name + " · " + f.signature;
  }
  if (mode === "circuit") {
    const run = readRun(runs, $("player").value);
    $("setup-message").textContent =
      billing(selectedBase("player"), run.stage) +
      (run.titles ? " · " + run.titles + " title wins" : "");
  }
  $("last-replay").hidden = !lastReplay;
  $("record").textContent = record.wins + " WINS / " + record.bouts + " BOUTS";
}
function setMode(value) {
  mode = value;
  if (value === "brawl" && venues[$("venue").value]?.ring)
    $("venue").value = "backstage";
  document.querySelectorAll("[data-mode]").forEach((b) => {
    b.classList.toggle("active", b.dataset.mode === mode);
    b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
  });
  $("format-field").hidden = !["singles", "online"].includes(mode);
  $("drill-field").hidden = mode !== "training";
  $("difficulty-field").hidden = !["royale", "singles", "brawl"].includes(mode);
  $("opponent-card").hidden = ["ground", "circuit"].includes(mode);
  $("venue").disabled = ["ground", "circuit"].includes(mode);
  $("setup-message").textContent = "";
  updateCard();
  updatePlate();
  $("start").textContent =
    {
      brawl: "Start brawl →",
      circuit: "Fight for the title →",
      training: "Start drill →",
      ground: "Enter showground →",
      online: "Create private room →",
    }[mode] ?? "Enter the ring →";
}
function updatePlate() {
  const key =
    mode === "circuit"
      ? circuitCard(
          selectedBase("player"),
          readRun(runs, $("player").value).stage,
        ).venue
      : $("venue").value;
  if (!venues[key]) return;
  setVenuePlate(key);
  document.querySelector(".photo-credit").textContent =
    "VENUE ART  /  " +
    (key === "dome" ? "FRWF SHOWGROUND" : venues[key].name.toUpperCase());
}
function showMovebook() {
  const f = fighters[selectedBase("player")];
  $("move-title").textContent = selectedDesign("player")?.name ?? f.name;
  $("move-stance").textContent =
    motion[selectedDesign("player")?.motion ?? f.id].name +
    " · " +
    f.archetype +
    ". Secure a grapple, hold a direction, then choose a button. Run + Grab whips toward the ropes. When held, Guard + Grab reverses control. At 75 hype, Action in a tie-up calls " +
    f.signature +
    ".";
  const book = $("move-tables");
  book.replaceChildren();
  const axes = [
    [0, 0],
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  const strikes = document.createElement("table");
  strikes.createCaption().textContent = "Standing strikes";
  const strikeHead = strikes.createTHead().insertRow();
  for (const label of [
    "Direction",
    "Punch",
    "Kick",
    "Guard + punch",
    "Guard + kick",
  ]) {
    const c = document.createElement("th");
    c.textContent = label;
    strikeHead.append(c);
  }
  const body = strikes.createTBody();
  axes.forEach(([x, z], i) => {
    const row = body.insertRow();
    row.insertCell().textContent = directions[i];
    for (const guard of [false, true])
      for (const act of ["punch", "kick"])
        row.insertCell().textContent =
          moves[standingStrike(f.id, { x, z, guard, act })].displayName;
  });
  book.append(strikes);
  for (const guard of [false, true]) {
    const heading = document.createElement("h3");
    heading.textContent = guard
      ? "Guard held · alternate throws"
      : "Grapple throws";
    book.append(heading);
    const table = document.createElement("table"),
      head = table.createTHead().insertRow();
    for (const text of ["Direction", "Punch", "Kick", "Grab"]) {
      const th = document.createElement("th");
      th.textContent = text;
      head.append(th);
    }
    const body = table.createTBody();
    axes.forEach(([x, z], i) => {
      const row = body.insertRow();
      row.insertCell().textContent = directions[i];
      for (const act of ["punch", "kick", "grapple"])
        row.insertCell().textContent =
          moves[throwChoice(f.id, { x, z, guard, act })].displayName;
    });
    book.append(table);
  }
  const list = document.createElement("p");
  list.textContent =
    "Strike chain · " +
    f.style.chain.map((id) => moves[id].displayName).join(" → ") +
    "   /   Kicks · " +
    f.kicks.map((id) => moves[id].displayName).join(", ");
  book.append(list);
  const title = document.createElement("h3");
  title.textContent = "Confirmed-hit combos";
  book.append(title);
  const combos = document.createElement("p");
  combos.textContent = Object.entries(recipes)
    .map(([code, r]) => code + " · " + r.name)
    .join("   /   ");
  book.append(combos);
  $("move-list").showModal();
}
let cornerRequest = 0;
async function readCorner() {
  const request = ++cornerRequest,
    key = $("corner-lesson").value;
  $("corner-note").textContent = lessons[key].tip;
  $("corner-source").textContent = "Playbook · checking the corner";
  try {
    const response = await fetch("/api/corner?lesson=" + key, {
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw Error();
    const note = await response.json();
    if (request !== cornerRequest) return;
    $("corner-note").textContent = note.text;
    $("corner-source").textContent = note.source;
  } catch {
    if (request === cornerRequest) $("corner-source").textContent = "Playbook";
  }
}
function openCorner(report = { lesson: "combos", line: "" }) {
  $("corner-lesson").value = report.lesson;
  $("corner-summary").textContent = report.line;
  $("corner-panel").showModal();
  readCorner();
}
function openImpact() {
  const clip = highlights.best;
  if (!clip || !restoreOverlay) return;
  paused = true;
  input.clear();
  showing = { tick: clip.frames[0].tick, hold: 0 };
  arena.snap = true;
  arena.poseTick = null;
  $("overlay").hidden = true;
  $("replay-name").textContent = clip.event.label;
  $("exit-highlight").textContent =
    match.phase === "result" ? "Back to result" : "Back to pause";
  $("replay-strip").hidden = false;
}
function closeImpact() {
  if (!showing) return;
  showing = null;
  $("replay-strip").hidden = true;
  arena.snap = true;
  arena.poseTick = null;
  arena.draw(match, 1 / 60);
  restoreOverlay?.();
}
function runCircuit() {
  const id = $("player").value,
    { stage } = readRun(runs, id);
  play(
    {
      ...card("singles"),
      ...circuitCard(selectedBase("player"), stage),
      format: "standard",
      designs: [selectedDesign("player"), null],
    },
    null,
    { id, stage },
  );
}
function overlay(kicker, title, description, actions = []) {
  $("overlay").classList.toggle("venue-load", title === "Loading the card");
  $("overlay-kicker").textContent = kicker;
  $("overlay-title").textContent = title;
  $("overlay-text").textContent = description;
  $("overlay-actions").replaceChildren();
  actions.forEach(([label, fn]) => {
    const b = document.createElement("button");
    b.className = "overlay-action";
    b.textContent = label;
    b.onclick = fn;
    $("overlay-actions").append(b);
  });
  $("overlay").hidden = false;
}
function switchPage(page) {
  screen = page;
  if (page !== "game") {
    showing = null;
    $("replay-strip").hidden = true;
  }
  $("desk").hidden = page !== "desk";
  $("archive").hidden = page !== "archive";
  $("game").hidden = page !== "game";
  document
    .querySelectorAll("[data-page]")
    .forEach((b) => b.classList.toggle("current", b.dataset.page === page));
}
function leave() {
  epoch++;
  if (ws) {
    ws.onclose = null;
    ws.onmessage = null;
    ws.close();
    ws = null;
  }
  ground?.close();
  ground = null;
  match = null;
  replay = null;
  input.clear();
  music.pause();
  paused = false;
  credit = 0;
  switchPage("desk");
  updateCard();
}
function card(value = mode) {
  const ids = [selectedBase("player"), selectedBase("opponent")];
  if (value === "royale")
    ids.push(
      ...roster
        .filter((f) => unlocked(f, flags) && !ids.includes(f.id))
        .slice(0, 2)
        .map((f) => f.id),
    );
  return {
    ids,
    designs: [selectedDesign("player"), selectedDesign("opponent")],
    format: value === "brawl" ? "brawl" : $("format").value,
    venue: $("venue").value,
    mode: value === "brawl" ? "singles" : value,
    difficulty: $("difficulty").value,
    drill: $("drill").value,
    seed: crypto.getRandomValues(new Uint32Array(1))[0],
  };
}
function hud(m) {
  $("fighters-hud").replaceChildren();
  for (const f of m.players) {
    const box = document.createElement("div");
    box.className = "fighter-ui";
    box.innerHTML =
      '<span class="hud-tag"></span><h3></h3><div class="meter"><i></i></div><div class="meter stam"><i></i></div><span class="fighter-stats"></span>';
    box.querySelector(".hud-tag").textContent =
      f.slot === seat
        ? "PLAYER " + (seat + 1)
        : m.options.mode === "online"
          ? "PLAYER " + (f.slot + 1)
          : "CPU " + f.slot;
    box.querySelector("h3").textContent = displayName(f);
    $("fighters-hud").append(box);
  }
  $("venue-name").textContent = venues[m.options.venue].name;
}
function standingPrompt(m, which) {
  const c = m.standCount,
    beat = Math.floor(c.age / 60),
    offset = c.age % 60;
  if (c.defender !== which || m.players[which].comeback)
    return "Standing ten-count · " + beat + " / 10";
  const cue =
    beat >= 2 && offset >= 36 && offset <= 52 && c.lastBeat !== beat
      ? "ACTION NOW"
      : "Wait for the beat";
  return cue + " · " + c.beats + "/3 to rise · count " + beat;
}
function paintHud() {
  const m = match;
  if (!m) return;
  m.players.forEach((p, i) => {
    const el = $("fighters-hud").children[i];
    if (!el) return;
    const meters = el.querySelectorAll("i");
    meters[0].style.transform = "scaleX(" + p.hp / 100 + ")";
    meters[1].style.transform =
      "scaleX(" +
      p.stamina /
        (balance.stamina.baseCap +
          (p.stats ?? fighters[p.id].stats).stamina *
            balance.stamina.statScale) +
      ")";
    el.querySelector(".fighter-stats").textContent = p.eliminated
      ? "Eliminated"
      : Math.ceil(p.hp) +
        " HP   ·   " +
        Math.floor(p.hype) +
        " HYPE" +
        (m.version >= 2 ? " · " + Math.round(p.poise) + " BAL" : "") +
        (m.options.format === "best-of-three"
          ? " · " + m.score[i] + " FALLS"
          : "");
  });
  const sec =
    m.options.format === "brawl"
      ? Math.floor(m.tick / 60)
      : Math.ceil(Math.max(0, m.limit - m.tick) / 60);
  $("clock").textContent =
    Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
  const event = m.events.at(-1);
  if (event && event.n !== eventsSeen) {
    const fresh = m.events.filter((e) => e.n > eventsSeen && m.tick - e.t < 24);
    eventsSeen = event.n;
    const thump = fresh.some((e) =>
      ["throw", "break", "signature"].includes(e.type),
    );
    if (thump) matImpact(fresh.some((e) => e.type === "break"));
    else if (fresh.some((e) => e.type === "count")) tone(600);
    else {
      const hit = fresh.findLast((e) =>
        ["punch", "kick", "block"].includes(e.type),
      );
      if (hit) matImpact(false, hit.type);
    }
    if (sound && (thump || fresh.some((e) => e.type === "elimination"))) {
      crowd.currentTime = 0;
      crowd.play().catch(() => {});
    }
  }
  $("feed").textContent = event && m.tick - event.t < 48 ? event.label : "";
  const p = m.players[seat] ?? m.players[0],
    d = drills[m.options.drill];
  const range = Math.min(
    ...m.players
      .filter((o) => o !== p && !o.eliminated)
      .map((o) => Math.hypot(p.x - o.x, p.z - o.z)),
  );
  $("range").textContent =
    m.options.mode === "training" ? range.toFixed(1) + " m" : "";
  $("coach").textContent = m.standCount
    ? standingPrompt(m, seat)
    : m.pin?.defender === seat
      ? m.pin.age % 60 >= 39 && m.pin.age % 60 <= 53
        ? "KICK OUT NOW · Action"
        : "Watch the count · wait for the kick-out window"
      : m.options.mode === "training"
        ? d.title +
          "  " +
          m.progress +
          "/" +
          d.goal +
          "   ·   " +
          (p.mode === "grip"
            ? "Tie-up secured. Choose a direction + Punch, Kick or Grab."
            : d.instruction)
        : p.mode === "whipped"
          ? "Off the ropes · Punch or kick close to the opponent for a return strike"
          : p.mode === "perched"
            ? "Top rope · Punch or kick to dive, Action to climb down"
            : p.outside
              ? "Ringside · Move toward the ropes and press Action to re-enter"
              : p.mode === "grip"
                ? "Tie-up · Direction + attack to throw · Run + Grab to whip"
                : p.mode === "thrown" &&
                    p.duration >= 55 &&
                    p.age >= 4 &&
                    p.age <= 12
                  ? "Counter the lift · Grapple"
                  : p.mode === "held"
                    ? "Grab to escape · Guard + Grab to take control"
                    : m.players.some(
                          (f) => f !== p && f.mode === "down" && !f.eliminated,
                        )
                      ? m.options.format === "brawl"
                        ? "Brawl · give them room, watch the recovery"
                        : "Action near a downed opponent to cover"
                      : p.hype >= 75
                        ? "Signature ready · Action at close range"
                        : m.tick < 300
                          ? "Move with WASD · J punch · K kick · L grapple · I guard · E action"
                          : "";
  $("coach").style.borderColor =
    m.pin?.defender === seat && m.pin.age % 60 >= 39 && m.pin.age % 60 <= 53
      ? "#ffc555"
      : "";
}
async function getArena() {
  if (!arena) {
    const { Arena } = await import("./arena.js");
    arena = new Arena($("arena"));
    arena.blood = blood;
  }
  arena.resize();
  return arena;
}
function beginView() {
  if (ws) {
    ws.onclose = null;
    ws.onmessage = null;
    ws.close();
    ws = null;
  }
  ground?.close();
  ground = null;
  match = null;
  showing = null;
  highlights = new Highlight();
  restoreOverlay = null;
  netPrevious = null;
  localPrevious = null;
  $("replay-strip").hidden = true;
  seat = 0;
  eventsSeen = 0;
  recording = [];
  lastInput = "";
  replay = null;
  credit = 0;
  paused = true;
  input.clear();
  switchPage("game");
  $("hud").hidden = false;
  $("feed").textContent = "";
  $("coach").textContent = "";
  overlay(
    "FRWF · RINGFALL II",
    "Loading the card",
    "Preparing the venue and wrestler models.",
    [["Match desk", leave]],
  );
  return ++epoch;
}
function problem(e, token) {
  if (token === epoch)
    overlay(
      "Match desk",
      "Unable to start",
      e?.message || "Match resources are unavailable.",
      [["Return to desk", leave]],
    );
}
async function play(
  options = card(),
  saved = null,
  titleRun = null,
  outing = null,
) {
  const token = beginView();
  campaign = titleRun;
  excursion = outing;
  try {
    setVenuePlate(options.venue);
    const a = await getArena();
    if (token !== epoch) return;
    if (options.mode === "ground") {
      const { openGround } = await import("./showground.js");
      const visit = await openGround(
        a,
        options.ids[0],
        options.designs?.[0],
        visits[$("player").value],
      );
      if (token !== epoch) {
        visit.close();
        return;
      }
      ground = visit;
      $("hud").hidden = true;
    } else {
      const game = createMatch(
        saved?.v === 1 ? { ...options, rules: 1 } : options,
      );
      await a.setCard(
        game.options.ids,
        game.options.venue,
        game.options.designs,
      );
      if (token !== epoch) return;
      match = game;
      hud(game);
      paintHud();
      replay = saved;
      replayIndex = 0;
      replayInput = {};
    }
    paused = false;
    $("overlay").hidden = true;
    frameAt = performance.now();
    if (sound) audio(true);
    tone(780, 0.4);
  } catch (e) {
    problem(e, token);
  }
}
function finish() {
  paused = true;
  const m = match,
    replayed = !!replay,
    online = m.options.mode === "online";
  music.pause();
  if (!replayed && !online) {
    lastReplay = { v: 2, options: m.options, changes: recording };
    storage.set("replay", lastReplay);
    if (m.options.mode !== "training") {
      record.bouts++;
      if (m.result.winner === seat) record.wins++;
      storage.set("record", record);
    }
  }
  const w = m.players[m.result.winner],
    title =
      m.result.method === "Drill complete"
        ? "Drill complete"
        : w
          ? displayName(w) + " wins"
          : "Time expired";
  const actions = [];
  let resultKicker = replayed ? "REPLAY · FINAL" : m.result.method;
  if (campaign && !replayed && !online) {
    const { id, stage } = campaign;
    const won = m.result.winner === 0;
    runs[id] = advanceRun(runs, id, stage, m.result.winner);
    storage.set("circuit", runs);
    resultKicker =
      won && stage + 1 === circuitLength
        ? "FRWF CHAMPION"
        : "Title circuit · bout " + (stage + 1);
    actions.push([
      won
        ? stage + 1 === circuitLength
          ? "Defend the title"
          : "Next opponent"
        : "Retry this bout",
      runCircuit,
    ]);
  }
  if (excursion && !online && !replayed) {
    if (m.result.winner === 0) {
      const seen = visits[excursion].wins;
      if (!seen.includes(m.options.venue)) seen.push(m.options.venue);
      storage.set("showground", visits);
    }
    actions.push(["Return to showground", () => play(card("ground"))]);
  }
  if (!online) {
    if (!campaign)
      actions.push(["Rematch", () => play(m.options, null, null, excursion)]);
    if (lastReplay)
      actions.push([
        "Watch replay",
        () => play(lastReplay.options, lastReplay),
      ]);
  }
  if (highlights.best) actions.push(["Impact replay", openImpact]);
  actions.push(["Corner coach", () => openCorner(review(m, seat))]);
  actions.push(["Match desk", leave]);
  restoreOverlay = () =>
    overlay(
      resultKicker,
      title,
      Math.ceil(m.tick / 60) +
        " seconds · " +
        m.players
          .map((p) => displayName(p) + " " + p.hits + " hits")
          .join(" / "),
      actions,
    );
  restoreOverlay();
  paintHud();
  if (
    autoReplay &&
    !online &&
    !replayed &&
    m.result.method === "Knockout" &&
    highlights.best &&
    m.tick - highlights.best.event.t < 7
  )
    openImpact();
}
function pause() {
  if (showing) {
    closeImpact();
    return;
  }
  if (screen !== "game" || (!match && !ground) || match?.phase === "result")
    return;
  if (ws) {
    overlay(
      "Private room",
      "Live match",
      "The room clock continues while this menu is open.",
      [
        [
          "Return",
          () => {
            $("overlay").hidden = true;
          },
        ],
        ["Leave match", leave],
      ],
    );
    return;
  }
  if (paused) {
    paused = false;
    input.clear();
    $("overlay").hidden = true;
    frameAt = performance.now();
    return;
  }
  paused = true;
  input.clear();
  restoreOverlay = () =>
    overlay("FRWF · RINGFALL II", "Paused", "", [
      ...(highlights.best ? [["Impact replay", openImpact]] : []),
      ["Resume", pause],
      ...(excursion
        ? [["Return to showground", () => play(card("ground"))]]
        : []),
      ["Controls", () => $("help").showModal()],
      ["Match desk", leave],
    ]);
  restoreOverlay();
}
function groundPrompt(venue) {
  const booking = venueBooking(selectedBase("player"), venue),
    wins = visits[$("player").value]?.wins ?? [];
  return (
    venues[venue].name +
    " · " +
    fighters[booking.ids[1]].name +
    " · " +
    (booking.format === "brawl" ? "Brawl" : "One on one") +
    " · " +
    (wins.includes(venue) ? "Rematch" : "Action to challenge") +
    " · " +
    wins.length +
    "/5 venues won"
  );
}
function frame(now) {
  const dt = Math.min(0.12, (now - frameAt) / 1000);
  frameAt = now;
  if (screen === "game" && showing) {
    const clip = highlights.best;
    const end = clip.frames.at(-1).tick,
      distance = Math.abs(showing.tick - clip.event.t);
    showing.tick = Math.min(end, showing.tick + dt * (distance < 10 ? 17 : 39));
    arena.draw(highlights.at(showing.tick), dt, clip.event);
    if (showing.tick >= end && (showing.hold += dt) > 0.55) closeImpact();
  }
  if (screen === "game" && !paused) {
    credit = Math.min(credit + dt, 0.16);
    while (credit >= DT && !paused) {
      credit -= DT;
      if (ground) {
        const venue = ground.move(input.sample());
        $("coach").textContent = ground.near
          ? groundPrompt(ground.near.id)
          : "Showground · Move with WASD, hold Shift to run. Find a marked entrance.";
        if (venue) {
          $("venue").value = venue;
          const key = $("player").value,
            prior = visits[key] ?? { wins: [] };
          visits[key] = { ...prior, last: venue };
          storage.set("showground", visits);
          play(
            {
              ...card("singles"),
              ...venueBooking(selectedBase("player"), venue),
              designs: [selectedDesign("player"), null],
            },
            null,
            null,
            key,
          );
          break;
        }
      } else if (match) {
        if (ws) {
          if (ws.readyState === 1) {
            const c = cleanInput(input.sample()),
              packed = JSON.stringify(c);
            if (c.act || packed !== lastInput || now - lastNet > 900) {
              ws.send(JSON.stringify({ ...c, seq: ++netSeq }));
              lastNet = now;
              lastInput = packed;
            }
          }
          break;
        }
        let cmd;
        if (replay) {
          while (
            replayIndex < replay.changes.length &&
            replay.changes[replayIndex][0] === match.tick
          )
            replayInput = replay.changes[replayIndex++][1];
          cmd = replayInput;
        } else {
          cmd = cleanInput(input.sample());
          const packed = JSON.stringify(cmd);
          if (packed !== lastInput) {
            recording.push([match.tick, cmd]);
            lastInput = packed;
          }
        }
        if (credit < DT)
          localPrevious = {
            ...match,
            players: match.players.map((p) => ({ ...p })),
            events: [...match.events],
            table: { ...match.table },
          };
        step(match, { 0: cmd });
        highlights.record(match);
        if (match.phase === "result") finish();
      }
    }
    if (ground) arena.draw(ground.m, dt);
    else if (match) {
      const previous = ws ? netPrevious : localPrevious;
      const visual =
        previous && match.phase === "live"
          ? sampleFrame(
              previous,
              match,
              previous.tick + (ws ? (now - netArrival) * 0.06 : credit / DT),
            )
          : match;
      arena.draw(visual, dt);
      if (serial++ % 3 === 0) paintHud();
    }
  }
  requestAnimationFrame(frame);
}
async function online(existing) {
  const token = beginView();
  campaign = null;
  try {
    let code = existing,
      host = null;
    if (!code) {
      const response = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(card("online")),
      });
      if (response.status !== 201)
        throw Error(
          "Private rooms require the Cloudflare game server. Run npm run dev:edge to play locally with two browsers.",
        );
      ({ code, host } = await response.json());
    }
    if (token !== epoch) return;
    const join = new URL(location.href);
    join.search = "";
    join.hash = "";
    join.searchParams.set("room", code);
    const socketURL = new URL("/api/rooms/" + code, location.href);
    socketURL.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    socketURL.searchParams.set("v", "2");
    if (host) socketURL.searchParams.set("host", host);
    const socket = new WebSocket(socketURL);
    ws = socket;
    netSeq = 0;
    let loaded = false,
      latest = null;
    overlay("Private room", "Waiting for opponent", join.href, [
      [
        "Copy invite",
        async () => {
          try {
            await navigator.clipboard.writeText(join.href);
            $("overlay-text").textContent =
              "Invite copied. Waiting for the other player.";
          } catch {
            $("overlay-text").textContent = join.href;
          }
        },
      ],
      ["Match desk", leave],
    ]);
    socket.onmessage = async (e) => {
      if (token !== epoch) return;
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === "seat") {
          seat = msg.slot;
          return;
        }
        if (msg.type === "start") {
          latest = msg.match;
          const a = await getArena();
          await a.setCard(
            msg.match.options.ids,
            msg.match.options.venue,
            msg.match.options.designs,
          );
          if (token !== epoch) return;
          match = latest;
          loaded = true;
          hud(match);
          paused = false;
          $("overlay").hidden = true;
          frameAt = performance.now();
          tone(780, 0.3);
          if (match.phase === "result") finish();
        }
        if (msg.type === "frame" || msg.type === "sample") {
          netPrevious = latest;
          netArrival = performance.now();
          latest =
            msg.type === "frame" ? msg.match : readFrame(latest, msg.frame);
          highlights.record(latest);
          if (loaded) {
            match = latest;
            if (match.phase === "result") finish();
          }
        }
      } catch (error) {
        problem(error, token);
      }
    };
    socket.onerror = () =>
      problem(
        Error(
          "Could not join this room. Check the invite and the game server.",
        ),
        token,
      );
    socket.onclose = () => {
      if (token === epoch && latest?.phase !== "result") {
        paused = true;
        overlay("Private room", "Room closed", "The connection ended.", [
          ["Match desk", leave],
        ]);
      }
    };
  } catch (e) {
    problem(e, token);
  }
}
async function openArchive() {
  switchPage("archive");
  if ($("gallery").childElementCount) return;
  try {
    const list = await (await fetch("/archive/manifest.json")).json();
    for (const item of list) {
      const fig = document.createElement("figure"),
        img = new Image(),
        cap = document.createElement("figcaption");
      img.src = item.url;
      img.loading = "lazy";
      img.alt = item.title;
      cap.textContent = item.title;
      fig.append(img, cap);
      $("gallery").append(fig);
    }
  } catch {
    $("gallery").textContent = "Archive unavailable.";
  }
}
Object.entries(venues).forEach(([id, v]) => option($("venue"), id, v.name));
Object.entries(drills).forEach(([id, d]) => option($("drill"), id, d.title));
fillRoster();
setMode("singles");
$("audio").textContent = sound ? "Sound on" : "Sound off";
$("audio").setAttribute("aria-pressed", String(sound));
for (const b of document.querySelectorAll("[data-mode]"))
  b.onclick = () => setMode(b.dataset.mode);
for (const b of document.querySelectorAll("[data-page]"))
  b.onclick = () => (b.dataset.page === "archive" ? openArchive() : leave());
$("player").onchange = $("opponent").onchange = () => {
  updateCard();
  updatePlate();
};
$("venue").onchange = updatePlate;
$("home").onclick = (e) => {
  e.preventDefault();
  leave();
};
$("audio").onclick = () => audio(!sound);
$("last-replay").onclick = () => {
  if (lastReplay) play(lastReplay.options, lastReplay);
};
$("quick").onclick = () => play(card("singles"));
$("start").onclick = () =>
  mode === "online" ? online() : mode === "circuit" ? runCircuit() : play();
for (const [key, lesson] of Object.entries(lessons))
  $("corner-lesson").add(new Option(lesson.title, key));
$("move-coach").onclick = () => openCorner();
$("corner-lesson").onchange = readCorner;
$("close-corner").onclick = () => $("corner-panel").close();
$("practice-note").onclick = () => {
  const drill = lessons[$("corner-lesson").value].drill;
  $("corner-panel").close();
  if ($("move-list").open) $("move-list").close();
  setMode("training");
  $("drill").value = drill;
  play({
    ...card("training"),
    venue: drill === "whip" ? "dome" : $("venue").value,
  });
};
$("open-moves").onclick = showMovebook;
$("close-moves").onclick = () => $("move-list").close();
$("exit-highlight").onclick = closeImpact;
$("auto-replay").checked = autoReplay;
$("auto-replay").onchange = (e) => {
  autoReplay = e.target.checked;
  storage.set("autoReplay", autoReplay);
};
$("impact-blood").checked = blood;
$("impact-blood").onchange = (e) => {
  blood = e.target.checked;
  storage.set("blood", blood);
  if (arena) arena.blood = blood;
};
installCreator(customs, fillRoster, updateCard);
$("pause").onclick = pause;
$("controls").onclick = () => $("help").showModal();
$("close-help").onclick = () => $("help").close();
let codeBuffer = "";
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("help").open) {
    if (screen === "game") pause();
    return;
  }
  if (screen !== "desk" || e.repeat) return;
  const key =
    { ArrowUp: "u", ArrowDown: "d", ArrowLeft: "l", ArrowRight: "r" }[e.key] ??
    e.key.toLowerCase();
  codeBuffer = (codeBuffer + key).slice(-10);
  const keyFlag = unlockCode(codeBuffer);
  if (keyFlag && !flags[keyFlag]) {
    flags[keyFlag] = true;
    storage.set("unlocks", flags);
    fillRoster();
    $("setup-message").textContent =
      keyFlag === "mike"
        ? "Mike McMahan unlocked."
        : "Young wrestlers unlocked.";
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && screen === "game" && !paused && !ws) pause();
  input.clear();
});
const invite = new URLSearchParams(location.search).get("room");
if (invite && /^[0-9a-f-]{36}$/.test(invite)) online(invite);
requestAnimationFrame(frame);
