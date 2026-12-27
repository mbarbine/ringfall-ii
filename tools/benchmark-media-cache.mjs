// tools/benchmark-media-cache.mjs — Controlled concurrent streaming/cache admission benchmark.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { deliverMedia } from '../edge/media-delivery.js';
const mode = process.argv[2];
if (!['off', 'on'].includes(mode)) throw Error('Usage: node tools/benchmark-media-cache.mjs off|on');
const size = 8 * 1024 * 1024, count = 12, chunk = new Uint8Array(64 * 1024).fill(29);
const h = createHash('sha256'); for (let i = 0; i < size / chunk.length; i++) h.update(chunk);
const sha256 = h.digest('hex'), entry = { sha256, size, key: 'media/v1/' + sha256, type: 'video/mp4' };
const path = '/audio/benchmark.' + sha256.slice(0, 12) + '.mp4', url = 'https://frwf.example' + path;
const manifest = { [path]: entry }, jobs = [], fills = [];
let get = 0, head = 0, put = 0, admitted = 0, peakAdmitted = 0, peakRSS = process.memoryUsage.rss();
const sample = () => { peakRSS = Math.max(peakRSS, process.memoryUsage.rss()); };
const read = async response => {
  const hash = createHash('sha256'); let length = 0;
  for await (const data of response.body) { hash.update(data); length += data.length; sample(); }
  assert.equal(length, size); assert.equal(hash.digest('hex'), sha256);
};
const env = { FRWF_MEDIA_CACHE_V2: mode === 'on' ? '1' : '0', MEDIA: {
  async get() { get++; let sent = 0; return { size, range: { offset: 0, length: size }, body: new ReadableStream({ pull(controller) {
    if (sent === size) return controller.close();
    controller.enqueue(chunk.slice()); sent += chunk.length;
  } }) }; },
  async head() { head++; return { size }; },
}, ASSETS: { async fetch() { assert.fail('unexpected fallback'); } } };
const cache = { async match() { return undefined; }, put(_key, response) {
  put++; admitted += size; peakAdmitted = Math.max(peakAdmitted, admitted);
  return new Promise((resolve, reject) => fills.push(async () => {
    try { await read(response); resolve(); } catch (error) { reject(error); } finally { admitted -= size; }
  }));
} };
const start = performance.now();
const responses = await Promise.all(Array.from({ length: count }, () => deliverMedia(new Request(url), env, { waitUntil: p => jobs.push(p) }, manifest, cache)));
await Promise.all(responses.map(r => { assert.equal(r.status, 200); return read(r); }));
const clientMs = performance.now() - start; sample();
await Promise.all(fills.map(f => f())); await Promise.all(jobs); sample();
assert.equal(admitted, 0);
console.log(JSON.stringify({ mode, node: process.version, clients: count, bytesPerAsset: size, clientBytesVerified: count * size, originGets: get, originHeads: head, cachePuts: put, peakAdmittedCacheBytes: peakAdmitted, nodePeakRSSBytesObserved: peakRSS, clientMs: Math.round(clientMs), totalMs: Math.round(performance.now() - start), scope: 'controlled Node streams and intentionally delayed Cache API consumer; not deployed Worker RSS or global hit rate' }));
