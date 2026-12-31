// tests/pwa-launch-film-angle.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const origin='https://frwf2.ja1.io';
for(const angle of ['','unknown','crane','%20side','side%20','side%2B','%61uto%00']){
  test(`rejects an unavailable explicit film camera ${JSON.stringify(angle)}`,()=>{
    assert.equal(safeLaunchURL(`/?film=dale&frame=42&angle=${angle}`,origin),null);
  });
}
for(const angle of ['auto','side','reverse','high','tight','AUTO','ReVeRsE','%73ide']){
  test(`preserves a supported explicit film camera ${angle}`,()=>{
    const path=`/?film=dale&frame=42&angle=${angle}`;
    assert.equal(safeLaunchURL(path,origin),origin+path);
  });
}
test('an omitted frame camera retains the default and legacy tick links remain compatible',()=>{
  for(const path of ['/?film=dale&frame=42','/?film=1&tick=42&seed=12','/?film=dale&angle=high']){
    assert.equal(safeLaunchURL(path,origin),origin+path);
  }
});
