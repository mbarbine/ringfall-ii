// tests/media-cache-v2.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { deliverMedia } from '../edge/media-delivery.js';

const bytes = Uint8Array.from({length: 4096}, (_, i) => i % 251);
const digest = createHash('sha256').update(bytes).digest('hex');
const entry = { sha256: digest, key: 'media/v1/' + digest, size: bytes.length, type: 'video/mp4' };
const path = '/audio/clip.' + digest.slice(0, 12) + '.mp4';
const url = 'https://frwf.example' + path;
const etag = '"sha256-' + digest + '"';
const config = { FRWF_MEDIA_CACHE_V2: '1' };
const headers = (extra = {}) => ({ 'Content-Type': entry.type, 'Content-Length': String(entry.size), ETag: etag, ...extra });
const data = response => response.arrayBuffer().then(b => new Uint8Array(b));
function fixture({ flags = config, cacheHit = true } = {}) {
  const counts = { get: 0, head: 0, fallback: 0, match: 0, put: 0 }, jobs = [], cacheKeys = [];
  const env = { ...flags, MEDIA: {
    async get(_key, opts) {
      counts.get++;
      const range = opts?.range ?? { offset: 0, length: bytes.length };
      return { size: bytes.length, range, body: new Response(bytes.slice(range.offset, range.offset + range.length)).body };
    },
    async head() { counts.head++; return { size: bytes.length }; },
  }, ASSETS: { async fetch() { counts.fallback++; return new Response('static'); } } };
  const cache = {
    async match(key) {
      counts.match++; cacheKeys.push(key);
      if (!cacheHit) return undefined;
      const range = key.headers.get('range');
      if (!range) return new Response(bytes, { headers: headers() });
      const match = /^bytes=(\d+)-(\d+)$/.exec(range);
      assert.ok(match, 'cache receives normalized single range');
      const [, a, b] = match.map(Number);
      const value = bytes.slice(a, b + 1);
      return new Response(value, { status: 206, headers: headers({
        'Content-Range': `bytes ${a}-${b}/${bytes.length}`, 'Content-Length': String(value.length),
      }) });
    },
    async put(_key, response) { counts.put++; await response.arrayBuffer(); },
  };
  const ctx = { waitUntil(p) { jobs.push(p); } };
  const run = (init = {}) => deliverMedia(new Request(url, init), env, ctx, { [path]: entry }, cache);
  return { run, counts, jobs, cacheKeys, env, cache, ctx };
}

test('warm full/range/HEAD/conditional delivery preserves exact bytes and avoids R2 operations', async () => {
  const f = fixture();
  const full = await f.run(); assert.equal(full.status, 200); assert.deepEqual(await data(full), bytes);
  for (const [range, a, b] of [['bytes=10-19', 10, 19], ['bytes=4090-', 4090, 4095], ['bytes=-6', 4090, 4095], ['bytes=4090-9999', 4090, 4095]]) {
    const response = await f.run({ headers: { Range: range } });
    assert.equal(response.status, 206); assert.equal(response.headers.get('content-range'), `bytes ${a}-${b}/${bytes.length}`);
    assert.equal(response.headers.get('content-length'), String(b - a + 1)); assert.deepEqual(await data(response), bytes.slice(a, b + 1));
    assert.equal(response.headers.get('etag'), etag);
  }
  const head = await f.run({ method: 'HEAD', headers: { Range: 'bytes=10-19' } });
  assert.equal(head.status, 200); assert.equal(head.headers.get('content-length'), String(bytes.length)); assert.equal(await head.text(), '');
  for (const condition of [etag, 'W/' + etag, '*', '"other", ' + etag]) {
    const response = await f.run({ headers: { 'If-None-Match': condition, Range: 'bytes=0-7' } });
    assert.equal(response.status, 304); assert.equal(await response.text(), ''); assert.equal(response.headers.get('content-range'), null);
  }
  const mismatch = await f.run({ headers: { Range: 'bytes=0-7', 'If-Range': '"other"' } });
  assert.equal(mismatch.status, 200); assert.deepEqual(await data(mismatch), bytes);
  const match = await f.run({ headers: { Range: 'bytes=0-7', 'If-Range': etag, 'If-None-Match': '"other"' } });
  assert.equal(match.status, 206); assert.deepEqual(await data(match), bytes.slice(0, 8));
  assert.deepEqual(f.counts, { get: 0, head: 0, fallback: 0, match: 12, put: 0 });
});

test('cache keys forward only a canonical range, not cookies, credentials or caller validators', async () => {
  const f = fixture();
  const response = await f.run({ headers: { Range: 'bytes=-5', Cookie: 'sid=private', Authorization: 'Bearer private', 'If-None-Match': '"other"' } });
  assert.deepEqual(await data(response), bytes.slice(-5));
  assert.equal(f.cacheKeys.length, 1);
  const key = f.cacheKeys[0]; assert.equal(key.method, 'GET');
  assert.deepEqual([...key.headers.entries()], [['range', 'bytes=4091-4095']]);
});

