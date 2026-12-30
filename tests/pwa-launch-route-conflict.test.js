// tests/pwa-launch-route-conflict.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const origin='https://frwf2.ja1.io';
const routes=['room=12345678-1234-1234-1234-123456789abc','gym=timing','film=1','quick=rush','wild=levels'];
for(let i=0;i<routes.length;i++)for(let j=i+1;j<routes.length;j++){
  test(`rejects competing launch selectors ${routes[i]} and ${routes[j]} in either order`,()=>{
    for(const pair of [[routes[i],routes[j]],[routes[j],routes[i]]])
      assert.equal(safeLaunchURL('/?'+pair.join('&'),origin),null);
  });
}
test('rejects encoded competing selectors',()=>assert.equal(safeLaunchURL('/?quick=1&%77ild=1',origin),null));
for(const route of [...routes,'mode=training&drill=timing&format=standard','source=pwa']){
  test(`preserves single route or desk selector ${route}`,()=>{
    const path='/?'+route+'&seed=42';
    assert.equal(safeLaunchURL(path,origin),origin+path);
  });
}
