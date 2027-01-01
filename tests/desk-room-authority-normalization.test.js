// tests/desk-room-authority-normalization.test.js — Reject repaired invitation authorities.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRoomInvite} from '../src/desk-navigation.js';
const origin='https://frwf2.ja1.io',code='12345678-1234-4234-abcd-123456789abc';
for(const host of ['%66rwf2.ja1.io','frwf2%2eja1.io','ｆrwf2.ja1.io','𝐟rwf2.ja1.io','frwf2。ja1.io','frwf2.ja1.io:']){
  test(`rejects repaired invitation authority ${host}`,()=>assert.equal(parseRoomInvite(`https://${host}/?room=${code}`,origin),null));
}
test('preserves canonical host, explicit default port and encoded legacy metadata',()=>{
  for(const host of ['frwf2.ja1.io','FRWF2.JA1.IO:443'])assert.equal(parseRoomInvite(`https://${host}/index.html?room=${code}&label=%E3%80%82`,origin),code);
});
test('preserves canonical nondefault ports and IPv6 development origins',()=>{
  for(const origin of ['https://localhost:8443','https://[::1]:8443'])assert.equal(parseRoomInvite(`${origin}/?room=${code}`,origin),code);
});
