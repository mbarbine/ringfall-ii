// tests/pwa-launch-authority-identity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const origin='https://frwf2.ja1.io';
for(const value of ['https://@frwf2.ja1.io/?quick=1','https://:@frwf2.ja1.io/?quick=1','//@frwf2.ja1.io/?film=1','//:@frwf2.ja1.io/?film=1','https://user@frwf2.ja1.io/','https://:password@frwf2.ja1.io/']){
  test(`rejects explicit userinfo syntax ${value}`,()=>assert.equal(safeLaunchURL(value,origin),null));
}
for(const [value,expected] of [[origin+'/?source=desk@home',origin+'/?source=desk@home'],['/?source=a%40b',origin+'/?source=a%40b'],['//frwf2.ja1.io/?quick=1#@old',origin+'/?quick=1'],[origin,origin+'/']]){
  test(`preserves credential-free launch ${value}`,()=>assert.equal(safeLaunchURL(value,origin),expected));
}
