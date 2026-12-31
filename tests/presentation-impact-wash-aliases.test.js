// tests/presentation-impact-wash-aliases.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectImpactWash} from '../src/impact-presentation.js';

const players=[{x:1,z:2},{x:-2,z:3}];
const land={t:20,type:'dive-hit',target:1,deck:[9,9,1.75],outcome:'hit'};
const strike={t:20,type:'kick',outcome:'hit',defender:1,zone:'leg',impulse:1.02};
const future=Array.from({length:256},(_,i)=>({...land,t:25+i}));
const wash=(events,tick=24)=>selectImpactWash(events,tick,players);

for(const outcome of ['evaded','dodge']){
  test(`nested ${outcome} cannot create an impact wash`,()=>{
    const event={...land,contact:{outcome}};
    assert.equal(wash([event]),null);
    assert.equal(wash([event,...future]),null);
  });
  test(`nested ${outcome} cannot displace a genuine simultaneous strike`,()=>{
    const rejected={...land,contact:{outcome}};
    for(const events of [[strike,rejected],[rejected,strike]]){
      assert.deepEqual(wash(events),wash([strike]));
      assert.deepEqual(wash([...events,...future]),wash([strike]));
    }
  });
}