test('wrong cached status/range/length/type/encoding/etag or missing body falls back to exact R2 bytes', async () => {
  const cases = [
    [200, {}, bytes],
    [206, { 'Content-Range': 'bytes 1-8/4096' }, bytes.slice(1, 9)],
    [206, { 'Content-Length': '7' }, bytes.slice(0, 7)],
    [206, { 'Content-Type': 'text/plain' }, bytes.slice(0, 8)],
    [206, { 'Content-Encoding': 'gzip' }, bytes.slice(0, 8)],
    [206, { ETag: '"wrong"' }, bytes.slice(0, 8)],
    [206, {}, null],
  ];
  for (const [status, extra, body] of cases) {
    const f = fixture();
    f.cache.match = async () => new Response(body, { status, headers: headers({ 'Content-Range': 'bytes 0-7/4096', 'Content-Length': '8', ...extra }) });
    const r = await f.run({ headers: { Range: 'bytes=0-7' } });
    assert.equal(r.status, 206); assert.deepEqual(await data(r), bytes.slice(0, 8));
    assert.equal(r.headers.get('x-frwf-media'), 'r2'); assert.equal(f.counts.get, 1);
  }
  // An old complete cache object with the right hash/length but wrong MIME is not served.
  const f = fixture(); f.cache.match = async () => new Response(bytes, { headers: headers({ 'Content-Type': 'text/plain' }) });
  const r = await f.run(); assert.equal(r.headers.get('content-type'), entry.type); assert.equal(r.headers.get('x-frwf-media'), 'r2');
  await data(r); await Promise.all(f.jobs);
});

test('conditional and range cache misses retain R2 semantics; invalid requests use static fallback', async () => {
  const f = fixture({ cacheHit: false });
  const range = await f.run({ headers: { Range: 'bytes=7-11' } }); assert.equal(range.status, 206); assert.deepEqual(await data(range), bytes.slice(7, 12));
  const head = await f.run({ method: 'HEAD' }); assert.equal(head.status, 200); assert.equal(await head.text(), '');
  const notModified = await f.run({ headers: { 'If-None-Match': etag } }); assert.equal(notModified.status, 304); assert.equal(await notModified.text(), '');
  for (const req of [{ Range: 'bytes=0-1,3-4' }, { Range: 'bytes=99999-' }, { 'If-Match': etag }, { 'If-Modified-Since': 'Tue, 01 Dec 2026 00:00:00 GMT' }]) {
    const r = await f.run({ headers: req }); assert.equal(await r.text(), 'static');
  }
  assert.deepEqual(f.counts, { get: 1, head: 2, fallback: 4, match: 3, put: 0 });
});

test('mismatched or missing ranged R2 metadata and partial full reads fail closed to static', async () => {
  for (const range of [undefined, { offset: 1, length: 8 }, { offset: 0, length: 7 }]) {
    const f = fixture({ cacheHit: false });
    f.env.MEDIA.get = async () => ({ size: bytes.length, range, body: new Response(bytes.slice(0, 8)).body });
    const r = await f.run({ headers: { Range: 'bytes=0-7' } }); assert.equal(await r.text(), 'static'); assert.equal(f.counts.fallback, 1);
  }
  const f = fixture({ cacheHit: false });
  f.env.MEDIA.get = async () => ({ size: bytes.length, range: { offset: 0, length: 8 }, body: new Response(bytes.slice(0, 8)).body });
  assert.equal(await (await f.run()).text(), 'static');
});

async function pressure(flags, count = 12) {
  const f = fixture({ cacheHit: false, flags }); const pending = []; let queuedBytes = 0, peak = 0;
  f.cache.put = (_key, response) => {
    f.counts.put++; queuedBytes += Number(response.headers.get('content-length')); peak = Math.max(peak, queuedBytes);
    return new Promise(resolve => pending.push(async () => { await response.arrayBuffer(); queuedBytes -= Number(response.headers.get('content-length')); resolve(); }));
  };
  let snapshot;
  try {
    const responses = await Promise.all(Array.from({ length: count }, () => f.run()));
    await Promise.all(responses.map(async r => { assert.equal(r.status, 200); assert.deepEqual(await data(r), bytes); }));
    snapshot = { puts: f.counts.put, peak, gets: f.counts.get };
  } finally {
    await Promise.all(pending.map(done => done())); await Promise.all(f.jobs);
  }
  const previous = f.counts.put;
  const another = await f.run(); await data(another);
  // Give a newly scheduled put its turn before releasing it.
  await new Promise(resolve => setImmediate(resolve));
  await Promise.all(pending.slice(previous).map(done => done())); await Promise.all(f.jobs);
  return { ...snapshot, laterPuts: f.counts.put - previous };
}

