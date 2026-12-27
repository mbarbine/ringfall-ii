// tools/tests/static-cache-policy.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { extendStaticCacheHeaders } from '../static-cache-policy.mjs';
const source = '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n/sw.js\n  Cache-Control: no-store\n';
function asset(prefix, suffix, content, bare = false) {
  const bytes = Buffer.from(content), hash = createHash('sha256').update(bytes).digest();
  return { url: prefix + (bare ? '' : 'sample.') + hash.toString('hex').slice(0, 12) + '.' + suffix,
    bytes: bytes.length, integrity: 'sha256-' + hash.toString('base64') };
}
test('only byte-proven additional public media receive immutable headers', () => {
  const good = [asset('/audio/', 'mp3', 'audio'), asset('/portraits/', 'avif', 'portrait'),
    asset('/venue/completion/textures/', 'png', 'texture', true), asset('/venue/completion/', 'glb', 'model')];
  const wrong = { ...good[0], url: '/audio/wrong.aaaaaaaaaaaa.mp3' };
  const stable = { ...good[1], url: '/portraits/king.png' };
  const api = { ...good[2], url: '/api/' + good[2].url.split('/').at(-1) };
  const result = extendStaticCacheHeaders(source, [...good, wrong, stable, api]);
  assert.deepEqual(result.added, good.map(x => x.url).sort());
  assert(result.headers.startsWith(source)); assert(!result.headers.includes(wrong.url));
  assert(!result.headers.includes(stable.url)); assert(!result.headers.includes(api.url));
});
test('existing path rules are respected and generated rules are idempotent', () => {
  const assets = [asset('/audio/', 'mp3', 'audio'), asset('/portraits/', 'png', 'portrait')];
  const input = source + '/audio/*\n  Cache-Control: no-cache\n';
  const first = extendStaticCacheHeaders(input, assets);
  assert.deepEqual(first.added, [assets[1].url]);
  assert.equal(extendStaticCacheHeaders(first.headers, assets).headers, first.headers);
  assert.equal(extendStaticCacheHeaders(first.headers, []).headers, input);
  assert.equal(extendStaticCacheHeaders(source + 'https://example.com/*\n  Cache-Control: no-store\n', assets).added.length, 0);
});
test('100-rule budget prioritizes the largest verified objects', () => {
  const rules = Array.from({length: 99}, (_, i) => '/reserved/' + i + '\n  X-Test: yes\n').join('');
  const small = asset('/audio/', 'mp3', 'x'), big = asset('/audio/', 'mp3', 'xxxx');
  assert.deepEqual(extendStaticCacheHeaders(rules, [small, big]).added, [big.url]);
  assert.throws(() => extendStaticCacheHeaders(rules + source, [small]), /limit/);
});
test('malformed hashes, unsafe paths and generated markers fail closed', () => {
  const good = asset('/audio/', 'mp3', 'audio');
  for (const bad of [{...good, integrity:'sha256-nope'}, {...good,url:good.url+'?x=1'},
    {...good,url:good.url.replace('/audio/','/audio/../')}, {...good,bytes:0}]) {
    assert.deepEqual(extendStaticCacheHeaders(source, [bad]).added, []);
  }
  assert.throws(() => extendStaticCacheHeaders(source + '# BEGIN GENERATED FRWF2 IMMUTABLE MEDIA\n', [good]), /markers/);
});
