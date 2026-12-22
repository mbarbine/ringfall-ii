// tests/arena-signage.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {venues} from "../src/league.js";
import {arenaSignage,fanSignage,signIdentity,signageText,signageEventLimit} from "../src/arena-signage.js";

const match=(extra={})=>createMatch({ids:["chad","dale"],rules:39,seed:17,...extra});
const hit=(extra={})=>({n:1,t:100,type:"signature",slot:0,target:1,attacker:0,defender:1,
  outcome:"hit",label:"Native signature",...extra});
function freeze(value){
  if(value&&typeof value==="object"&&!Object.isFrozen(value)){
    Object.freeze(value);for(const item of Object.values(value))freeze(item);
  }
  return value;
}

function nativeAerial(seat,act,id,outcome){
  const m=match({mode:"singles",spacing:"footwork-v3",directRoutes:"ring-v1"});
  const a=m.players[seat],b=m.players[1-seat];
  const run=(attack={},defense={})=>step(m,{[seat]:attack,[1-seat]:defense});
  Object.assign(a,{x:venues.dome.x-.35,z:venues.dome.z-.35});
  Object.assign(b,{x:2.2,z:1.4});
  run({act:"action",x:-1,z:-1});
  assert.equal(a.mode,"perched");
  for(let i=0;i<30;i++)run();
  run({act});
  assert.equal(a.action,id);
  let event;
  for(let i=0;i<140&&!event;i++){
    run({},outcome==="miss"?{x:-1,z:1,run:true}:outcome==="block"?{guard:true}:{});
    event=m.events.find(e=>e.move===id&&e.outcome);
  }
  assert.ok(event,"The ordinary launch and defense inputs resolved a native aerial");
  assert.equal(event.outcome,outcome);
  return {m,event};
}

test("native cover calls display only registered counts and clear the same-tick practice retry",()=>{
  const m=match({mode:"training",drill:"breakout"});
  const sequence=[];
  for(let tick=0;tick<=250;tick++){
    const cue=arenaSignage(m),before=JSON.stringify(m);
    if(sequence.at(-1)!==cue.count)sequence.push(cue.count);
    if(cue.count>0){
      const event=m.events.find(e=>e.n===cue.event.n);
      assert.equal(event.type,"count");
      assert.equal(Number(event.label),cue.count);
      assert.ok(event.t<=m.tick);
    }
    for(let i=0;i<5;i++)fanSignage(m,i,cue);
    assert.equal(JSON.stringify(m),before);
    if(tick<250)step(m,{0:{},1:{}});
  }
  assert.deepEqual(sequence,[0,1,2,0]);
  assert.equal(m.events.some(e=>e.type==="count"&&e.label==="3"),true);
  assert.equal(arenaSignage(m).short,"COVER","Outgoing three is not the new cover's count");
});

test("native standing count follows the emitted one-through-nine calls",()=>{
  const m=match({mode:"training",drill:"rise"}),numbers=[];
  for(let i=0;i<600;i++){
    const cue=arenaSignage(m);
    if(numbers.at(-1)!==cue.count)numbers.push(cue.count);
    assert.equal(cue.kind,"standing-count");
    if(cue.count)assert.equal(cue.event.label,String(cue.count));
    step(m,{0:{},1:{}});
  }
  assert.deepEqual(numbers,[0,1,2,3,4,5,6,7,8,9]);
  assert.equal(arenaSignage(m).kind,"result");
  assert.equal(arenaSignage(m).short,"PRACTICE");
});

test("count ownership rejects old targets, future calls and inferred age-based numbers",()=>{
  const m=match();m.tick=200;m.pin={attacker:0,defender:1,age:121};
  m.events=[{n:1,t:150,type:"count",slot:1,target:0,label:"2"},
    {n:2,t:201,type:"count",slot:0,target:1,label:"3"}];
  assert.equal(arenaSignage(m).count,0);
  m.events.unshift({n:0,t:140,type:"count",slot:0,target:1,label:"1"});
  assert.equal(arenaSignage(m).count,1);
  m.result={winner:0,method:"Pinfall",tick:220};
  assert.equal(arenaSignage(m).kind,"count");
});

