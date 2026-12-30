import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch} from '../src/simulation.js';
import {contextCard} from '../tools/renaissance/routes-context-cards.mjs';
import {sceneryCard,sceneryIds} from '../tools/renaissance/scenery-approach.mjs';
import {measureScenery,verifyScenery,replayScenery} from '../tools/renaissance/scenery-drive.mjs';
import {schedule,sceneryRow,scenerySummary,witnessed} from '../tools/renaissance/scenery.mjs';

test('all 40 scenery goals preserve the comparison and register a native card in both seats',()=>{
  assert.equal(sceneryIds.length,40);
  assert.equal(new Set(sceneryIds).size,40);
  assert.deepEqual(schedule,sceneryIds.flatMap(id=>[{id,seat:0},{id,seat:1}]));
  for(const {id,seat} of schedule){
    const comparison=contextCard(id,seat),card=sceneryCard(id,seat);
    assert.equal(comparison.origin,'arranged-piece');
    assert.equal(comparison.opts,null);
    assert.equal(card.origin,'native');
    assert.equal(card.role,'conditional');
    assert.equal(card.source,comparison.source);
    assert.equal(card.piece,comparison.piece);
    const m=createMatch(card.opts);
    assert.deepEqual(m.players.map(p=>[p.x,p.z,p.outside,p.mode]),[[-1.65,0,false,'ready'],[1.65,0,false,'ready']]);
    assert.equal(m.players[seat].id,'chad');
    assert.equal(m.tick,0);
  }
  assert.throws(()=>sceneryCard('env_chair_hurl',0));
  assert.throws(()=>sceneryCard('env_case_drop',2));
  assert.throws(()=>scenerySummary({},[]));
  const rows=schedule.map(({id,seat})=>({id,seat,issues:[],clean:{replay:true},defense:{replay:true}}));
  assert.equal(scenerySummary({},rows).pending.length,40);
  assert.throws(()=>scenerySummary({},rows,true),/every scenery fit/);
  assert.throws(()=>scenerySummary({},rows.reverse()));
});

for(const [goal,seat] of [['chair_slam',0],['bin_leap',1],['door_crash',0],['ladder_drop',1],
  ['ladder_drop',0],['case_leap',0],['steps_slam',1],['steps_drop',0],['rail_crash',1],['pallet_leap',0],
  ['table_drop',1],['table_slam',0],['speaker_crash',1]]){
  test('navigation, impact and response for '+goal+' in seat '+seat,t=>{
    const card=sceneryCard('env_'+goal,seat),sample=measureScenery(card),row=sceneryRow(sample);
    t.diagnostic(JSON.stringify({goal,seat,ticks:row.pathTicks,move:row.clean.move,contact:row.clean.contact,
      fixture:row.collision?.tick,reply:row.defense?.outcome,issues:row.issues}));
    assert.deepEqual(row.issues,[]);
    assert.ok(witnessed(row));
    verifyScenery(card,sample);
    assert.equal(row.clean.move,card.source);
    assert.equal(row.clean.outcome,'hit');
    assert.ok(row.clean.replay&&row.defense.replay);
    assert.deepEqual(sample.clean.path,sample.reply.path);
    assert.ok(row.travel.every(d=>d>0));
    assert.equal(row.collision.piece,card.piece);
    assert.equal(row.collision.tick,row.collision.recordedAt);
    if(goal==='ladder_drop'){
      assert.equal(row.collision.type,'break');
      assert.ok(row.collision.backGapMm<=180);
      assert.ok(row.collision.pointGapMm>row.collision.backGapMm);
    }
    assert.equal(row.clean.next,row.clean.ready+2);
    assert.equal(row.defense.next,row.defense.ready+2);
    for(const r of [sample.clean,sample.reply]){
      assert.ok(r.ticks<=1024);
      assert.ok(r.tape.every(line=>[0,1].every(slot=>{
        const cmd=line.packet[slot];
        return Number.isFinite(cmd.x)&&Number.isFinite(cmd.z)&&Math.hypot(cmd.x,cmd.z)<=1.000001&&
          !('target' in cmd)&&!('move' in cmd)&&!('cpu' in cmd);
      })));
      assert.equal(r.setupEvents.filter(e=>e.type==='exit').length,card.piece==='steps'?2:0);
    }
    if(card.verb==='crash'){
      assert.equal(row.response,'carry-escape');
      assert.equal(sample.reply.start,undefined);
      assert.ok(row.clean.press<row.clean.start);
    }
    assert.ok(!sample.reply.events.some(e=>e.moveId===card.id));
    assert.ok(Buffer.byteLength(JSON.stringify(sample))<1024*1024);
  });
}

test('recorded geometry, openings and commands must survive renewed navigation and replay',()=>{
  const card=sceneryCard('env_chair_slam',0),sample=measureScenery(card);
  verifyScenery(card,sample,true);
  const packet=structuredClone(sample.clean);
  packet.tape[0].packet[0].x=0;
  assert.throws(()=>replayScenery(card,packet),/Changed scenery commands/);
  const injected=structuredClone(sample);
  injected.clean.tape[0].packet[0].move=card.source;
  assert.throws(()=>verifyScenery(card,injected),/Unexpected scenery controls/);
  const missing=structuredClone(sample);
  delete missing.clean.tape[0].packet[1];
  assert.throws(()=>verifyScenery(card,missing),/Unexpected scenery tape interval/);
  const fake=structuredClone(sample);
  fake.clean.path.at(-1).fixture.x+=.1;
  assert.ok(sceneryRow(fake).issues.includes('different-approach'));
  assert.throws(()=>verifyScenery(card,fake,true));
  const moved=structuredClone(sample);
  moved.clean.initial.a.x=0;
  assert.ok(sceneryRow(moved).issues.includes('bell'));
  const stale=structuredClone(sample);
  stale.clean.events.find(e=>e.moveId===card.id).fixture.struck=0;
  assert.ok(sceneryRow(stale).issues.includes('piece-transition'));
  const altered=structuredClone(card);
  altered.opts.closeStart=true;
  assert.throws(()=>measureScenery(altered),/Changed scenery card/);
  assert.throws(()=>verifyScenery(contextCard(card.id,card.seat),sample,true));
  const row=sceneryRow(sample);
  assert.equal(witnessed({...row,defense:null}),false);
  assert.equal(witnessed({...row,collision:{...row.collision,slot:1}}),false);
});
