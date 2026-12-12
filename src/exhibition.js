// src/exhibition.js
import { Arena } from "./arena.js";
import { fighters, roster } from "./league.js";
import { Tabletop, supportsAR } from "./tabletop.js";
import { createMatch, step, HZ } from "./simulation.js";
import { sampleFrame } from "./broadcast.js";

const $ = id => document.getElementById(id);
const url = new URL(location.href);
const arena = new Arena($("view"), true);
try { arena.blood = localStorage.getItem("ringfall2.blood") !== "false"; } catch { arena.blood = false; }
const table = new Tabletop(arena);
const getId = (key, fallback) => {
  const id = url.searchParams.get(key);
  return Object.hasOwn(fighters, id) ? id : fallback;
};
const options = {
  ids: [getId("a", "beer_bandit_bill"), getId("b", "atlas")],
  difficulty: "hard", seed: Number(url.searchParams.get("seed") ?? 17) >>> 0,
};
let m, prior, clock, debt, paused = false, loading = true, requesting = false;

function restart() {
  m = createMatch(options);
  clock = prior = null;
  debt = 0;
  arena.snap = true;
  arena.poseTick = null;
  paused = false;
  $("pause").textContent = "Pause";
  $("pause").disabled = false;
  $("call").textContent = "";
}

async function book() {
  loading = true;
  for (const button of document.querySelectorAll("button")) button.disabled = true;
  $("call").textContent = "Loading the ring…";
  try {
    await arena.setCard(options.ids, "dome");
    restart();
    $("left").textContent = fighters[options.ids[0]].name;
    $("right").textContent = fighters[options.ids[1]].name;
    $("seed").textContent = "SEED " + options.seed;
    url.searchParams.set("a", options.ids[0]);
    url.searchParams.set("b", options.ids[1]);
    url.searchParams.set("seed", options.seed);
    history.replaceState(null, "", url);
    for (const button of document.querySelectorAll("button")) button.disabled = false;
    loading = false;
  } catch {
    $("call").textContent = "Couldn’t load this card. Try a new matchup.";
    $("next").disabled = false;
  }
}

function update() {
  const time = Math.floor(m.tick / HZ);
  $("time").textContent = Math.floor(time / 60) + ":" + String(time % 60).padStart(2, "0");
  for (const f of m.players) $("hp" + f.slot).value = f.hp;
  const last = m.events.at(-1);
  if (m.result) {
    $("pause").disabled = true;
    $("call").textContent = m.result.winner == null ? "Draw" :
      fighters[options.ids[m.result.winner]].name + " · " + m.result.method;
  } else $("call").textContent = paused ? "Paused" : last && m.tick - last.t < 52 ? last.label : "";
}

function draw(now, frame) {
  if (loading) return;
  if (frame && !table.placement) return table.scan(frame);
  if (!frame && (requesting || table.session)) return;
  const dt = clock == null ? 0 : Math.max(0, Math.min(0.15, (now - clock) / 1000));
  clock = now;
  if (!paused && !m.result) debt += dt * HZ;
  while (!m.result && debt >= 1) {
    prior = { ...m, pin: m.pin && { ...m.pin }, players: m.players.map(f => ({ ...f })) };
    step(m);
    debt--;
  }
  const view = m.result || !prior ? m : sampleFrame(prior, m, prior.tick + debt);
  arena.draw(view, dt, null, frame ? table : null);
  update();
}
$("next").onclick = () => {
  const [a, b, seed] = crypto.getRandomValues(new Uint32Array(3));
  const first = a % roster.length;
  const second = (first + 1 + b % (roster.length - 1)) % roster.length;
  options.ids = [roster[first].id, roster[second].id];
  options.seed = seed;
  book();
};
$("pause").onclick = () => {
  paused = !paused;
  $("pause").textContent = paused ? "Resume" : "Pause";
  update();
};
$("replay").onclick = restart;
const note = "Aim at a level surface and tap the orange ring to start a 0.8 m match.";
supportsAR(navigator.xr, window.isSecureContext).then(ok => {
  if (!ok) return;
  $("tabletop").hidden = false;
  $("note").textContent = note;
});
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
book();
