import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {counterCost,beatOpen,controlMoves} from "../src/chain.js";
import {readSeason,bookings,finishSeason} from "../src/season.js";
import {ratings,FederationLadder} from "../edge/ladder.js";
import {roster} from "../src/league.js";
import {signaturePhase,stageMoment} from "../src/performance.js";
import {packFrame,readFrame} from "../src/broadcast.js";
import {obstructsGym,stations} from "../src/gym.js";
import {switchTape} from "../src/demonstration.js";
import {DatabaseSync} from "node:sqlite";

const idle=[{},{}];
function wait(m,n){for(let i=0;i<n;i++)step(m,idle);}
function rear(drill="switch"){
  const m=createMatch({rules:25,mode:"training",drill});
  step(m,[{act:"grapple"},{}]);wait(m,7);
  step(m,[{act:"dodge"},{}]);wait(m,22);
  return m;
}
test("rear control travels behind the defender and opens three distinct releases",()=>{
  for(const [act,id] of Object.entries(controlMoves)){
    const m=rear(),[p,q]=m.players;
    assert.ok(p.x>q.x);
    assert.equal(p.rear,true);
    assert.ok(Math.cos(p.angle-q.angle)>.99);
    step(m,[{act},{}]);
    assert.equal(p.action,id);assert.equal(q.action,id);
    wait(m,90);
    assert.ok(m.events.some(e=>e.type==="throw"));
    if(act==="punch")assert.equal(m.result.method,"Drill complete");
  }
});
test("the replay demo travels from a clean grip to the same contact on every rig",()=>{
  for(const {id} of roster){
    const tape=switchTape({ids:[id,id==="dale"?"chad":"dale"]});
    const m=createMatch(tape.options);
    let cmd={};
    for(let i=0;i<130&&!m.result;i++){
      cmd=tape.changes.find(c=>c[0]===i)?.[1]??cmd;
      step(m,[cmd]);
    }
    assert.equal(m.result?.method,"Drill complete",id);
    assert.ok(m.events.some(e=>e.type==="throw"));
  }
});
test("two reversals spend 8 and 14 stamina, a third counter breaks the loop",()=>{
  const m=createMatch({mode:"training",drill:"switch"}),[a,b]=m.players;
  step(m,[{act:"grapple"},{}]);wait(m,6);
  for(const [actor,cost] of [[b,8],[a,14]]){
    assert.equal(counterCost(actor),cost);
    const before=actor.stamina;
    step(m,{...idle,[actor.slot]:{guard:true,act:"grapple"}});
    assert.equal(actor.mode,"grip");assert.equal(actor.stamina,before-cost);
    wait(m,12);
  }
  step(m,[{},{guard:true,act:"grapple",z:1}]);
  assert.ok(!m.players.some(f=>["held","grip"].includes(f.mode)));
});
test("one command per beat, simultaneous defense and synchronized lock state",()=>{
  const m=rear("pressure");
  step(m,[{guard:true,act:"action"},{}]);
  const start=m.lock.score;
  assert.deepEqual(readFrame(m,JSON.parse(JSON.stringify(packFrame(m)))).lock,m.lock);
  assert.equal(beatOpen(19),false);assert.equal(beatOpen(20),true);
  assert.equal(beatOpen(35),true);assert.equal(beatOpen(36),false);
  for(let n=0;n<36;n++)step(m,[{act:"action"},{act:"grapple"}]);
  assert.equal(m.lock.score,start-6);
  for(let i=0;i<260&&!m.result;i++)step(m,[{act:m.lock?.age%42===26?"action":null},{}]);
  assert.equal(m.result?.method,"Drill complete");
  assert.equal(m.events.at(-1).type,"submission");
});
test("the escape drill resets after a tap and rewards timed defense",()=>{
  const m=createMatch({mode:"training",drill:"iron"});
  for(let n=0;n<240;n++)step(m,[{}]);
  assert.equal(m.phase,"live");
  assert.ok(m.events.some(e=>e.type==="submission"));
  for(let n=0;n<270&&!m.result;n++)step(m,[{act:m.lock.age%42===25?"grapple":null}]);
  assert.equal(m.result?.method,"Drill complete");
  assert.equal(m.events.at(-1).type,"escape");
});
test("Iron Man keeps wrestling after two falls and decides at the bell",()=>{
  const m=createMatch({format:"ironman"});assert.equal(m.limit,7200);
  for(let i=1;i<=2;i++){
    const [a,b]=m.players;a.x=-.45;b.x=.45;
    step(m,[{act:"grapple"},{}]);wait(m,6);step(m,[{act:"dodge"},{}]);wait(m,23);
    step(m,[{guard:true,act:"action"},{}]);
    for(let n=0;n<252&&m.lock;n++)step(m,[{act:m.lock.age%42===25?"action":null},{}]);
    assert.equal(m.score[0],i);assert.equal(m.phase,"live");
  }
  wait(m,m.limit-m.tick);assert.equal(m.result.winner,0);
  const draw=createMatch({format:"ironman"});wait(draw,7200);
  assert.equal(draw.result.winner,null);
});
test("rules four preserve the old tie-up and rules five replay a new drill",()=>{
  const old=createMatch({rules:4});
  old.players[0].x=-.4;old.players[1].x=.4;
  step(old,[{act:"grapple"},{}]);wait(old,8);step(old,[{act:"dodge"},{}]);
  assert.ok(!old.events.some(e=>e.type==="switch"));
  const run=()=>{const m=rear();step(m,[{act:"punch"},{}]);wait(m,100);return m;};
  assert.deepEqual(run(),run());
});
test("a season remembers habits, grants a title shot and awards a defense once",()=>{
  let season=readSeason();
  for(let n=0;n<4;n++){
    const choices=bookings("chad",season),card=choices.at(-1);
    assert.equal(choices.length,n<2?2:1);
    const m=createMatch(card);
    m.players[1].scout.grip=.8;
    m.result={winner:0};
    season=finishSeason(season,card,m);
    assert.equal(finishSeason(season,card,m),season);
    season=readSeason(JSON.parse(JSON.stringify(season)));
    if(n===0)assert.equal(season.rivals[card.ids[1]].memory.grip,.52);
    if(n===1)assert.equal(season.points,6);
    if(n===2)assert.equal(season.champion,true);
  }
  assert.equal(season.defenses,1);
  assert.equal(season.titles,1);
  const next=bookings("chad",season)[0];
  assert.equal(next.format,"best-of-three");
  assert.ok(next.scouting.grip>.65);
  assert.equal(createMatch(next).players[1].scout.grip,.65);
});
test("each performance has a distinct salute and signature clock without mutating the match",()=>{
  const profiles=new Set();
  for(const {id} of roster){
    const m=createMatch({ids:[id,"dale"]}),before=structuredClone(m);
    const cue=stageMoment(m,1.25,false).players[0].salute;
    const ticks=Array.from({length:21},(_,i)=>signaturePhase("signature_"+id,i/20));
    assert.ok(ticks.every((n,i)=>!i||n>ticks[i-1]));
    profiles.add(JSON.stringify([cue,ticks[9]]));
    assert.deepEqual(m,before);
  }
  assert.equal(profiles.size,roster.length);
  for(const station of stations)assert.equal(obstructsGym(station.x,station.z),false);
});
test("a retried result cannot change a committed winner",()=>{
  const db=new DatabaseSync(":memory:");
  const sql={exec(statement,...bindings){
    const rows=db.prepare(statement).all(...bindings);
    return {toArray:()=>rows};
  }};
  try{
    const ladder=new FederationLadder({storage:{sql}},{});
    for(let i=0;i<2;i++)sql.exec("INSERT INTO entrants(player,room,wrestler,seat) VALUES(?,?,?,?)","user"+i,"room","chad",i);
    ladder.record({room:"room",winner:0});ladder.record({room:"room",winner:1});
    const rows=sql.exec("SELECT * FROM standings ORDER BY player").toArray();
    assert.deepEqual(rows.map(x=>x.rating),[1012,988]);
    assert.deepEqual(rows.map(x=>x.played),[1,1]);
    assert.deepEqual(ratings(1000,1000,null),[1000,1000]);
  }finally{db.close();}
});
test("a Brawl in the Dome cannot strand a wrestler on a turnbuckle indefinitely",()=>{
  const m=createMatch({mode:"singles",format:"brawl",ids:["justin","chelsea"],difficulty:"rookie",seed:136,venue:"dome"});
  for(let i=0;i<18000&&!m.result;i++)step(m);
  assert.equal(m.result?.method,"Standing ten-count");
  const p=createMatch(),a=p.players[0];a.x=5.5;a.z=4;
  step(p,[{act:"action"},{}]);assert.equal(a.mode,"perched");
  wait(p,211);assert.equal(a.mode,"ready");
});
test("fresh wrestlers retain more health against the same ordinary kick",()=>{
  const damage=rules=>{
    const m=createMatch({rules});
    m.players[0].x=-.47;m.players[1].x=.47;
    step(m,[{act:"kick"},{}]);wait(m,50);
    return 100-m.players[1].hp;
  };
  assert.ok(damage(5)>0);assert.ok(damage(5)<damage(4));
});

test("late pivot input survives eight ticks, live input wins and a reversal clears the intent",()=>{
  function queue(){
    const m=createMatch({rules:25,mode:"training",drill:"switch"});
    step(m,[{act:"grapple"},{}]);wait(m,7);
    step(m,[{act:"dodge"},{}]);wait(m,10);
    step(m,[{act:"punch"},{}]);
    assert.equal(m.players[0].mode,"grip");
    return m;
  }
  const saved=queue();wait(saved,8);
  assert.equal(saved.players[0].action,controlMoves.punch);
  const changed=queue();wait(changed,7);step(changed,[{act:"kick"},{}]);
  assert.equal(changed.players[0].action,controlMoves.kick);
  const denied=queue();
  step(denied,[{},{act:"grapple",guard:true}]);wait(denied,24);
  assert.equal(denied.players[0].mode,"held");
  assert.equal(denied.players[0].turnStart,null);
  assert.equal(denied.players[1].mode,"grip");
  assert.ok(!denied.events.some(e=>e.type==="throw"));
});
