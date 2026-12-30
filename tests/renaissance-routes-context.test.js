import test from 'node:test';
import assert from 'node:assert/strict';
import {contextCard,contextIds} from '../tools/renaissance/routes-context-cards.mjs';
import {measureContext,analyzeContext,verifySample} from '../tools/renaissance/routes-context-audit.mjs';
import {playContext,verifyContext,tickLimit} from '../tools/renaissance/routes-context-drive.mjs';
import {contextRow,contextSummary,schedule} from '../tools/renaissance/routes-context.mjs';
import {inventory,standing} from '../tools/renaissance/routes-input.mjs';

test('all 286 non-standing identities keep two ordered seats and separate origins',()=>{
  assert.equal(contextIds.length,286);
  assert.deepEqual(new Set([...standing,...contextIds]),new Set(inventory));
  assert.equal(schedule.length,572);
  assert.deepEqual(schedule,contextIds.flatMap(id=>[{id,seat:0},{id,seat:1}]));
  assert.throws(()=>contextCard('jab',0));
  assert.throws(()=>contextCard('clutch',2));
  assert.throws(()=>contextSummary({},[],false));
  assert.equal(contextCard('env_steps_thrust',1).piece,'stepTread');
  assert.equal(contextCard('env_steps_leap',0).source,'split_boot_kick');
  assert.equal(contextCard('standing_stomp',1).exhibition,true);
  const cards=schedule.map(({id,seat})=>contextCard(id,seat));
  assert.equal(cards.filter(card=>card.origin==='arranged-piece').length,80);
  assert.equal(cards.filter(card=>card.role==='action').length,452);
  assert.deepEqual(cards.filter(card=>card.kind==='hold'),[]);
  assert.deepEqual(JSON.parse(JSON.stringify(cards)),cards);
  assert.ok(cards.every(card=>card.origin==='native'?card.opts.rules===39:
    card.role==='conditional'&&card.kind==='surface'));
  const rows=schedule.map(({id,seat})=>({id,seat,origin:'arranged-piece',role:'conditional',issues:[],clean:{},nativePair:true}));
  const summary=contextSummary({},rows,false);
  assert.equal(summary.bothSeatsNative,0);
  assert.equal(summary.pending.length,286);
  assert.equal(summary.arrangedRows,572);
  assert.throws(()=>contextSummary({},[rows[1],rows[0],...rows.slice(2)],false));
});

function inspect(t,id,seat){
  const card=contextCard(id,seat),sample=measureContext(card),row=contextRow(sample);
  t.diagnostic(JSON.stringify({id,seat,start:row.clean.start,action:row.clean.move,contact:row.clean.contact,
    outcome:row.clean.outcome,reply:row.response,response:row.defense?.outcome,holds:row.issues}));
  for(const run of [sample.clean,sample.reply].filter(Boolean)){
    assert.ok(run.ticks>0&&run.ticks<=tickLimit);
    assert.equal(run.authority,run.replay);
    for(const edge of run.edges){
      assert.ok(Object.keys(edge.raw).every(key=>['act','x','z','guard','run'].includes(key)));
      assert.ok(!('move' in edge.sent)&&!('target' in edge.sent)&&!('action' in edge.sent));
    }
  }
  return sample;
}

