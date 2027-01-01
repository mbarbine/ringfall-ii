// tests/pwa-launch-authority-normalization.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const origin='https://frwf2.ja1.io';
for(const address of ['https://%66rwf2.ja1.io','//frwf2%2eja1.io','https://ｆrwf2.ja1.io','https://𝐟rwf2.ja1.io','//frwf2。ja1.io','https://frwf2.ja1.io:','//frwf2.ja1.io:']){
  test(`rejects repaired authority ${address}`,()=>assert.equal(safeLaunchURL(address+'/?quick=1',origin),null));
}
for(const [address,expected] of [[origin,origin],['HTTPS://FRWF2.JA1.IO',origin],['//frwf2.ja1.io:443',origin],['https://frwf2.ja1.io:443',origin],['',origin]]){
  test(`preserves explicit authority or relative URL ${address}`,()=>assert.equal(safeLaunchURL(address+'/?source=%E3%80%82&quick=1',origin),expected+'/?source=%E3%80%82&quick=1'));
}
test('preserves a canonical nondefault port',()=>assert.equal(safeLaunchURL('//localhost:8443/?quick=1','https://localhost:8443'),'https://localhost:8443/?quick=1'));
test('preserves canonical IPv6 authority',()=>assert.equal(safeLaunchURL('//[::1]:8443/?quick=1','https://[::1]:8443'),'https://[::1]:8443/?quick=1'));
