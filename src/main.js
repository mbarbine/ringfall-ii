import {
  roster,
  fighters,
  venues,
  drills,
  unlocked,
  unlockCode,
  balance,
} from "./league.js";
import { createMatch, step, DT, cleanInput } from "./simulation.js";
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
function matImpact(throughTable) {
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
  filter.frequency.setValueAtTime(throughTable ? 4400 : 1700, now);
  filter.frequency.exponentialRampToValueAtTime(180, now + 0.27);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(
    throughTable ? 0.56 : 0.32,
    now + 0.005,
  );
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
  noise.connect(filter).connect(gain).connect(audioCtx.destination);
  noise.start(now);
  tone(throughTable ? 113 : 91, 0.27);
}
function option(select, val, label) {
  select.add(new Option(label, val));
}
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
    select.value = value;
  }
  updateCard();
}
function updateCard() {
  for (const [field, s] of [
    ["player", "a"],
    ["opponent", "b"],
  ]) {
    const f = fighters[$(field).value];
    if (!f) continue;
    const el = $("portrait-" + s);
    el.style.backgroundImage =
      'url("' + (f.portrait?.url ?? "/archive/tournament-opening.png") + '")';
    el.style.backgroundPosition = f.portrait?.position ?? "center";
    $("bio-" + s).textContent = f.archetype + " · " + f.signature;
  }
  $("last-replay").hidden = !lastReplay;
  $("record").textContent = record.wins + " WINS / " + record.bouts + " BOUTS";
}
function setMode(value) {
  mode = value;
  document.querySelectorAll("[data-mode]").forEach((b) => {
    b.classList.toggle("active", b.dataset.mode === mode);
    b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
  });
  $("drill-field").hidden = mode !== "training";
  $("difficulty-field").hidden = !["royale", "singles"].includes(mode);
  $("opponent-card").hidden = mode === "ground";
  $("venue").disabled = mode === "ground";
  $("start").textContent =
    {
      training: "Start drill →",
      ground: "Enter showground →",
      online: "Create private room →",
    }[mode] ?? "Enter the ring →";
}
function overlay(kicker, title, description, actions = []) {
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
  const ids = [$("player").value, $("opponent").value];
  if (value === "royale")
    ids.push(
      ...roster
        .filter((f) => unlocked(f, flags) && !ids.includes(f.id))
        .slice(0, 2)
        .map((f) => f.id),
    );
  return {
    ids,
    venue: $("venue").value,
    mode: value,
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
    box.querySelector("h3").textContent = fighters[f.id].name;
    $("fighters-hud").append(box);
  }
  $("venue-name").textContent = venues[m.options.venue].name;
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
          fighters[p.id].stats.stamina * balance.stamina.statScale) +
      ")";
    el.querySelector(".fighter-stats").textContent = p.eliminated
      ? "Eliminated"
      : Math.ceil(p.hp) + " HP   ·   " + Math.floor(p.hype) + " HYPE";
  });
  const sec = Math.ceil((m.limit - m.tick) / 60);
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
    else if (fresh.some((e) => ["punch", "kick", "block"].includes(e.type)))
      tone(110);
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
  $("coach").textContent =
    m.pin?.defender === seat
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
            ? "Tie-up secured. Punch or kick to throw."
            : d.instruction)
        : p.mode === "perched"
          ? "Top rope · Punch or kick to dive, Action to climb down"
          : p.outside
            ? "Ringside · Move toward the ropes and press Action to re-enter"
            : p.mode === "grip"
              ? "Tie-up secured · Punch or kick to throw"
              : p.mode === "held"
                ? "Grapple now to reverse"
                : m.players.some(
                      (f) => f !== p && f.mode === "down" && !f.eliminated,
                    )
                  ? "Action near a downed opponent to cover"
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
async function play(options = card(), saved = null) {
  const token = beginView();
  try {
    const a = await getArena();
    if (token !== epoch) return;
    if (options.mode === "ground") {
      const { openGround } = await import("./showground.js");
      const visit = await openGround(a, options.ids[0]);
      if (token !== epoch) {
        visit.close();
        return;
      }
      ground = visit;
      $("hud").hidden = true;
    } else {
      const game = createMatch(options);
      await a.setCard(options.ids, options.venue);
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
    lastReplay = { v: 1, options: m.options, changes: recording };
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
          ? fighters[w.id].name + " wins"
          : "Time expired";
  const actions = [];
  if (!online) {
    actions.push(["Rematch", () => play(m.options)]);
    if (lastReplay)
      actions.push([
        "Watch replay",
        () => play(lastReplay.options, lastReplay),
      ]);
  }
  actions.push(["Match desk", leave]);
  overlay(
    replayed ? "REPLAY · FINAL" : m.result.method,
    title,
    Math.ceil(m.tick / 60) +
      " seconds · " +
      m.players
        .map((p) => fighters[p.id].name + " " + p.hits + " hits")
        .join(" / "),
    actions,
  );
  paintHud();
}
function pause() {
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
  overlay("FRWF · RINGFALL II", "Paused", "", [
    ["Resume", pause],
    ["Controls", () => $("help").showModal()],
    ["Match desk", leave],
  ]);
}
function frame(now) {
  const dt = Math.min(0.12, (now - frameAt) / 1000);
  frameAt = now;
  if (screen === "game" && !paused) {
    credit = Math.min(credit + dt, 0.16);
    while (credit >= DT && !paused) {
      credit -= DT;
      if (ground) {
        const venue = ground.move(input.sample());
        $("coach").textContent = ground.near
          ? venues[ground.near.id].name + " · Action to enter"
          : "Showground · Move with WASD, hold Shift to run. Find a marked entrance.";
        if (venue) {
          $("venue").value = venue;
          play({ ...card("singles"), venue });
          break;
        }
      } else if (match) {
        if (ws) {
          if (now - lastNet > 24 && ws.readyState === 1) {
            ws.send(JSON.stringify({ ...input.sample(), seq: ++netSeq }));
            lastNet = now;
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
        step(match, { 0: cmd });
        if (match.phase === "result") finish();
      }
    }
    if (ground) arena.draw(ground.m, dt);
    else if (match) {
      arena.draw(match, dt);
      if (serial++ % 3 === 0) paintHud();
    }
  }
  requestAnimationFrame(frame);
}
async function online(existing) {
  const token = beginView();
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
          await a.setCard(msg.match.options.ids, msg.match.options.venue);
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
        if (msg.type === "frame") {
          latest = msg.match;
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
      if (token === epoch && match?.phase !== "result") {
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
$("player").onchange = $("opponent").onchange = updateCard;
$("home").onclick = (e) => {
  e.preventDefault();
  leave();
};
$("audio").onclick = () => audio(!sound);
$("last-replay").onclick = () => {
  if (lastReplay) play(lastReplay.options, lastReplay);
};
$("quick").onclick = () => play(card("singles"));
$("start").onclick = () => (mode === "online" ? online() : play());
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