test('concurrent cold fills obey a shared byte/slot budget and release it after completion', async t => {
  const limited = await pressure({ ...config, FRWF_MEDIA_CACHE_FILL_BYTES: String(2 * bytes.length), FRWF_MEDIA_CACHE_FILL_SLOTS: '2' });
  t.diagnostic(JSON.stringify(limited));
  assert.deepEqual(limited, { puts: 2, peak: 2 * bytes.length, gets: 12, laterPuts: 1 });
});

test('byte budget can be tighter than slots; zero disables new fills', async () => {
  const one = await pressure({ ...config, FRWF_MEDIA_CACHE_FILL_BYTES: String(bytes.length), FRWF_MEDIA_CACHE_FILL_SLOTS: '2' });
  assert.equal(one.puts, 1); assert.equal(one.peak, bytes.length);
  const zero = await pressure({ ...config, FRWF_MEDIA_CACHE_FILL_SLOTS: '0' });
  assert.equal(zero.puts, 0); assert.equal(zero.laterPuts, 0);
});

test('disabled V2 preserves existing cache behavior and does not change range routing', async t => {
  const old = await pressure({ FRWF_MEDIA_CACHE_V2: '0', FRWF_MEDIA_CACHE_FILL_SLOTS: '0' });
  t.diagnostic(JSON.stringify(old)); assert.equal(old.puts, 12); assert.equal(old.peak, 12 * bytes.length); assert.equal(old.laterPuts, 1);
  const f = fixture({ flags: {} }); const range = await f.run({ headers: { Range: 'bytes=0-7' } });
  assert.deepEqual(await data(range), bytes.slice(0, 8)); assert.equal(f.counts.get, 1); assert.equal(f.counts.match, 0);
});

test('cache lookup and fill failures do not discard a valid origin response or permanently hold capacity', async () => {
  const f = fixture({ cacheHit: false, flags: { ...config, FRWF_MEDIA_CACHE_FILL_SLOTS: '1' } });
  f.cache.match = () => { throw Error('lookup unavailable'); };
  f.cache.put = () => { f.counts.put++; throw Error('put unavailable'); };
  for (let i = 0; i < 2; i++) {
    const r = await f.run(); assert.equal(r.headers.get('x-frwf-media'), 'r2'); assert.deepEqual(await data(r), bytes); await Promise.all(f.jobs);
  }
  assert.equal(f.counts.put, 2); assert.equal(f.counts.fallback, 0);
});

test('invalid or excessive limits never allow more than the default two fills', async () => {
  for (const flags of [{ FRWF_MEDIA_CACHE_FILL_SLOTS: '999', FRWF_MEDIA_CACHE_FILL_BYTES: '999999999' }, { FRWF_MEDIA_CACHE_FILL_SLOTS: '-1', FRWF_MEDIA_CACHE_FILL_BYTES: 'NaN' }]) {
    const r = await pressure({ ...config, ...flags }); assert.equal(r.puts, 2);
  }
});


test('rejected background registration does not perform a cache write or hold the fill budget', async () => {
  const f = fixture({ cacheHit: false, flags: { ...config, FRWF_MEDIA_CACHE_FILL_SLOTS: '1' } });
  f.ctx.waitUntil = () => { throw Error('background registration denied'); };
  const response = await f.run(); assert.equal(response.headers.get('x-frwf-media'), 'r2');
  assert.deepEqual(await data(response), bytes); await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.counts.put, 0); assert.equal(f.counts.fallback, 0);
  f.ctx.waitUntil = p => f.jobs.push(p);
  const next = await f.run(); assert.deepEqual(await data(next), bytes); await Promise.all(f.jobs);
  assert.equal(f.counts.put, 1); assert.equal(f.counts.fallback, 0);
});

test('V2 streams oversized full and partial media without cache lookup or duplication', async () => {
  const size = 8 * 1024 * 1024 + 1, body = new Uint8Array(size).fill(37);
  const sha256 = createHash('sha256').update(body).digest('hex');
  const large = { sha256, key: 'media/v1/' + sha256, size, type: 'video/mp4' };
  const media = '/audio/large.' + sha256.slice(0, 12) + '.mp4';
  const env = { ...config, MEDIA: { async get(_key, opts) {
    const range = opts?.range ?? { offset: 0, length: size };
    return { size, range, body: new Blob([body.subarray(range.offset, range.offset + range.length)]).stream() };
  } }, ASSETS: { async fetch() { assert.fail('unexpected fallback'); } } };
  const cache = { async match() { assert.fail('unexpected cache lookup'); }, async put() { assert.fail('unexpected cache fill'); } };
  const ctx = { waitUntil() { assert.fail('unexpected background job'); } };
  const run = headers => deliverMedia(new Request('https://frwf.example' + media, { headers }), env, ctx, { [media]: large }, cache);
  const full = await run({}); assert.equal(full.status, 200);
  assert.equal(createHash('sha256').update(await data(full)).digest('hex'), sha256);
  const partial = await run({ Range: 'bytes=-17' }); assert.equal(partial.status, 206);
  assert.deepEqual(await data(partial), body.slice(-17));
});
