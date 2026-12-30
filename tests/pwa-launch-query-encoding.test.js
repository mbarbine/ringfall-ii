// tests/pwa-launch-query-encoding.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const origin='https://frwf2.ja1.io';
for(const query of ['source=%','source=%G0','source=%C3','source=%C0%AF','source=%ED%A0%80']){
  test(`rejects malformed query encoding: ${query}`,()=>assert.equal(safeLaunchURL('/?'+query,origin),null));
}
for(const query of ['source=100%25','source=caf%C3%A9','source=%EF%BF%BD','source=two+words','source=a%26b%3Dc']){
  test(`preserves valid query encoding: ${query}`,()=>assert.equal(safeLaunchURL('/?'+query,origin),origin+'/?'+query));
}
test('ignored fragment is still stripped',()=>assert.equal(safeLaunchURL('/?quick=1#%',origin),origin+'/?quick=1'));
