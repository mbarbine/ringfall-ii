// src/exhibition.js
import { exchangeLabel } from "./exchange.js";
import { angles, cycle } from "./director.js";
import { poseCard } from "./ensemble.js";
import { Arena } from "./arena.js";
import { fighters, roster, venues } from "./league.js";
import { Tabletop, supportsAR } from "./tabletop.js";
import { HZ } from "./simulation.js";
import { Recorder } from "./recorder.js";
import { soundEvents, toneAt } from "./sound.js";
import { crowdHeat } from "./crowd.js";
import { sampleFrame } from "./broadcast.js";

const $ = id => document.getElementById(id);
const url = new URL(location.href);
const arena = new Arena($("view"), true);
try {
  arena.blood=localStorage.getItem("ringfall2.blood") !== "false";
  if (JSON.parse(localStorage.getItem("ringfall2.settings"))?.reduced)
    arena.configure("auto",true);
} catch { arena.blood=false; }
const table = new Tabletop(arena);
const getId = (key, fallback) => {
  const id = url.searchParams.get(key);
  return Object.hasOwn(fighters, id) ? id : fallback;
};
const selected = url.searchParams.get("venue");
const options = {
  rules: ["7","8","9","10","11","12","13","14","15","16","17","18"].includes(url.searchParams.get("rules")) ? Number(url.searchParams.get("rules")) : undefined,
  ids: [getId("a","beer_bandit_bill"), getId("b","atlas")],
  venue: Object.hasOwn(venues, selected) ? selected : "dome",
  difficulty: "hard", seed: Number(url.searchParams.get("seed") ?? crypto.getRandomValues(new Uint32Array(1))[0]) >>> 0,
};
const cheers = new Audio("/audio/frwf-crowd.ef8d497c5c43.mp3");
let tape, m, prior, clock, debt, audio, sound = false, paused = false;
let loading = true, requesting = false, available = false, speed = 1;