for(const [id,seat] of [['signature_holly_claw',0],['clutch',1],['takedown',1],['bell_cutter',0],['thunder_powerbomb',1],
    ['collar_slap',1],['canyon_hook',0],['elbow_drop',1],['aerial_kick',0],['env_chair_hurl',1],
    ['env_table_drop',0],['env_rail_leap',1],['env_ladder_crash',1],['env_steps_slam',0],['leg_drag',0],
    ['pull_out',0],['pull_out',1],['env_steps_thrust',1],['flying_clinch',0],['canyon_press',1],['grapple_miss',0]]){
  test('explicit '+id+' in seat '+seat+' keeps its source, recovery, reply and replay',t=>{
    const sample=inspect(t,id,seat),{card,clean,analysis}=sample;
    assert.deepEqual(analysis.issues,[]);
    assert.equal(contextRow(sample).nativePair,card.origin==='native'&&card.role==='action');
    assert.equal(clean.next.tick,clean.recovered.tick+2);
    if(card.id==='signature_holly_claw'){
      assert.equal(clean.edges.filter(e=>e.raw.act==='taunt').length,5);
      assert.ok(clean.before.a.hype>=75);
      assert.equal(clean.start.a.hype,0);
    }
    if(card.role==='conditional'){
      assert.ok(analysis.main.conditionalTick);
      assert.notEqual(analysis.main.start.action,id);
      assert.equal(analysis.main.start.action,card.source);
      assert.ok(!analysis.defense.conditionalTick);
    }
    if(card.verb==='crash'){
      assert.equal(clean.start.tick,62);
      assert.ok(clean.receipts.some(r=>r.tick===33&&r.pressId===clean.pressId&&r.status==='queued'));
      assert.equal(sample.reply.reply,'carry-escape');
      assert.equal(sample.reply.start,undefined);
      assert.deepEqual(clean.carry,sample.reply.carry);
      assert.equal(contextRow(sample).preempted,true);
    }
    if(card.kind==='held'){
      assert.equal(clean.before.custody,card.piece);
      assert.equal(clean.setupEvents.filter(e=>e.type==='pickup').length,1);
      const changed=structuredClone(clean);
      changed.before.custody='different';
      assert.ok(analyzeContext(card,changed,sample.reply).issues.includes('custody'));
    }
    if(card.id==='pull_out'){
      assert.equal(card.origin,'native');
      assert.equal(clean.initial.a.outside,false);
      assert.equal(clean.before.a.outside,true);
      assert.equal(clean.opening.format,'brawl');
      assert.ok(clean.setupEvents.some(e=>e.move==='takedown'&&e.outcome==='hit'));
      assert.equal(sample.reply.reply,'roll');
    }
    if(card.role==='transfer')assert.ok(analysis.main.landingTick>analysis.main.contact.tick);
    if(card.role==='miss')assert.equal(analysis.main.contact.outcome,'short');
  });
}

test('comparison states and generic labels never stand in for exact ID evidence',t=>{
  for(const id of ['counter','kick_up','prop_pickup','taunt','finisher']){
    const sample=inspect(t,id,0);
    assert.equal(contextRow(sample).nativePair,false);
    assert.ok(sample.analysis.issues.includes('comparison-only'));
  }
});

test('command replay rejects drift, altered evidence and different openings',()=>{
  const card=contextCard('arm_drag',0),sample=JSON.parse(JSON.stringify(measureContext(card)));
  verifySample(card,sample,true);
  const command=structuredClone(sample);
  command.clean.tape[0].packet[0].act='kick';
  assert.throws(()=>verifySample(card,command,true),/Different context schedule or evidence/);
  const clock=structuredClone(sample.clean);
  clock.tape[0].count=tickLimit+1;
  assert.throws(()=>verifyContext(card,clock));
  const evidence=structuredClone(sample);
  evidence.analysis.issues.push('fabricated');
  assert.throws(()=>verifySample(card,evidence));
  assert.throws(()=>verifySample(contextCard('arm_drag',1),sample));
  const changed=structuredClone(sample.reply);
  changed.origin='different';
  assert.ok(analyzeContext(card,sample.clean,changed).issues.includes('different-opening'));
  const duplicate=structuredClone(sample.clean);
  duplicate.events.push({...duplicate.events.find(e=>e.outcome),n:999});
  assert.ok(analyzeContext(card,duplicate,sample.reply).issues.includes('outcome-count'));
  assert.ok(analyzeContext(card,duplicate,sample.reply).issues.includes('event-order'));
  const stale=structuredClone(sample.clean);
  stale.start.a.target=0;
  assert.ok(analyzeContext(card,stale,sample.reply).issues.includes('start-identity'));
});

test('fitted replay samples real clinch contact and leaves the authority unchanged',async()=>{
  const card=contextCard('short_hook',0),r=playContext(card),audit=analyzeContext(card,r,null).main;
  const {fitContext}=await import('../tools/renaissance/routes-context-fit.mjs');
  const fit=await fitContext(card,r,audit);
  assert.equal(fit.authority,r.authority);
  assert.equal(fit.contact.tick,audit.contact.tick);
  assert.equal(fit.landmark.kind,'clinch');
  assert.ok(fit.landmark.gap>=0&&fit.attack>1);
  assert.equal(fit.frames.at(-1).tick,r.ticks);
  assert.ok(fit.frames.every((row,i)=>row.tick===fit.frames[0].tick+i));
  assert.ok(fit.assets.every(a=>/^[0-9a-f]{64}$/.test(a.sha256)));
  assert.ok(Buffer.byteLength(JSON.stringify(fit))<1024*1024);
  const interrupted=measureContext(contextCard('thunder_powerbomb',1));
  const denial=await fitContext(interrupted.card,interrupted.reply,interrupted.analysis.defense);
  assert.equal(denial.scope,'pre-release');
  assert.equal(denial.contact.tick,interrupted.analysis.defense.contact.tick);
  assert.equal(denial.authority,interrupted.reply.authority);
});