test("near-fall wording requires an actual second count from the same cover",()=>{
  const m=match();m.tick=150;
  m.events=[{n:1,t:20,type:"cover",slot:0,target:1},
    {n:2,t:80,type:"count",slot:0,target:1,label:"1"},
    {n:3,t:140,type:"near-fall",slot:1,target:0,label:"Shoulder up at two!"}];
  assert.equal(arenaSignage(m).title,"SHOULDER UP");
  m.events.splice(2,0,{n:4,t:139,type:"count",slot:0,target:1,label:"2"});
  assert.equal(arenaSignage(m).title,"SHOULDER UP AT TWO");
  m.events.push(hit({t:149,n:5,type:"throw"}));
  assert.equal(arenaSignage(m).kind,"near-fall","A follow-up cannot erase the important call immediately");
  m.tick=315;
  assert.equal(arenaSignage(m).kind,"venue","Expired highlights clear without new events");
});

test("scenery breaks name the actual fixture, while table calls require a table",()=>{
  const m=match();m.tick=120;
  for(const [prop,label,short] of [["table","Through the table","TABLE BREAK"],
    ["lampLeft","Left light rig gives way","SCENERY BREAK"],["pallet","Pallet gives way","SCENERY BREAK"]]){
    m.events=[{n:1,t:100,type:"break",slot:0,target:1,prop,label}];
    const cue=arenaSignage(m);
    assert.equal(cue.short,short);
    assert.equal(cue.title.toLowerCase(),label.toLowerCase());
    if(prop!=="table")for(let i=0;i<5;i++)assert.ok(!fanSignage(m,i,cue).bottom.includes("TABLE"));
  }
});

test("blocked, missed and incomplete spectacle contacts never get a landed headline",()=>{
  const m=match();m.tick=120;
  for(const outcome of ["block","miss","evade","whiff","out-of-reach"]){
    m.events=[hit({outcome})];
    const cue=arenaSignage(m);
    assert.equal(cue.kind,outcome==="block"?"block":"miss");
    assert.doesNotMatch(cue.title,/CONNECTS|BIG THROW/);
    assert.equal(cue.slot,outcome==="block"?1:0);
  }
  m.events=[hit({outcome:undefined,contact:{outcome:"miss"},deck:[0,0,1]})];
  assert.equal(arenaSignage(m).kind,"miss");
  m.events=[hit({outcome:undefined})];
  assert.equal(arenaSignage(m).kind,"venue");
  m.events=[hit()];
  assert.equal(arenaSignage(m).kind,"signature");
});

for(const seat of [0,1])test(`native aerial hit, miss and guard records reach the board for seat ${seat+1}`,()=>{
  for(const [act,id] of [["kick","aerial_kick"],["punch","aerial_elbow"],["grapple","frog_splash"],["jump","aerial"]]){
    for(const outcome of ["hit","miss","block"]){
      const {m,event}=nativeAerial(seat,act,id,outcome),before=structuredClone(m);
      const cue=arenaSignage(m);
      assert.equal(cue.kind,outcome==="hit"?"dive-hit":outcome,id+" / "+outcome);
      assert.equal(cue.slot,outcome==="block"?1-seat:seat);
      assert.equal(cue.t,event.t);
      assert.equal(cue.short,outcome==="hit"?"AIR TIME":outcome==="block"?"BLOCKED":"MISSED");
      assert.deepEqual(m,before,"Reading the recorded contact leaves match authority untouched");
      m.tick=event.t-1;
      assert.equal(arenaSignage(m).kind,"venue","Future contact must not appear while seeking backward");
      m.tick=event.t;
      assert.deepEqual(arenaSignage(m),cue);
      m.tick=event.t+(outcome==="hit"?120:96);
      assert.equal(arenaSignage(m).kind,"venue","The completed call expires without another event");
    }
  }
});

