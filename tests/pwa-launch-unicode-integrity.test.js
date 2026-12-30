// tests/pwa-launch-unicode-integrity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const origin='https://frwf2.ja1.io';
for(const [label,value] of [
  ['isolated high surrogate','\ud800'],
  ['isolated low surrogate','\udfff'],
  ['reversed surrogate pair','\udc00\ud800'],
  ['valid pair followed by isolated surrogate','\ud83d\ude00\ud800'],
])test(`rejects ${label} before URL conversion`,()=>{
  assert.equal(safeLaunchURL('/?source='+value,origin),null);
});
for(const [value,encoded] of [['\ud83d\ude00','%F0%9F%98%80'],['\ufffd','%EF%BF%BD'],['caf\u00e9','caf%C3%A9']]){
  test(`preserves valid Unicode ${encoded}`,()=>assert.equal(safeLaunchURL('/?source='+value,origin),origin+'/?source='+encoded));
}
test('encoded supplementary characters remain valid',()=>assert.equal(safeLaunchURL('/?source=%F0%9F%98%80',origin),origin+'/?source=%F0%9F%98%80'));
