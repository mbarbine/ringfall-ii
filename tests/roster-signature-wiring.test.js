import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {moves,roster} from '../src/league.js';

for(const {id} of roster) for(const slot of [0,1]) test(`${id}: advertised Finish reaches its own signature (seat ${slot+1})`,()=>{
  const ids=['chad','chad'];
  ids[slot]=id;
  const m=createMatch({mode:'singles',ids,venue:'dome',seed:17,directRoutes:'ring-v1'});
  const [a,b]=[m.players[slot],m.players[1-slot]];
  const move='signature_'+id;
  assert.ok(moves[move]);
  const run=(input={})=>step(m,{[slot]:input,[1-slot]:{}});
  Object.assign(a,{x:0,z:0,angle:Math.PI/2,hype:100});
  Object.assign(b,{x:1,z:0,angle:-Math.PI/2});
  const hp=b.hp;
  run({act:'action',pressId:1});
  assert.equal(a.action,move);
  assert.equal(a.hype,0);
  let hit;
  for(let i=0;i<360&&!hit;i++){
    run();
    hit=m.events.find(e=>e.move===move&&e.slot===slot&&e.outcome==='hit');
  }
  assert.ok(hit,'recorded signature hit');
  assert.equal(hit.target,1-slot);
  assert.ok(b.hp<hp);
  const serial=hit.n;
  for(let i=0;i<180;i++)run();
  assert.equal(a.mode,'ready');
  assert.ok(!m.events.some(e=>e.n!==serial&&e.move===move&&e.slot===slot&&e.outcome==='hit'));
});
