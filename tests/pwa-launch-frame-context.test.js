// tests/pwa-launch-frame-context.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const origin='https://frwf2.ja1.io';
// Built-in reels use their own deterministic card and clock, not booking or replay options.
for(const selector of ['seed=12','mode=tag','format=standard','drill=timing','t=15','view=reverse','rate=0.25','%73eed=','%72ate=1']){
  test(`rejects ignored film-frame context ${selector}`,()=>{
    assert.equal(safeLaunchURL('/?film=dale&frame=42&angle=side&'+selector,origin),null);
  });
}
for(const path of ['/?film=dale&frame=42&angle=side&source=pwa','/?source=shortcut&film=trade&frame=54','/?film=1&tick=42&seed=12','/?quick=rush&mode=singles&format=brawl','/?film=dale&angle=high']){
  test(`preserves existing launch context ${path}`,()=>assert.equal(safeLaunchURL(path,origin),origin+path));
}
