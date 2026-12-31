// tests/pwa-launch-film-context.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const origin='https://frwf2.ja1.io';
// startShot honors angle even without a frame, but never honors reel-external selectors.
for(const query of ['film=dale&angle=unknown','film=dale&angle=','film=trade&%61ngle=rear','film=recovery&tick=42','film=wear&seed=12','film=kick&rate=0.25','film=queen&view=side','film=surge&mode=tag','film=drag&format=brawl','film=punch&drill=timing','film=king&t=20']){
  test(`rejects ignored built-in reel context: ${query}`,()=>assert.equal(safeLaunchURL('/?'+query,origin),null));
}
for(const query of ['film=dale','film=trade&angle=HIGH','film=recovery&source=pwa','film=kick&angle=side&source=shortcut','film=1&tick=42&seed=12','film=1','quick=rush&mode=singles&format=brawl','film=dale&frame=42&angle=auto']){
  test(`preserves supported launch context: ${query}`,()=>assert.equal(safeLaunchURL('/?'+query,origin),origin+'/?'+query));
}