function pause(value) {
  paused = value;
  if (paused) {
    prior = null;
    debt = 0;
    cheers.pause();
  }
  $("pause").textContent = paused ? "Resume" : "Pause";
}
function restart() {
  tape = new Recorder(options);
  m = tape.match;
  clock = prior = null;
  debt = 0;
  arena.snap = true;
  arena.poseTick = null;
  pause(false);
  $("pause").disabled = false;
  $("moments").length = 1;
  $("call").textContent = "";
  cheers.pause();
}
function placement() {
  $("tabletop").hidden = !available || !venues[options.venue].ring;
  $("note").textContent = !$("tabletop").hidden
    ? "Aim at a level surface and tap the orange ring to start a 0.8 m match."
    : venues[options.venue].name + " · CPU vs CPU · Hard";
}
async function book(openTick = 0) {
  loading = true;
  for (const button of document.querySelectorAll("button, input, select")) button.disabled = true;
  cheers.pause();
  $("call").textContent = "Loading the ring…";
  try {
    await arena.setCard(options.ids,options.venue);
    arena.inspect = undefined;
    $("camera").textContent = "Close-up";
    restart();
    $("left").textContent = fighters[options.ids[0]].name;
    $("right").textContent = fighters[options.ids[1]].name;
    $("seed").textContent = "SEED " + options.seed;
    url.searchParams.set("a", options.ids[0]);
    url.searchParams.set("b", options.ids[1]);
    url.searchParams.set("venue", options.venue);
    url.searchParams.set("seed", options.seed);
    url.searchParams.set("rules", m.version);
    if(openTick>0) url.searchParams.set("tick",openTick);
    else url.searchParams.delete("tick");
    history.replaceState(null, "", url);
    for (const button of document.querySelectorAll("button, input, select")) button.disabled = false;
    loading = false;
    if(openTick>0) {
      // Run from the bell to reproduce the same CPU decisions, then warm
      // the final pose history as for a manual seek. Never trust URL state.
      while (m.tick < openTick && !m.result) tape.advance();
      seek(m.tick);
      pause(false);
    }
    placement();
  } catch {
    $("call").textContent = "Couldn’t load this card. Try a new matchup.";
    $("next").disabled = false;
  }
}
function time(t) {
  const sec = Math.floor(t / HZ);
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2,"0");
}
function update() {
  $("time").textContent = time(m.tick);
  $("frame").textContent = m.tick + " · 60 Hz";
  $("seek").max = tape.length;
  $("seek").value = m.tick;
  $("prev").disabled = !m.tick;
  $("step").disabled = $("pause").disabled = !!m.result;
  for (let i = $("moments").length - 1; i < tape.moments.length; i++) {
    const event = tape.moments[i];
    $("moments").add(new Option(time(event.tick) + " · " + event.label, event.tick));
  }
  $("moments").disabled = tape.moments.length === 0;
  for (const f of m.players) $("hp" + f.slot).value = f.hp;
  const last = m.events.at(-1);
  const subject = m.players[arena.inspect];
  if (subject && !table.session) {
    $("call").textContent = fighters[subject.id].name + (paused ? " · Paused" : "");
  } else if (m.result) {
    $("call").textContent = m.result.winner == null ? "Draw" :
      fighters[options.ids[m.result.winner]].name + " · " + m.result.method;
  } else $("call").textContent = paused ? "Paused" : last && m.tick - last.t < 52 ? exchangeLabel(last) : "";
}
function draw(now, frame) {
  if (loading) return;
  if (frame && !table.placement) return table.scan(frame);
  if (!frame && (requesting || table.session)) return;
  const dt = clock == null ? 0 : Math.max(0, Math.min(.15, (now - clock) / 1000));
  clock = now;
  if (!paused && !m.result) debt += dt * HZ * speed;
  while (!paused && !m.result && debt >= 1) {
    prior = { ...m, pin: m.pin && { ...m.pin }, players: m.players.map(f => ({ ...f })) };
    const events = tape.advance();
    if (sound && events.length && soundEvents(audio,events)) {
      cheers.volume = .19 + crowdHeat(m.events,m.tick)*.004;
      cheers.currentTime = 0;
      cheers.play().catch(()=>{});
    }
    if (sound && m.result) toneAt(audio,780,.6);
    debt--;
  }
  const view = paused || m.result || !prior ? m : sampleFrame(prior, m, prior.tick + debt);
  arena.draw(view, paused ? 0 : dt*speed, null, frame ? table : null);
  update();
}
function seek(tick) {
  if (loading || table.session) return;
  pause(true);
  if (tick > tape.length && !m.result) tape.advance();
  // Warm the same short transition and joint history used at full speed.
  const start = Math.max(0,tick - 22);
  m = tape.seek(start);
  prior = clock = null;
  debt = 0;
  arena.snap = true;
  arena.poseTick = null;
  for (const [i, actor] of arena.actors.entries()) {
    actor.transition.mode = null;
    actor.transition.tick = -99;
    actor.tipTick = actor.kickTick = undefined;
    actor.lastGround = null;
    actor.root.rotation.y = m.players[i].angle;
  }
  while (m.tick < tick && !m.result) {
    poseCard(arena.actors,m,arena.blood);
    tape.advance();
  }
  update();
}
$("seek").oninput = e => seek(e.target.valueAsNumber);
$("prev").onclick = () => seek(m.tick - 1);
$("step").onclick = () => seek(m.tick + 1);
$("moments").onchange = e => {
  if (!e.target.value) return;
  seek(Math.max(0,Number(e.target.value) - 70));
  e.target.value = "";
  pause(false);
};
$("next").onclick = () => {
  const [a,b,seed,v] = crypto.getRandomValues(new Uint32Array(4));
  const first = a % roster.length;
  const second = (first + 1 + b % (roster.length - 1)) % roster.length;
  options.ids = [roster[first].id,roster[second].id];
  const choices = Object.keys(venues).filter(id => id !== options.venue);
  options.venue = choices[v % choices.length];
  options.seed = seed;
  options.rules = undefined;
  book();
};
$("view-angle").onclick = () => {
  arena.inspect = undefined;
  arena.angle = cycle(angles,arena.angle ?? "Auto");
  arena.snap = true;
  $("camera").textContent = "Close-up";
  $("view-angle").textContent = "Cam · "+arena.angle;
  update();
};
$("camera").onclick = () => {
  arena.inspect = arena.inspect == null ? 0 : arena.inspect === 0 ? 1 : undefined;
  $("camera").textContent = ["Other corner","Ringside"][arena.inspect] ?? "Close-up";
  update();
};
$("speed").onclick = () => {
  speed = speed === 1 ? .5 : speed === .5 ? .25 : 1;
  $("speed").textContent = speed+"×";
};
$("pause").onclick = () => { pause(!paused); update(); };
$("audio").onclick = async () => {
  if (!sound) {
    try {
      audio ??= new AudioContext();
      await audio.resume();
      toneAt(audio,780,.24);
    } catch { $("audio").textContent = "Audio unavailable"; return; }
  } else cheers.pause();
  sound = !sound;
  $("audio").textContent = sound ? "Sound on" : "Sound off";
  $("audio").setAttribute("aria-pressed", String(sound));
};
$("replay").onclick = ()=>{
  url.searchParams.delete("tick");
  history.replaceState(null,"",url);
  restart();
  // Reset the scrubber in the click handler, even while a frame is pending.
  update();
};
let restoreLink;
$("share").onclick=async()=>{
  const button=$("share");
  const at=new URL(url);
  at.searchParams.set("tick",m.tick);
  try {
    await navigator.clipboard.writeText(at.href);
    button.textContent="Copied";
  } catch {
    history.replaceState(null,"",at);
    button.textContent="In URL";
  }
  clearTimeout(restoreLink);
  restoreLink=setTimeout(()=>{button.textContent="Link";},2000);
};
supportsAR(navigator.xr, window.isSecureContext).then(ok => { available = ok; placement(); });
$("tabletop").onclick = async () => {
  if (requesting || table.session || loading) return;
  requesting = true;
  $("tabletop").disabled = true;
  try {
    await table.start(navigator.xr, restart, () => {
      clock = null;
      $("tabletop").disabled = false;
    });
  } catch {
    $("note").textContent = "AR unavailable or declined. The ringside view is still available.";
    $("tabletop").disabled = false;
  } finally { requesting = false; }
};
arena.renderer.setAnimationLoop(draw);
const openTick=Number(url.searchParams.get("tick"));
book(Number.isSafeInteger(openTick) && openTick>0 && openTick<=300*HZ ? openTick : 0);
