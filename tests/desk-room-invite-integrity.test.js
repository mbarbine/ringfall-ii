// tests/desk-room-invite-integrity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRoomInvite} from '../src/desk-navigation.js';
const origin='https://frwf2.ja1.io',code='12345678-1234-4234-abcd-123456789abc';
const invite=`${origin}/?room=${code}`;
for(const [label,value] of [
  ['embedded control in room code',invite.replace('12345678','1234\t5678')],
  ['embedded control in selector',invite.replace('room','ro\nom')],
  ['embedded control in origin',invite.replace('frwf2','frw\rf2')],
  ['unpaired surrogate in query',invite+'&label=\ud800'],
  ['malformed percent escape in query',invite+'&label=%ZZ'],
  ['invalid UTF-8 in query',invite+'&label=%C0%AF'],
  ['encoded control in query',invite+'&label=%00'],
])test(`manual invitation rejects ${label}`,()=>assert.equal(parseRoomInvite(value,origin),null));
test('ordinary codes, surrounding paste whitespace, uppercase and historical shortcut metadata remain supported',()=>{
  for(const value of [code,` \t${code.toUpperCase()}\n `,invite,` ${origin}/index.html?room=${code.toUpperCase()}&quick=1\n`,invite+'&label=%E2%9C%93',invite+'&label=%26%3D',invite.replace('12345678','%312345678')])assert.equal(parseRoomInvite(value,origin),code,value);
});
test('foreign origin, credentials, invalid UUID, duplicate room keys and non-root path remain rejected',()=>{
  for(const value of [invite.replace('frwf2.ja1.io','elsewhere.example'),invite.replace('https://','https://user@'),invite.replace(code,'-'.repeat(36)),invite+'&%72oom='+code,invite.replace('/?','/exhibition.html?')])assert.equal(parseRoomInvite(value,origin),null,value);
});

for(const [label,value] of [
  ['empty userinfo',invite.replace('https://','https://@')],
  ['empty username and password',invite.replace('https://','https://:@')],
  ['missing authority separators',invite.replace('https://','https:')],
  ['extra authority separator',invite.replace('https://','https:///')],
  ['backslash path separator',invite.replace('/?','\\?')],
  ['dot path',invite.replace('/?','/./?')],
  ['parent traversal',invite.replace('/?','/unrelated/../?')],
  ['encoded dot path',invite.replace('/?','/%2e/?')],
  ['encoded parent traversal',invite.replace('/?','/unrelated/%2e%2E/?')],
  ['embedded DEL',invite+'&label=\u007f'],
  ['encoded C1 control',invite+'&label=%C2%85'],
])test(`manual invitation rejects normalized or lossy address: ${label}`,()=>assert.equal(parseRoomInvite(value,origin),null));
test('explicit same-site authority and ordinary encoded metadata stay compatible',()=>{
  for(const value of [invite,invite.replace('/?','?'),invite.replace('https://','HTTPS://'),invite.replace('ja1.io','JA1.IO:443'),invite+'&label=%40%2F%5C',invite+'#friends'])assert.equal(parseRoomInvite(value,origin),code,value);
});
