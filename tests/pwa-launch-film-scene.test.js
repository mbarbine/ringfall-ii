// tests/pwa-launch-film-scene.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const origin='https://frwf2.ja1.io';
for(const scene of ['unknown','1','Dale','%20dale','dale%20','%64oes-not-exist']) {
  test(`rejects a frame link with no playable film scene: ${scene}`,()=>{
    assert.equal(safeLaunchURL(`/?film=${scene}&frame=42&angle=side`,origin),null);
  });
}
for(const scene of ['dale','mondo','drag','punch','wear','kick','surge','king','queen','recovery','trade','%64ale']) {
  test(`preserves a playable film scene: ${scene}`,()=>{
    const path=`/?film=${scene}&frame=42&angle=side`;
    assert.equal(safeLaunchURL(path,origin),origin+path);
  });
}
test('preserves legacy film tick links and bare film metadata',()=>{
  for(const path of ['/?film=1&tick=42&seed=12','/?film=1','/?film=dale&angle=high'])
    assert.equal(safeLaunchURL(path,origin),origin+path);
});
