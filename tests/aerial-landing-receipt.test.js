import test from 'node:test';
import assert from 'node:assert/strict';
import {roster,venues} from '../src/league.js';
import {createMatch,step} from '../src/simulation.js';

for (const {id: wrestler} of roster) for (const [act,id] of [['kick','aerial_kick'],['punch','aerial_elbow'],['grapple','frog_splash'],['jump','aerial']]) {
  for (const slot of [0,1]) for(const venue of ['dome','turkey_dome'])
  for(const sx of [-1,1]) for(const sz of [-1,1]) test(`${wrestler} ${id}: actual landing (${venue}, ${sx}/${sz}, seat ${slot+1})`, () => {
    const ids=['chad','chad'];
    ids[slot]=wrestler;
    const m=createMatch({mode:'singles',ids,seed:17,venue,spacing:'footwork-v3',directRoutes:'ring-v1'});
    const a=m.players[slot], b=m.players[1-slot];
    const run=(attack={},defense={})=>step(m,{[slot]:attack,[1-slot]:defense});
    Object.assign(a,{x:sx*(venues[venue].x-.35),z:sz*(venues[venue].z-.35)});
    Object.assign(b,{x:sx*2.2,z:sz*1.4});
    run({act:'action',x:-sx,z:-sz});
    assert.equal(a.mode,'perched');
    for(let i=0;i<30;i++)run();
    const hp=b.hp;
    run({act});
    assert.equal(a.action,id);
    const aim={x:a.airFrom.toX,z:a.airFrom.toZ};
    // Normal running input leaves the committed flight lane after launch.
    let miss;
    for(let i=0;i<140&&!miss;i++){
      run({}, {x:-sx,z:sz,run:true});
      miss=m.events.find(e=>e.type==='dive-miss'&&e.slot===slot);
    }
    assert.ok(miss,'one evaded aerial');
    assert.equal(miss.contact.outcome,'evaded');
    assert.equal(miss.contact.surface,'mat');
    assert.notDeepEqual({x:a.x,z:a.z},aim,'launch aim differs from actual landing');
    assert.deepEqual({x:miss.contact.x,z:miss.contact.z},{x:a.x,z:a.z});
    const mark=m.marks.findLast(mark=>mark.t===miss.t);
    assert.ok(mark,'recorded mat landing');
    assert.deepEqual([miss.contact.x,miss.contact.z],[mark.x,mark.z]);
    assert.equal(b.hp,hp);
    const n=miss.n;
    for(let i=0;i<160;i++)run();
    assert.equal(a.mode,'ready');
    assert.equal(b.mode,'ready');
    assert.ok(!m.events.some(e=>e.type==='dive-miss'&&e.slot===slot&&e.n!==n));
  });
}
