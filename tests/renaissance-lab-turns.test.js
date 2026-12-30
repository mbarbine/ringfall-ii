import test from 'node:test';
import assert from 'node:assert/strict';
import {measureBout,runCard,boutRounds,cardRounds,ticksPerTurn} from '../src/card-lab.js';
import {bookShow,rotateShow,scheduleBooking} from '../edge/channel.js';
import {runScheduled} from '../edge/lab-turns.js';
import {currentRules,createMatch,step} from '../src/simulation.js';

const options={rules:currentRules,ids:['chad','dale'],venue:'dome',seed:418001,
  difficulty:'hard',format:'standard'};
const store=()=>{
  const writes=[];
  return {writes,async put(key,value){writes.push([key,structuredClone(value)]);},
    async setAlarm(t){writes.push(['alarm',t]);}};
};
const equal=(a,b)=>assert.equal(JSON.stringify(a),JSON.stringify(b));

test('one scheduled bout can yield to a second real match without sharing steps or randomness',async()=>{
  const baseline=measureBout(options);
  const room={...options,mode:'online',seed:492,format:'brawl'};
  const input=[{x:0,z:0,act:'kick'},{x:0,z:0,guard:true}];
  const live=createMatch(room),replay=createMatch(room);
  let n=0;
  const measured=await runScheduled(boutRounds(options,true),tick=>{
    assert.equal(tick,n*ticksPerTurn);
    n++;
    step(live,structuredClone(input));
  });
  assert.equal(ticksPerTurn,32);
  assert.equal(n,Math.ceil(baseline.ticks/ticksPerTurn));
  assert.equal(live.tick,n);
  for(let i=0;i<n;i++)step(replay,structuredClone(input));
  equal(live,replay);
  equal(measured,baseline);
});

test('a real timer can fire between slices even with no other I/O',async()=>{
  const calls=[];
  function* sequence(){
    calls.push('a');
    setTimeout(()=>calls.push('event'),0);
    yield 32;
    calls.push('b');return 42;
  }
  assert.equal(await runScheduled(sequence()),42);
  assert.deepEqual(calls,['a','event','b']);
});

test('the selected card retains its complete telemetry, training pairs and both holdouts',async()=>{
  const stamp=1797098400000,history=[{trial:{selected:'pressure'}}];
  let starts=0;
  const measured=await runScheduled(cardRounds(stamp,history,true),tick=>{if(!tick)starts++;});
  assert.equal(measured.count,8);
  assert.equal(measured.trial.pairs.length,8);
  assert.equal(starts,measured.trial.challenger==='classic'?16:24);
  equal(measured,runCard(stamp,history));
  assert.deepEqual(history,[{trial:{selected:'pressure'}}]);
});

test('all six scheduled show candidates run in order and retain the synchronous pick',async()=>{
  let starts=0;
  const current=await scheduleBooking(3334506225,[],'classic',t=>{if(!t)starts++;});
  assert.equal(starts,6);
  assert.ok(current);
  equal(current,bookShow(3334506225,[],'classic'));
});

test('do not save an unresolved booking, and retain the same seeds, deadlines and retry count',async()=>{
  const initial={kind:'show',nonce:23412,rules:currentRules,sequence:12,policyAt:20,strategy:'counter'};
  const picks=seed=>({seed,ids:options.ids,ticks:601,venue:'dome'});
  const first=store(),second=store();
  const expected=await rotateShow(first,832,initial,picks);
  const actual=await rotateShow(second,832,initial,async seed=>{
    assert.equal(second.writes.length,0);
    await Promise.resolve();
    return picks(seed);
  });
  equal({...actual,computeMs:0},{...expected,computeMs:0});
  assert.deepEqual(second.writes.map(x=>x[0]),['channel','alarm']);
  assert.equal(second.writes.at(-1)[1],expected.current.end);
});

test('a failed scheduling turn propagates through a show or policy trial without partial writes',async()=>{
  const mem=store();
  const fail=()=>{throw Error('test scheduling failure');};
  await assert.rejects(rotateShow(mem,32,undefined,
    (seed,past,strategy)=>scheduleBooking(seed,past,strategy,fail)),/scheduling failure/);
  assert.equal(mem.writes.length,0);
  let bouts=0;
  await assert.rejects(runScheduled(cardRounds(1797098400000,[],true),tick=>{
    if(tick===0&&++bouts===9)fail();
  }),/scheduling failure/);
  assert.equal(bouts,9);
});
