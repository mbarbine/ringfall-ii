// tests/pwa-launch-lossless-boundary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const origin='https://frwf2.ja1.io';
for(const [label,path] of [
  ['trailing raw space changes a launch selector','/?quick=rush '],
  ['leading raw space is discarded',' /?quick=rush'],
  ['raw DEL in metadata','/?source=a\u007fb'],
  ['encoded DEL in metadata','/?source=a%7Fb'],
  ['raw C1 next-line control','/?source=a\u0085b'],
  ['encoded C1 control','/?source=a%C2%9Fb'],
])test(`rejects ${label}`,()=>assert.equal(safeLaunchURL(path,origin),null));
for(const path of ['/?quick=rush&source=home%20screen','/?source=%20','/?source=two+words','/?source=caf%C3%A9','/?source=%F0%9F%98%80','/index.html?film=1&tick=42']){
  test(`preserves ${path}`,()=>assert.equal(safeLaunchURL(path,origin),origin+path));
}
test('interior unencoded ordinary space retains its query meaning',()=>assert.equal(safeLaunchURL('/?source=home screen&quick=1',origin),origin+'/?source=home%20screen&quick=1'));
