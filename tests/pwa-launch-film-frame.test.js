// tests/pwa-launch-film-frame.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {safeLaunchURL} from '../src/pwa-launch-url.js';
const origin='https://frwf2.ja1.io';
for(const path of ['/?film=dale&frame=0&angle=auto','/?film=trade&frame=54&angle=reverse','/index.html?film=recovery&frame=201&angle=tight','/?film=mondo&frame=999999&angle=high','/?film=kick&%66rame=42&angle=side']){
  test(`preserves a film-room frame link ${path}`,()=>assert.equal(safeLaunchURL(path,origin),origin+path));
}
for(const query of ['frame=42','quick=rush&frame=42','film=&frame=42','film=dale&frame=','film=dale&frame=-1','film=dale&frame=1.2','film=dale&frame=1e2','film=dale&frame=1000000','film=dale&frame=%2042','film=dale&frame=42&%66rame=43','film=dale&quick=rush&frame=42','film=dale&frame=%FF']){
  test(`rejects ambiguous or malformed frame launch ${query}`,()=>assert.equal(safeLaunchURL('/?'+query,origin),null));
}
test('retains origin, path and unknown-key restrictions for film frames',()=>{
  for(const url of ['https://other.example/?film=dale&frame=42','/api/?film=dale&frame=42','/?film=dale&frame=42&redirect=other'])assert.equal(safeLaunchURL(url,origin),null);
});
test('existing film tick links remain unchanged',()=>assert.equal(safeLaunchURL('/?film=1&tick=42&seed=12',origin),origin+'/?film=1&tick=42&seed=12'));
