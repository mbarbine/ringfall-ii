// tests/pwa-launch-target-intent.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const origin='https://frwf2.ja1.io';
for(const value of ['', '#', '#old', '?', '?#old', '?&&', 'https:', 'https:?quick=1', 'https:#old', 'https:/?quick=1', 'https:///frwf2.ja1.io/?quick=1', '///frwf2.ja1.io/?quick=1']){
  test(`rejects implicit or repaired launch target ${JSON.stringify(value)}`,()=>assert.equal(safeLaunchURL(value,origin),null));
}
for(const [value,expected] of [['/',origin+'/'],['index.html',origin+'/index.html'],['?quick=rush',origin+'/?quick=rush'],['?source=pwa#old',origin+'/?source=pwa'],[origin,origin+'/'],[origin+'/?quick=1',origin+'/?quick=1'],['//frwf2.ja1.io/?film=1',origin+'/?film=1']]){
  test(`preserves explicit launch target ${value}`,()=>assert.equal(safeLaunchURL(value,origin),expected));
}
