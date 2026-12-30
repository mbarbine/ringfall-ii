// tests/pwa-launch-path-identity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const origin='https://frwf2.ja1.io';
for(const path of ['/api/../?quick=1','/api/%2e%2E/?quick=1','/./index.html?film=1','/api/.%2e/index.html?film=1','/api/%2e./?quick=1','/api\\../?quick=1',origin+'/api/../?quick=1']){
  test(`rejects normalized non-launch path ${path}`,()=>assert.equal(safeLaunchURL(path,origin),null));
}
for(const path of ['/?quick=1','/index.html?film=1','/?source=../','/?source=%2e%2e','/?source=a%5Cb']){
  test(`preserves launch path and query ${path}`,()=>assert.equal(safeLaunchURL(path,origin),origin+path));
}
test('preserves canonical absolute launch and strips fragment',()=>assert.equal(safeLaunchURL(origin+'/?quick=1#/../',origin),origin+'/?quick=1'));