test("failed aerial calls preserve official priority while ordinary strike failures stay quiet",()=>{
  for(const outcome of ["miss","block"]){
    const {m,event}=nativeAerial(0,"kick","aerial_kick",outcome);
    m.events.unshift({n:-2,t:event.t-21,type:"count",slot:0,target:1,label:"2"},
      {n:-1,t:event.t-20,type:"near-fall",slot:1,target:0});
    assert.equal(arenaSignage(m).short,"STILL TWO","A newer failed aerial cannot erase the near-fall");
    m.pin={attacker:1,defender:0,age:61};
    m.events.push({n:100,t:event.t-1,type:"count",slot:1,target:0,label:"1"});
    assert.equal(arenaSignage(m).short,"ONE","An active registered count has priority over both highlights");
  }
  const m=match();m.tick=120;
  for(const outcome of ["miss","block"]){
    m.events=[{n:1,t:100,type:outcome,slot:outcome==="block"?1:0,target:outcome==="block"?0:1,
      attacker:0,defender:1,move:"jab",outcome}];
    assert.equal(arenaSignage(m).kind,"venue","A routine jab does not headline the arena");
  }
});

test("results and scored falls have priority and keep the recorded contract score visible",()=>{
  const m=match({closeStart:true,contract:"flight"});m.tick=200;
  m.race.scores=[1,2];m.events=[hit({t:195})];
  m.pin={attacker:1,defender:0,age:60};
  m.events.push({n:2,t:200,type:"count",slot:1,target:0,label:"1"});
  assert.equal(arenaSignage(m).short,"ONE");
  assert.match(arenaSignage(m).score,/Air show.*1 – 2/);
  m.intermission={t:200,slot:1,method:"Pinfall"};m.score=[0,1];
  assert.equal(arenaSignage(m).kind,"round");
  m.result={winner:1,tick:200,method:"Pinfall"};
  assert.equal(arenaSignage(m).short,"WINNER");
  assert.match(arenaSignage(m).title,/DALE DAMAGE WINS/);
  m.result.winner=null;
  assert.equal(arenaSignage(m).short,"DRAW");
  assert.equal(arenaSignage(m).title,"MATCH DRAWN");
});

test("five sign bearers keep distinct voices and supporter responses across a rewind",()=>{
  const m=match();m.tick=140;m.events=[{t:100,n:1,type:"near-fall",slot:1,target:0}];
  const cue=arenaSignage(m),identity=Array.from({length:5},(_,i)=>signIdentity(17,i,2));
  assert.equal(new Set(identity.map(x=>x.voice)).size,5);
  assert.equal(new Set(identity.map(x=>x.favorite)).size,2);
  const before=Array.from({length:5},(_,i)=>fanSignage(m,i,cue));
  assert.ok(before.some(f=>f.favorite===1&&f.bottom==="STILL HERE!"));
  assert.ok(before.some(f=>f.favorite===0&&f.voice==="tactician"&&f.bottom==="SHOULDER UP"));
  m.tick=90;
  assert.ok(Array.from({length:5},(_,i)=>fanSignage(m,i)).every(f=>!f.response));
  m.tick=140;
  assert.deepEqual(Array.from({length:5},(_,i)=>fanSignage(m,i)),before);
  assert.notDeepEqual(signIdentity(17,1,2),signIdentity(91,1,2));
});

test("sign reactions arrive at individual delays instead of immediately changing every fan",()=>{
  const m=match();m.events=[hit()];
  m.tick=100;
  assert.ok(Array.from({length:5},(_,i)=>fanSignage(m,i)).every(f=>!f.response));
  const delays=Array.from({length:5},(_,i)=>signIdentity(17,i,2).delay);
  assert.ok(new Set(delays).size>1);
  m.tick=100+Math.min(...delays);
  const first=Array.from({length:5},(_,i)=>fanSignage(m,i));
  assert.ok(first.some(f=>f.response)&&first.some(f=>!f.response));
  m.tick=150;
  assert.ok(Array.from({length:5},(_,i)=>fanSignage(m,i)).every(f=>f.lift>=0&&f.lift<=1));
});

