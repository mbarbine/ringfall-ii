// tests/chair-counter-match.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {packFrame,readFrame} from '../src/broadcast.js';
import {scene} from '../tools/climb-sequence.mjs';
import {physics} from '../tools/physics-sequence.mjs';

for(const slot of [0,1])for(const attack of ['punch','kick'])for(const age of [30,42]){
  test('Turkey Dome chair turn retains simultaneous '+attack+' at '+age+' · '+slot,()=>{
    const {m,a,b,play}=scene('turkey_dome','table',slot,false,
      {...physics,seed:17,ids:['thomas','beer_bandit_bill']});
    Object.assign(a,{x:7,z:1.76,outside:true});
    Object.assign(b,{x:7,z:2.75,outside:true});
    // Approach and sit the rival via ordinary pickup and shove commands.
    for(let i=0;i<100 && !(b.mode==='seated'&&b.age===age);i++){
      play(i===0?{act:'prop'}:i===21?{act:'headbutt'}:{},i>=24&&i<45?{run:true,z:.32}:{});
    }
    assert.equal(b.mode,'seated');
    assert.equal(b.age,age);
    const prior=structuredClone(m);
    play({act:attack},{act:'grapple',guard:true});
    assert.equal(a.mode,'stun');
    assert.equal(b.mode,'chair-turn');
    assert.equal(m.objects.find(o=>o.kind==='chair').seat,null);
    // The display receives the same single disposition for each physical
    // edge, including when reading an incremental room packet.
    for(const viewer of [0,1]){
      const packet=packFrame(m,prior.serial,undefined,undefined,prior.tick,viewer);
      const frame=readFrame(prior,JSON.parse(JSON.stringify(packet)));
      for(const state of [m,frame]){
        const receipts=i=>state.players[i].inputReceipts.filter(r=>r.pressId===m.tick)
          .map(r=>[r.act,r.status,r.reason]);
        assert.deepEqual(receipts(a.slot),[[attack,'rejected','busy']]);
        assert.deepEqual(receipts(b.slot),[['grapple','started','chair-counter']]);
      }
    }
    for(let i=0;i<70;i++)play();
    assert.equal(m.events.filter(e=>e.type==='chair-counter').length,1);
    assert.equal(m.events.filter(e=>e.type==='gear-hit').length,1);
    assert.ok(!m.events.some(e=>e.type==='gear-break'||e.type==='chair-press'));
    assert.ok(m.objects.find(o=>o.kind==='chair').uses>0);
  });
}
