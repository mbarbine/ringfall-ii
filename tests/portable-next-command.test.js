// tests/portable-next-command.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {venues} from '../src/league.js';
import {portableContactScene} from '../tools/portable-contact-scenes.mjs';

for(const kind of ['chair','bin'])for(const verb of ['sweep','overhead','thrust','hurl'])
test(kind+' '+verb+' completes native outcomes and accepts the next command',()=>{
 for(const venue of Object.keys(venues))for(const seat of [0,1])for(const outcome of ['hit','guard','miss','interrupt']){
  const label=[venue,seat,kind,verb,outcome].join(' / ');
  const scene=portableContactScene({kind,verb,venue,seat,outcome});
  const f=scene.next.players[seat],p=scene.final.players[1-seat],move='env_'+kind+'_'+verb;
  const contacts=scene.final.events.filter(e=>(e.moveId??e.move)===move&&e.outcome);
  if(['hit','guard'].includes(outcome)){
   assert.equal(contacts.length,1,label+' must resolve once');
   assert.equal(contacts[0].outcome,outcome==='guard'?'block':'hit',label);
   assert.equal(contacts[0].attacker,seat,label);assert.equal(contacts[0].defender,1-seat,label);
   if(verb==='hurl'&&outcome==='guard')assert.equal(p.hp,100,label+' physical Guard absorbs the throw');
   else assert.ok(p.hp<100,label+' native contact damage');
  }else{
   if(verb==='thrust'&&outcome==='miss'){
    assert.equal(contacts.length,1,label);
    assert.equal(contacts[0].type,'miss',label);
    assert.equal(contacts[0].outcome,'evade',label);
   }else assert.equal(contacts.length,0,label+' cannot receive contact credit');
   assert.equal(p.hp,100,label+' receiver stays undamaged');
  }
  if(outcome==='interrupt'){
   const counter=scene.final.events.find(e=>e.move==='headbutt'&&e.outcome==='hit'&&e.attacker===1-seat&&e.defender===seat);
   assert.ok(counter,label+' must be interrupted by a real command');
   assert.ok(scene.final.players[seat].hp<100,label);
   assert.equal(scene.final.events.filter(e=>e.type==='gear-throw').length,0,label+' cannot release after interruption');
  }
  assert.equal(scene.nextMode,'dodge',label+' next legal input starts');
  const next=f.inputReceipts.filter(r=>r.act==='dodge'&&r.status==='started');
  assert.equal(next.length,1,label+' next command has one started receipt');
  assert.equal(next[0].tick,scene.recovery+1,label+' first ready input is accepted');
  assert.equal(f.mode,'dodge',label);assert.equal(f.age,0,label);
  assert.equal(scene.final.objects.some(o=>o.flight),false,label+' complete trajectory settles');
 }
});
