// tests/desk-launch-ipv4-identity.test.js — Preserve explicit numeric launch authority.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRoomInvite} from '../src/desk-navigation.js';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const code='12345678-1234-4234-abcd-123456789abc';
const origin='http://127.0.0.1:5173', path=`/?room=${code}`;
for(const host of ['127.1','2130706433','0x7f000001','0177.0.0.1','127.0.0.01','127.0.0.1.']){
  test(`rejects repaired IPv4 authority ${host} in both launch paths`,()=>{
    const authority=`${host}:5173`;
    assert.deepEqual([
      parseRoomInvite(`http://${authority}${path}`,origin),
      safeLaunchURL(`http://${authority}${path}`,origin),
      safeLaunchURL(`//${authority}${path}`,origin),
    ],[null,null,null]);
  });
}
test('canonical IPv4 origins and explicit default port remain usable',()=>{
  for(const [base,authority] of [[origin,origin],['http://127.0.0.1','http://127.0.0.1:80']]){
    assert.equal(parseRoomInvite(authority+path,base),code);
    assert.equal(safeLaunchURL(authority+path,base),base+path);
    assert.equal(safeLaunchURL(path,base),base+path);
    assert.equal(safeLaunchURL(authority.replace(/^http:/,'')+path,base),base+path);
  }
});
test('named and IPv6 origins retain their existing behavior',()=>{
  for(const base of ['https://frwf2.ja1.io','http://localhost:5173','http://[::1]:5173']){
    assert.equal(parseRoomInvite(base+path,base),code);
    assert.equal(safeLaunchURL(base+path,base),base+path);
  }
});
