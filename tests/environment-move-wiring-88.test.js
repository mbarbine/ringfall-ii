import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {heldPiece} from '../src/environment.js';

for(const kind of ['chair','bin'])for(const seat of [0,1])
for(const [verb,press] of [['sweep',{act:'punch'}],['overhead',{act:'punch',guard:true}],['hurl',{act:'throw'}]])
test(`${kind} ${verb}: pickup, named move, one legal contact and recovery (seat ${seat+1})`,()=>{
  const m=createMatch({mode:'singles',ids:['chad','dale'],venue:'dome',seed:17});
  const [a,b]=[m.players[seat],m.players[1-seat]];
  const prop=m.objects.find(x=>x.kind===kind);
  Object.assign(a,{x:prop.x,z:prop.z-.5,outside:true,angle:0,stamina:100});
  Object.assign(b,{x:prop.x,z:prop.z+1,outside:true,angle:Math.PI,stamina:100});
  const run=(input={})=>step(m,{[seat]:input,[1-seat]:{}});
  const id=`env_${kind}_${verb}`;
  run({act:'prop'});
  assert.equal(a.mode,'pickup');
  for(let i=0;i<20;i++)run();
  assert.equal(heldPiece(m,seat)?.kind,kind);
  run(press);
  const tick=m.tick;
  assert.equal(a.objectMove?.moveId,id);
  assert.equal(a.mode,'attack');
  for(let i=0;i<100;i++)run();
  const hits=m.events.filter(e=>e.type==='gear-hit'&&e.slot===seat&&e.t>=tick);
  assert.equal(hits.length,1);
  const [hit]=hits;
  assert.equal(hit.moveId??hit.move,id);
  assert.equal(hit.target,1-seat);
  assert.equal(hit.outcome,'hit');
  assert.ok(b.hp<100);
  assert.equal(a.mode,'ready');
  assert.equal(!!heldPiece(m,seat),verb!=='hurl');
});
