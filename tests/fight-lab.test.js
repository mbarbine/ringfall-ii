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
  let cards,alarm,calls=0;
  const worker=new FightLab({storage:{
    get:async()=>cards,put:async(k,v)=>{assert.equal(k,"cards");cards=v;},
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
  assert.deepEqual(await read(),a);
  await worker.update(a.latest.at+rotation);
  assert.equal((await read()).history.length,1);
});
