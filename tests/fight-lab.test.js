// tests/fight-lab.test.js
import {test} from "node:test";
import assert from "node:assert/strict";
import {createMatch,currentRules,step} from "../src/simulation.js";
import {chooseCard,measureBout,rotation,runCard} from "../src/card-lab.js";
import {FightLab} from "../edge/fight-lab.js";
import {Recorder} from "../src/recorder.js";

function exchange(first,next,guard,rules,blocked=false) {
  const m=createMatch({ids:["chad","dale"],rules});
  const [a,b]=m.players;
  a.x=-.54;b.x=.54;
  for(let i=0;i<87;i++){
    const cmd=i===0?{act:first}:i===16?{act:next,guard}:i>16&&i<39?{guard}:{};
    step(m,[cmd,{guard:blocked}]);
  }
  return m.events.filter(e=>e.outcome==="hit");
}

test("clean openers offer four alternate returns without replacing the neutral chains",()=>{
  for(const [first,next,id,original] of [
    ["punch","punch","check_hook","rail_cross"],["punch","kick","switch_low_kick","step_kick"],
    ["kick","punch","corkscrew_uppercut","shovel_hook"],["kick","kick","pendulum_high_kick","arc_kick"]
  ]){
    assert.equal(exchange(first,next,true,13)[1]?.move,id);
    assert.equal(exchange(first,next,false,13)[1]?.move,original);
    assert.notEqual(exchange(first,next,true,12)[1]?.move,id);
    assert.equal(exchange(first,next,true,13,true).length,0);
  }
});

test("the worker measures full matches and can replay the selected exchange from the bell",()=>{
  const report=runCard(1797098400000);
  assert.equal(report.count,8);
  assert.ok(report.withHighKick>0 && report.withHighKick<=report.count);
  assert.ok(report.throwKinds>=2);
  const b=report.pick;
  assert.ok(b && b.seconds>=30 && b.distinct>=7 && b.changes>0);
  assert.deepEqual(measureBout(b),b);
  const tape=new Recorder(b);
  while(!tape.match.result)tape.advance();
  const result=structuredClone(tape.match.result);
  assert.equal(result.method,b.finish);
  assert.equal(tape.seek(b.moment).tick,b.moment);
  assert.deepEqual(tape.seek(tape.length).result,result);
  assert.equal(chooseCard([{...b,issues:["repeat"]}]),null);
  const other={...b,ids:["unused1","unused2"],seed:b.seed+1};
  assert.equal(chooseCard([b,other],[report]),other);
});

test("cold start schedules one alarm, duplicate and stale scheduled deliveries cannot replace a card",async()=>{
  const data=new Map();let alarm,calls=0;
  const worker=new FightLab({storage:{
    get:async k=>structuredClone(data.get(k)),put:async(k,v)=>{
      for(const [key,value] of typeof k==="string"?[[k,v]]:Object.entries(k))data.set(key,structuredClone(value));
    },
    getAlarm:async()=>alarm??null,setAlarm:async n=>{alarm=n;calls++}
  }});
  const read=async()=> (await worker.fetch(new Request("https://lab/current"))).json();
  assert.equal((await read()).match,null);
  await read();
  assert.equal(calls,1);
  await worker.alarm();
  const a=await read();
  assert.equal(a.rules,currentRules);
  await worker.update(a.latest.at-100);
  await worker.update(a.latest.at+1);
  const unchanged=await read();
  assert.deepEqual(unchanged.latest,a.latest);
  assert.deepEqual(unchanged.history,a.history);
  assert.equal(unchanged.health.lastSuccessAt,a.health.lastSuccessAt);
  await worker.update(a.latest.at+rotation);
  assert.equal((await read()).history.length,1);
});

test("a pickup beside a grounded rival cannot override the CPU's carry cooldown",()=>{
  const options={ids:["wrecking_ball","gil"],venue:"yard",seed:83213,difficulty:"hard"};
  const original=measureBout({...options,rules:15});
  assert.deepEqual(original.hits,[12,0]);
  assert.deepEqual(original.issues,["repeat","one-sided"]);
  assert.equal(chooseCard([original]),null);
  const m=createMatch({...options,rules:16});
  const hoists=[], hits=[];
  while(!m.result && m.tick<m.limit) {
    // At the first ambiguous press the player can still ask for the carry.
    if(m.tick===131) {
      const manual=structuredClone(m);
      step(manual,{0:{act:"prop"},1:{}});
      assert.equal(manual.players[0].mode,"carrier");
    }
    const before=m.serial;
    step(m);
    for(const e of m.events) if(e.n>before) {
      if(e.type==="hoist")hoists.push(e.t);
      if(e.outcome==="hit")hits.push(e.move);
    }
  }
  assert.ok(m.result);
  assert.deepEqual(hoists,[]);
  assert.ok(hits.includes("powerbomb"));
  assert.ok(!hits.some((id,i)=>id==="powerbomb" && hits[i-1]===id));
  const revised=measureBout(m.options);
  assert.ok(revised.hits.every(n=>n>=3) && revised.changes>4);
  assert.deepEqual(revised.issues,[]);
  assert.equal(chooseCard([original,revised]),revised);
});
