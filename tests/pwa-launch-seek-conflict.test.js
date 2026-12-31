// tests/pwa-launch-seek-conflict.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const origin='https://frwf2.ja1.io';
for(const query of [
  'film=dale&frame=0&tick=42',
  'tick=42&film=dale&frame=0',
  'film=trade&frame=54&%74ick=54',
  'film=recovery&tick=&frame=201',
]) {
  test(`rejects two incompatible seek selectors: ${query}`,()=>{
    assert.equal(safeLaunchURL('/?'+query,origin),null);
  });
}
for(const query of [
  'film=dale&frame=0&angle=auto',
  'film=1&tick=42&seed=12',
  'film=recovery&frame=201&source=pwa',
]) {
  test(`preserves a single seek selector: ${query}`,()=>{
    assert.equal(safeLaunchURL('/?'+query,origin),origin+'/?'+query);
  });
}
