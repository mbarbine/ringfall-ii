// tools/review-distance.mjs
// Drive both seats with real commands. Keep range-based substitutions visible.
import {routes} from './standing-strike-review.mjs';
import {setupGuardTake} from './guard-take.mjs';
import {equipmentPolicy} from '../src/held-combat.js';
import {meshPolicy} from '../src/support-map.js';
import assert from 'node:assert/strict';

for(const [id,button,x,z,modifier,normal=1] of routes){
  for(const range of [.78,normal,1.5,1.85,2.8]){
    const pair=[];
    for(const seat of [0,1]){
      const cases=[];
      for(const guard of [false,true]){
        const row=[id,guard?'cover':'open',button,x,z,modifier];
        const {m,a,b,advance,impact}=setupGuardTake(row,{seat,range,options:{equipmentPolicy,traversal:meshPolicy}});
        const move=a.action;
        while(m.tick<=impact+14)advance({guard});
        const contacts=m.events.filter(e=>e.attacker===seat&&e.outcome);
        assert.equal(contacts.length,1,JSON.stringify({id,range,seat,guard,move,contacts}));
        const [event]=contacts;
        assert.equal(event.move,move);
        const {outcome,loss,t}=event;
        assert.ok([guard?'block':'hit','miss','short'].includes(outcome),JSON.stringify(event));
        if(range===normal){
          assert.equal(move,id);
          assert.equal(outcome,guard?'block':'hit',id);
        }
        if(range===2.8)assert.equal(outcome,'short',id);
        if(outcome==='short'||outcome==='miss'){
          assert.equal(b.hp,100);
          assert.equal(b.blocks,0);
          assert.ok(!b.guardContact&&!b.reaction);
        }
        cases.push({move,outcome,loss,t});
      }
      pair.push(cases);
    }
    assert.deepEqual(pair[0].map(c=>c.outcome),pair[1].map(c=>c.outcome),id+" at "+range);
    console.log(JSON.stringify({id,range,pair}));
  }
}
