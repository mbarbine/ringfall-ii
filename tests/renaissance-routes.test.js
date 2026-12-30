import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,rmdir,unlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createMatch,step} from '../src/simulation.js';
import {authorityIssues,chooseRoutes,discover,drive,inventory,optionsFor,scripts,standing} from '../tools/renaissance/routes-input.mjs';
import {checkpoint,planFor,recover,sharedStart,shardOf,summarize} from '../tools/renaissance/routes.mjs';

const cards=scripts(2);
const jab=cards.find(c=>c.seat===0&&c.kind==='direct'&&c.inputs[0].act==='punch'&&
  !c.inputs[0].guard&&!c.inputs[0].x&&!c.inputs[0].z);

test('route search is bounded and separates stock commands from local exhibitions',()=>{
  assert.equal(inventory.length,539);
  assert.equal(standing.length,253);
  assert.deepEqual(scripts(2),cards);
  for(const seat of [0,1]){
    const own=cards.filter(c=>c.seat===seat);
    assert.equal(own.filter(c=>c.kind==='recipe').length,14);
    assert.equal(own.filter(c=>c.kind==='exhibition').length,21);
    assert.equal(own.filter(c=>c.kind==='neutral').length,1);
    for(const c of own)for(const input of c.inputs){
      assert.ok(Object.keys(input).every(k=>['act','x','z','guard','run'].includes(k)));
      for(const axis of ['x','z'])assert.ok(Math.abs(input[axis]??0)<=1);
      for(const modifier of ['guard','run'])assert.equal(typeof (input[modifier]??false),'boolean');
    }
  }
  for(const seeds of [-1,.5,4097,NaN])assert.throws(()=>scripts(seeds));
  for(const value of ['0/2','2/1','1/0','1/999','1.2/3','01/2'])assert.throws(()=>shardOf(value));
  const shards=['1/3','2/3','3/3'].map(shardOf);
  for(const i of standing.keys())assert.equal(shards.filter(include=>include(i)).length,1);
});

test('native run chords, sprint commitments and a repeated exhibition earn the missing standing IDs',()=>{
  // 256 neutral seeds at 0e26c60 left these identities unobserved. The
  // event called "combo" must never substitute for the Lead Cross action.
  const expected=`axe_heel_kick axe_kick bicycle_kick capoeira_kick crane_kick diving_forearm
    dragon_kick dropkick enzuigiri heel_hook_kick high_kick jumping_side_kick mule_kick overhead_kick
    posting_front_kick rebound roundhouse running_uppercut scissor_kick scorpion_kick spear
    spinning_heel_kick spinning_hook_kick stomp_kick superkick sweep_kick thrust_kick tornado_kick
    twisting_fly_kick`.split(/\s+/);
  const extra=cards.filter(s=>['rotation','sprint','direction','repeat','discipline'].includes(s.kind));
  const attempts=extra.map(discover),picks=chooseRoutes(attempts);
  assert.deepEqual(expected.filter(id=>!picks.some(p=>p.move===id&&p.score===1)),[]);
  for(const id of ['running_uppercut','spinning_heel_kick','posting_front_kick']){
    const pick=picks.find(p=>p.move===id),s=extra[pick.trial],r=drive(s,{pick});
    assert.deepEqual(authorityIssues(pick,r,false),[],id);
    if(id==='running_uppercut'){
      assert.equal(r.visits[0].move,'rebound');
      assert.ok(r.selected.runDrain>0);
    }
    if(id==='spinning_heel_kick'){
      assert.equal(r.visits[3].move,'tornado_heel_kick');
      assert.equal(r.selected.prefix,'KKK');
      assert.equal(r.selected.beat,7);
    }
  }
});

test('Holly native Punch selects the same ID before the guarded fork, through recovery and a fresh start',async()=>{
  const {fit,fitIssues}=await import('../tools/renaissance/routes-fit.mjs');
  const [pick]=chooseRoutes([discover(jab)]);
  assert.equal(pick.move,'jab');
  const hit=await fit(jab,pick,false),guard=await fit(jab,pick,true);
  assert.ok(sharedStart(pick,hit,guard));
  for(const [i,r] of [hit,guard].entries()){
    assert.deepEqual(r.issues,[]);
    assert.equal(r.row.results[0].outcome,i?'block':'hit');
    assert.equal(r.skin.tick,r.row.results[0].tick);
    assert.ok(r.skin.vertices.every(count=>count>0));
    const [a,b]=r.skin.worldM;
    assert.ok(Math.abs(Math.hypot(...a.map((n,i)=>n-b[i]))-r.skin.gapM)<1e-9);
    assert.ok(r.frames.some(f=>f.tick===r.next.tick));
    const m=createMatch(optionsFor(jab)),hash=createHash('sha256');
    for(const {packet,count,tick} of r.tape){
      assert.equal(tick,m.tick+1);
      for(let n=0;n<count;n++){
        step(m,structuredClone(packet));
        hash.update(JSON.stringify(m)+'\n');
      }
    }
    assert.equal(m.tick,r.ticks);
    assert.equal(hash.digest('hex'),r.authority);
    assert.deepEqual(fitIssues(pick,JSON.parse(JSON.stringify(r)),!!i),[]);
  }
  const corrupt=structuredClone(hit);
  const separated=structuredClone(hit);
  separated.skin.gapM=.145;
  assert.deepEqual(fitIssues(pick,separated,false),['skin-separation']);
  corrupt.selected.spent+=1;
  corrupt.outcomes.push(hit.outcomes[0]);
  corrupt.damage[0].tick++;
  corrupt.next.instance=corrupt.selected.instance;
  corrupt.replay='changed';
  corrupt.skin.tick--;
  corrupt.frames.splice(2,1);
  assert.deepEqual(fitIssues(pick,corrupt,false),['authority-drift','charge','outcome','damage','recovery','skin-witness','pose-clock']);
  guard.tape[0].packet[1].guard=true;
  assert.equal(sharedStart(pick,hit,guard),false);
});