test("idle local signs change at a slow cadence, respect custom text and leave authority untouched",()=>{
  const m=match();m.players[0].design={name:"  🦅 Valley\n\tRegular "+"W".repeat(160)};
  const snapshot=structuredClone(m),initial=Array.from({length:5},(_,i)=>fanSignage(freeze(m),i));
  assert.ok(initial.every(f=>Array.from(f.top).length<=26&&Array.from(f.bottom).length<=24));
  const later={...m,tick:1100};
  assert.notDeepEqual(fanSignage(later,3),initial[3]);
  assert.deepEqual(m,snapshot);
  assert.equal(signageText(null),"");
  assert.equal(signageText("A\nB\tC\u0000D",5),"A B …");
  assert.ok(!signageText("🦅".repeat(20),10).includes("\ufffd"));
});

test("event scanning stays within its fixed recent window and future events cannot headline",()=>{
  const m=match();m.tick=150;
  m.events=[hit({type:"signature"}),...Array.from({length:signageEventLimit},(_,n)=>({n:n+2,t:145,type:"punch",slot:0,target:1,outcome:"hit"}))];
  assert.equal(arenaSignage(m).kind,"venue");
  m.events.push(hit({n:1000,t:151}));
  assert.equal(arenaSignage(m).kind,"venue");
  m.events.push({n:1001,t:150,type:"reversal",slot:1,target:0});
  assert.equal(arenaSignage(m).kind,"reversal");
});

test("tag results recognize the actual winning team",()=>{
  const m=match({mode:"tag",ids:["chad","dale","mondo","thomas"],seed:1200});m.tick=140;
  m.result={winner:2,team:0,method:"Pinfall",tick:100};
  const cue=arenaSignage(m);
  assert.equal(cue.title,"TEAM 1 WINS");
  assert.equal(cue.team,0);
  assert.match(cue.sub,/CHAD/);
  assert.match(cue.sub,/MONDO/);
  assert.equal(fanSignage(m,0).favorite,0,"This sign bearer supports the winner's teammate");
  assert.equal(fanSignage(m,0).bottom,"OUR NIGHT!");
  assert.equal(fanSignage(m,1).bottom,"RESPECT","The opposing fan does not claim the win");
  assert.ok(Array.from({length:5},(_,i)=>fanSignage(m,i).top).every(top=>top==="TEAM 1"));
  m.result.tick=160;
  assert.equal(arenaSignage(m).team,null,"An unplayed team result cannot leak into a rewind");
});

test("elimination identifies the eliminated wrestler and respects individual royale loyalty",()=>{
  const m=match({mode:"royale",ids:["chad","dale","mondo","thomas"]});m.tick=140;
  m.players[2].eliminated=true;
  m.events=[{n:1,t:100,type:"elimination",slot:0,target:2,label:"Both feet down · eliminated"}];
  const cue=arenaSignage(m);
  assert.equal(cue.slot,2);
  assert.match(cue.sub,/MONDO/);
  assert.equal(fanSignage(m,0).favorite,2);
  assert.equal(fanSignage(m,0).bottom,"STILL WATCHING");
  assert.equal(fanSignage(m,1).favorite,1);
  assert.equal(fanSignage(m,1).bottom,"FIELD NARROWS");
  m.options.seed=1200;
  assert.equal(fanSignage(m,0).favorite,0);
  assert.equal(fanSignage(m,0).bottom,"ONE DOWN","Same parity does not create a team in royale");
});

test("major landed moments and wins keep the five sign voices distinct",()=>{
  const m=match();m.tick=140;m.events=[hit({slot:1,target:0,attacker:1,defender:0})];
  const reactions=Array.from({length:5},(_,i)=>fanSignage(m,i));
  assert.equal(new Set(reactions.map(f=>f.bottom)).size,5);
  assert.equal(reactions[0].bottom,"YES!");
  assert.equal(reactions[1].bottom,"RESET. BREATHE.");
  assert.equal(reactions[2].bottom,"VALLEY APPROVED");
  assert.equal(reactions[3].bottom,"WELL THEN.");
  assert.equal(reactions[4].bottom,"ONE MORE!");
  m.result={winner:1,method:"Pinfall",tick:100};
  const winners=Array.from({length:5},(_,i)=>fanSignage(m,i));
  assert.equal(new Set(winners.map(f=>f.bottom)).size,5);
  assert.equal(winners[1].bottom,"RESPECT");
  assert.ok(winners.every(f=>Array.from(f.bottom).length<=24));
});
