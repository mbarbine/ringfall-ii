// tests/impact-accent.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactAccent,deckGain} from '../src/impact-accent.js';
import {deckResponse} from '../src/deck.js';
import {recordDamage} from '../src/wear.js';
import {moves,venues} from '../src/league.js';
import {actions} from '../src/mat-exchange.js';

function sample(move,zone='body',outcome='hit',loss=2){
 const f={slot:1,hp:95};
 const e={n:1,move,t:21,defender:1,outcome,loss,zone,impulse:.87};
 const m={version:39,options:{mode:'singles'},serial:1,events:[e],players:[{},f],tick:21};
 recordDamage(m,0);
 m.tick+=6;
 return {m,e,f};
}

test('synthetic damage contract for all damaging registry entries, independent of input availability',()=>{
 for(const [id,move] of Object.entries({...moves,...actions})){
  if(!(move.damage>0))continue;
  for(const zone of ['head','body','leg']){
   const {m,f}=sample(id,zone);
   const before=JSON.stringify(m);
   const a=impactAccent(m,f);
   assert.equal(a.zone,zone,id);
   assert.ok(a.pulse>0 && a.pulse<=1,id);
   assert.equal(JSON.stringify(m),before);
   m.tick=57;
   assert.equal(impactAccent(m,f),null);
   m.tick=27;
   assert.deepEqual(impactAccent(m,f),a);
  }
 }
});

test('guard, miss, zero loss, stale targets and historical snapshots cannot trigger accents',()=>{
 for(const outcome of ['guard','miss','reversal']){
  const {m,f}=sample('punch','head',outcome);
  assert.equal(impactAccent(m,f),null);
 }
 const {m,f,e}=sample('punch');
 for(const field of [{loss:0},{defender:0},{t:22},{t:20}]){
  assert.equal(impactAccent({...m,events:[{...e,...field}]},f),null);
 }
 assert.equal(impactAccent({...m,version:38},f),null);
});

test('deck response follows mass within bounds and respects reduced motion and floor',()=>{
 const {m,e}=sample('powerbomb');
 Object.assign(e,{landingForce:1.1,deck:[0,0,1]});
 const actors=[{}, {mass:181}];
 const ring=venues.dome;
 const render=(v,reduced=false)=>deckResponse(v,[e],m.tick,reduced,actors);
 assert.ok(deckGain(e,actors)>deckGain(e,[{},{mass:73}]));
 assert.ok(deckGain(e,actors)<=1.16);
 assert.ok(render(ring).some(Boolean));
 assert.ok(!render(ring,true).some(Boolean));
 assert.ok(!render({...ring,ring:false}).some(Boolean));
 assert.equal(deckGain({...e,outcome:'guard'},actors),1);
});
