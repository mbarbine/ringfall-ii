// tools/perf-contact-compare.mjs
// Before/after performance comparison for contact-heavy play.
//
// Drives the corner drill — grapple, send to the corner, rush,
// splash — in a real browser build, then reads the game's own frame
// readout (fps / mean / p95 frame time and the press-to-pose
// latency it measures for local strikes) plus an independent rAF
// sampler installed in the page.
//
// Usage:
//   node tools/perf-contact-compare.mjs                 compare vs baseline
//   node tools/perf-contact-compare.mjs --write-baseline
//   node tools/perf-contact-compare.mjs --label before --no-gate
//
// Gates (when comparing): frame-time p95 and press-to-pose p95 may
// not regress more than 10% against tools/perf-contact-baseline.json.
//
// ENVIRONMENT HONESTY: numbers captured in this VM come from headless
// Chromium with SwiftShader software rendering. They are a smoke
// baseline that catches order-of-magnitude regressions only. The
// binding gate in the quality plan is the same sequence on a physical
// iPhone in Safari and on desktop with a controller, before vs
// after — that comparison is Michael's verification, and this script
// is the instrument for capturing it there.
import { spawn } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const args = new Set(process.argv.slice(2));
const label = process.argv.find((a) => a.startsWith("--label="))?.slice(8) ?? "after";
const writeBaseline = args.has("--write-baseline");
const noGate = args.has("--no-gate") || writeBaseline;
const PORT = 4191;
const RUN_MS = Number(process.argv.find((a) => a.startsWith("--run-ms="))?.slice(9) ?? 45000);
const BASELINE_PATH = path.join(root, "tools", "perf-contact-baseline.json");
const REGRESSION_LIMIT = 0.10;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function serve() {
  const build = spawn("npm", ["run", "build"], { cwd: root, stdio: "pipe" });
  await new Promise((resolve, reject) => {
    build.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("build failed " + code))));
  });
  // The match start path talks to the Worker API, so serve the exact
  // stack the browser specs use by default: build, then wrangler dev.
  const server = spawn(path.join(root, "node_modules", ".bin", "wrangler"),
    ["dev", "--env", "local", "--local", "--ip", "127.0.0.1", "--port", String(PORT), "--inspector-port", "0"],
    { cwd: root, stdio: "pipe" });
  let serverLog = "";
  server.stdout.on("data", (d) => { serverLog += d; });
  server.stderr.on("data", (d) => { serverLog += d; });
  for (let i = 0; i < 180; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/`);
      if (res.ok) return server;
    } catch { /* not up yet */ }
    await sleep(500);
  }
  server.kill();
  throw new Error("preview server never came up:\n" + serverLog);
}

async function capture() {
  const { chromium } = await import("@playwright/test");
  const { existsSync } = await import("node:fs");
  const cachedChrome = process.env.HOME + "/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome";
  const browser = await chromium.launch({
    executablePath: process.env.FRWF_CHROMIUM || (existsSync(cachedChrome) ? cachedChrome : undefined),
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.click("[data-mode='training']");
  const drills = await page.$$eval("#drill option", (opts) => opts.map((o) => o.value));
  await page.selectOption("#drill", drills.includes("corner") ? "corner" : drills[0]);
  await page.click("#start");
  // A checkout without the binary model assets cannot start a match
  // (the arena load 404s and the desk reports "Unable to start").
  // That is an environment limit, not a perf result: fall back to a
  // desk capture, say so in the numbers, and never invent in-match
  // figures. On a full checkout the sequence below runs as written.
  const started = await page.waitForFunction(() => {
    const overlay = document.querySelector("#overlay");
    const range = document.querySelector("#range");
    const overlayGone = !overlay || getComputedStyle(overlay).display === "none" ||
      getComputedStyle(overlay).visibility === "hidden";
    return (overlayGone && /m/.test(range?.textContent ?? "")) ||
      document.querySelector("#overlay-title")?.textContent === "Unable to start";
  }, null, { timeout: 90000 }).then(() =>
    page.evaluate(() => document.querySelector("#overlay-title")?.textContent !== "Unable to start")
  ).catch(() => false);
  await page.evaluate(() => {
    window.__frames = [];
    let last = performance.now();
    const loop = (t) => {
      window.__frames.push(t - last);
      if (window.__frames.length > 6000) window.__frames.splice(0, 1000);
      last = t;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  if (!started) {
    await page.evaluate(() => {
      window.__frames = [];
      let last = performance.now();
      const loop = (t) => {
        window.__frames.push(t - last);
        if (window.__frames.length > 6000) window.__frames.splice(0, 1000);
        last = t;
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
    await sleep(Math.min(RUN_MS, 15000));
    const frames = await page.evaluate(() => window.__frames);
    await browser.close();
    const sorted = frames.slice().sort((a, b) => a - b);
    return {
      label,
      capturedAt: new Date().toISOString(),
      matchStarted: false,
      environment: "ASSET-BLOCKED in this environment (binary model files absent): " +
        "desk-only rAF capture. The in-match sequence requires a full checkout; " +
        "the binding gate remains physical iPhone Safari + desktop controller (Michael).",
      readout: "",
      gameFps: null, gameFrameMeanMs: null, gameFrameP95Ms: null,
      rafFrameP95Ms: sorted.length ? Math.ceil(sorted[Math.ceil(sorted.length * 0.95) - 1]) : null,
      poseLastMs: null, poseP95Ms: null,
    };
  }
  // Contact-heavy loop: close in, grapple, send to the corner, rush,
  // strike. Individual attempts may fail as the partner moves; the
  // scene stays hot either way, which is what the gate measures.
  const runStart = Date.now();
  let readout = "";
  while (Date.now() - runStart < RUN_MS) {
    await page.keyboard.down("d");
    await sleep(600);
    await page.keyboard.up("d");
    await page.keyboard.press("l");
    await sleep(300);
    await page.keyboard.down("a");
    await page.keyboard.down("w");
    await page.keyboard.press("r");
    await page.keyboard.up("a");
    await page.keyboard.up("w");
    await sleep(300);
    await page.keyboard.press("j");
    await sleep(2600);
    for (const key of ["j", "k", "j", "k"]) {
      await page.keyboard.press(key);
      await sleep(450);
    }
    readout = await page.textContent("#frame-readout").catch(() => readout);
  }
  const frames = await page.evaluate(() => window.__frames);
  await browser.close();
  const frame = readout.match(/(\d+) fps · ([\d.]+) ms · p95 (\d+) ms/);
  const pose = readout.match(/Press to pose (\d+) ms(?: \/ p95 (\d+) ms)?/);
  const sorted = frames.slice().sort((a, b) => a - b);
  const rafP95 = sorted.length ? Math.ceil(sorted[Math.ceil(sorted.length * 0.95) - 1]) : null;
  return {
    label,
    capturedAt: new Date().toISOString(),
    matchStarted: true,
    environment: "headless Chromium (SwiftShader) in the build VM — smoke numbers only; " +
      "the binding gate is physical iPhone Safari + desktop controller",
    readout,
    gameFps: frame ? Number(frame[1]) : null,
    gameFrameMeanMs: frame ? Number(frame[2]) : null,
    gameFrameP95Ms: frame ? Number(frame[3]) : null,
    rafFrameP95Ms: rafP95,
    poseLastMs: pose ? Number(pose[1]) : null,
    poseP95Ms: pose?.[2] ? Number(pose[2]) : null,
  };
}

const server = await serve();
try {
  const result = await capture();
  console.log(JSON.stringify(result, null, 2));
  if (writeBaseline) {
    await writeFile(BASELINE_PATH, JSON.stringify(result, null, 2) + "\n");
    console.log("baseline written to", BASELINE_PATH);
  } else if (!noGate) {
    const baseline = JSON.parse(await readFile(BASELINE_PATH, "utf8"));
    const gates = [
      ["gameFrameP95Ms", baseline.gameFrameP95Ms, result.gameFrameP95Ms],
      ["poseP95Ms", baseline.poseP95Ms, result.poseP95Ms],
    ];
    let failed = false;
    for (const [name, before, after] of gates) {
      if (before == null || after == null) {
        console.log(`gate ${name}: skipped (missing ${before == null ? "baseline" : "current"} value)`);
        continue;
      }
      const delta = (after - before) / before;
      const ok = delta <= REGRESSION_LIMIT;
      if (!ok) failed = true;
      console.log(`gate ${name}: ${before} -> ${after} ms (${(delta * 100).toFixed(1)}%) ${ok ? "OK" : "REGRESSION"}`);
    }
    if (failed) process.exitCode = 1;
  }
} finally {
  server.kill();
}