test('native earned prefixes select the observed finisher, with no booking from the label',()=>{
  for(const [kind,code,seat] of [['recipe','PPK',0],['exhibition','PKPKK',1]]){
    const script=cards.find(c=>c.kind===kind&&c.code===code&&c.seat===seat);
    const result=discover(script);
    assert.equal(result.recipe,true,JSON.stringify(result));
    assert.equal(result.visits.at(-1).combo,true);
    assert.equal(chooseRoutes([result]).some(p=>p.move==='combo'),false);
    const pick=chooseRoutes([result]).find(p=>p.move===script.expected);
    assert.equal(pick.beat,code.length-1);
    const r=drive(script,{pick});
    assert.deepEqual(authorityIssues(pick,r,false),[]);
    assert.equal(r.selected.prefix,code.slice(0,-1));
    assert.equal(r.tape.filter(row=>row.packet[seat].act).length,code.length+1);
    const mislabeled=discover({...script,expected:'jab'});
    assert.equal(mislabeled.recipe,false);
    assert.deepEqual(mislabeled.visits,result.visits);
  }
});

test('guard drain stays distinct from the move cost and reserve refusal recovers on a new press',()=>{
  const chord=cards.find(c=>c.kind==='direct'&&c.seat===0&&c.inputs[0].act==='punch'&&
    c.inputs[0].guard&&c.inputs[0].x===1);
  const [pick]=chooseRoutes([discover(chord)]);
  const paid=drive(chord,{pick});
  assert.equal(pick.move,'chop');
  assert.ok(paid.selected.guardDrain>0);
  assert.deepEqual(authorityIssues(pick,paid,false),[]);
  paid.selected.laterSpend++;
  assert.deepEqual(authorityIssues(pick,paid,false),['charge']);
  for(const script of cards.filter(c=>c.kind==='reserve')){
    const r=discover(script);
    assert.equal(r.refusalRecovered,true,JSON.stringify(r));
    assert.equal(r.visits.at(-2).reason,'stamina');
    assert.equal(r.visits.at(-1).move,'heavy');
    assert.equal(r.invalid,0);
  }
});

test('neutral search retains unselected candidates without crediting them as starts',()=>{
  const script=cards.find(s=>s.kind==='neutral');
  const result=discover(script),plan=planFor({seeds:1},[script],[result]);
  assert.ok(result.visits.length>=4);
  assert.ok(result.visits.some(v=>Number.isFinite(v.bid)));
  assert.ok(plan.offeredOnly.length);
  assert.ok(plan.offeredOnly.every(id=>plan.remainingStanding.includes(id)));
  assert.ok(plan.routes.every(p=>!plan.offeredOnly.includes(p.move)));
});

test('attempts retain refusals and unmeasured IDs cannot earn coverage',()=>{
  const observed=discover(jab);
  const rejected={visits:[{beat:0,status:'rejected',move:'heavy',reason:'stamina'}],halt:'decision',invalid:0};
  const plan=planFor({seeds:0},[jab,jab,jab],[rejected,observed,observed]);
  assert.equal(plan.attempts,3);
  assert.equal(plan.discovered,1);
  assert.equal(plan.decisionCounts.rejected,1);
  assert.ok(plan.remainingStanding.includes('heavy'));
  assert.throws(()=>summarize(plan,[]),/shard/);
  const held={issues:['press-identity'],observed:false};
  const summary=summarize(plan,[{move:'jab',hit:held,guard:held}]);
  assert.equal(summary.measured,0);
  assert.equal(summary.issues,2);
  assert.equal(summary.unseen,539);
  assert.equal(summary.review,'pending');
});

test('resume rejects stale, corrupted, oversized and overwritten checkpoints',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'frwf-test-routes-')),file=join(dir,'checkpoint');
  try{
    const sample={trial:1};
    assert.equal(await recover(file,'A'),null);
    await checkpoint(file,'A',sample);
    assert.deepEqual(await recover(file,'A'),sample);
    await assert.rejects(checkpoint(file,'A',sample),/EEXIST/);
    await assert.rejects(recover(file,'B'),/stale/);
    const data=JSON.parse(await readFile(file));
    data.payload.trial++;
    await writeFile(file,JSON.stringify(data));
    await assert.rejects(recover(file,'A'),/Changed/);
    await writeFile(file,Buffer.alloc(1024*1024+1));
    await assert.rejects(recover(file,'A'),/size/);
  }finally{await unlink(file);await rmdir(dir);}
});
