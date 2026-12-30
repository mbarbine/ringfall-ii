import test from 'node:test';
import assert from 'node:assert/strict';
import {sceneryCard} from '../tools/renaissance/scenery-approach.mjs';
import {sceneryLines} from '../tools/renaissance/scenery-lines.mjs';
import {measureScenery,replayScenery,verifyScenery} from '../tools/renaissance/scenery-drive.mjs';
import {sceneryRow,witnessed} from '../tools/renaissance/scenery.mjs';

test('unselected scenery paths retain the ordinary envelope and both controller tapes',t=>{
  const card=sceneryCard('env_chair_slam',0),base=measureScenery(card);
  assert.deepEqual(Object.keys(base),['card','clean','reply','analysis']);
  assert.deepEqual(base,measureScenery(card,undefined));
  assert.ok(!Object.hasOwn(base.clean,'preset')&&!Object.hasOwn(base.reply,'preset'));
  verifyScenery(card,base,true);
  const row=sceneryRow(base);
  assert.ok(witnessed(row));
  assert.deepEqual([row.clean.contact,row.collision.tick],[140,142]);
  t.diagnostic('Native chair digest '+row.digest);
});

test('approach IDs are scoped to an exact article and source move',()=>{
  const card=sceneryCard('env_chair_slam',0),ids=sceneryLines(card);
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(ids.includes('env_chair_slam-right-post'));
  assert.deepEqual(sceneryLines(sceneryCard('env_chair_crash',0)),[]);
  for(const preset of [null,'',1,'right-post','env_chair_leap-right-post','env_case_slam-left-face',
    '__proto__',{id:ids[0]},()=>{}])
    assert.throws(()=>measureScenery(card,preset),/approach ID/);
});

for(const seat of [0,1])test('ordinary side approach remains independently replayable in seat '+seat,()=>{
  const card=sceneryCard('env_chair_slam',seat),preset=card.id+'-right-post';
  const sample=measureScenery(card,preset);
  verifyScenery(card,sample,true,preset);
  assert.ok(witnessed(sceneryRow(sample)));
  assert.deepEqual(sample.clean.path,sample.reply.path);
  assert.deepEqual(sample.clean.path.slice(-5).map(f=>f.phase),['arc-1','arc-2','arc-3','face','settled']);
  for(const branch of [sample.clean,sample.reply]){
    assert.equal(branch.preset,preset);
    assert.equal(branch.authority,branch.replay);
    assert.equal(branch.setupEvents.length,0);
    assert.equal(branch.start.a.move,card.source);
    assert.equal(branch.next.tick,branch.recovered.tick+2);
    assert.deepEqual(branch.edges.map(e=>e.raw.act),['kick','punch']);
    assert.equal(branch.edges[0].raw.x,1);
    assert.ok(branch.tape.every(line=>Object.values(line.packet).every(cmd=>
      !Object.hasOwn(cmd,'move')&&!Object.hasOwn(cmd,'target')&&Math.hypot(cmd.x,cmd.z)<=1.000001)));
  }
  assert.throws(()=>verifyScenery(card,sample),/approach ID/);
  const different=card.id+'-left-post';
  assert.throws(()=>verifyScenery(card,sample,false,different),/approach ID/);
  const changed=structuredClone(sample);
  changed.reply.preset=different;
  assert.throws(()=>verifyScenery(card,changed,false,preset),/approach ID/);
  changed.clean.preset=changed.preset=different;
  assert.throws(()=>replayScenery(card,changed.clean),/Changed scenery commands/);
  assert.throws(()=>verifyScenery(card,changed,true,different),/Changed scenery commands/);
});
