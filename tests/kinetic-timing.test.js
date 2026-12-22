import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {kineticPolicy} from "../src/kinetic-recovery.js";
import {cpuCommand} from "../src/cpu-brain.js";
import {guidance} from "../src/controls.js";
import {signatureRig} from "../tools/signature-rigs.mjs";

const tick=(m,cmd={})=>step(m,[cmd,{}]);
const card=(options={})=>createMatch({ids:["chad","dale"],spacing:"footwork-v3",seed:6,
  difficulty:"hard",kineticPolicy,...options});
function reach(policy=kineticPolicy,age=37){
  const m=card({kineticPolicy:policy}),[a,b]=m.players;
  a.x=0;b.x=1.69;a.z=b.z=0;
  tick(m,{act:"grapple",pressId:1});
  for(let i=0;i<age;i++)tick(m);
  assert.equal(a.action,"grapple_miss");
  assert.equal(m.events.at(-1)?.type,"miss");
  return m;
}

test("a missed Grab keeps its full recovery and spends one late press on the exit tick",()=>{
  for(const act of ["punch","kick"]){
    const m=reach(),[a]=m.players;
    const exit=m.tick+a.duration-a.age;
    assert.equal(guidance(m,a,{},{}).cue,"Queue Punch or Kick");
    const cmd={act,pressId:2};
    tick(m,cmd);
    assert.equal(a.inputFeedback.status,"queued");
    assert.match(guidance(m,a,{},{}).cue,/queued · Guard cancels/);
    tick(m,{act,pressId:3});
    assert.equal(a.inputFeedback.reason,"queue-full");
    while(m.tick<exit-1)tick(m);
    assert.equal(a.action,"grapple_miss");
    tick(m,cmd);
    assert.equal(a.actionStartedAt,exit);
    assert.equal(a.actionPressId,2);
    assert.equal(a.strikeKey,act==="punch"?"P":"K");
    assert.deepEqual(a.inputReceipts.filter(r=>r.pressId===2).map(r=>r.status),["queued","started"]);
  }
});

test("a reach cannot store a premature attack, change targets or override a defense",()=>{
  for(const m of [reach("response-v2"),reach(kineticPolicy,36)]){
    tick(m,{act:"punch"});
    assert.equal(m.players[0].pendingPresses.length,0);
    assert.equal(m.players[0].inputFeedback.status,"rejected");
  }
  for(const cancel of [{guard:true},{run:true,x:-1},{neutral:true},null]){
    const m=reach(),[a,b]=m.players;
    tick(m,{act:"kick"});
    if(!cancel)b.outside=true;
    tick(m,cancel??{});
    assert.equal(a.pendingPresses.length,0);
    assert.equal(a.inputFeedback.status,"canceled");
    for(let i=0;i<6;i++)tick(m);
    assert.equal(a.mode,"ready");
  }
});

test("the CPU closes a missed reach only after its read and steps away below six stamina",()=>{
  const early=reach(kineticPolicy,19);
  assert.deepEqual(cpuCommand(early,early.players[1],{}),{});
  const m=reach(kineticPolicy,28),[a,b]=m.players,rng=m.rng;
  assert.ok(cpuCommand(m,b,{}).x<0);
  b.x=1.15;b.stamina=5;
  const rest=cpuCommand(m,b,{act:"kick"});
  assert.ok(rest.x>0 && !rest.act && !rest.run);
  assert.equal(cpuCommand(m,b,{guard:true}).guard,true);
  assert.equal(m.rng,rng);
  const age=a.age;
  a.age=8; // Previous miss predates this new wind-up.
  assert.deepEqual(cpuCommand(m,b,{}),{});
  a.age=age;
  a.target=b.slot+1;
  assert.deepEqual(cpuCommand(m,b,{}),{});
  const old=reach("response-v2",28);
  assert.deepEqual(cpuCommand(old,old.players[1],{}),{});
});

test("a light stick tilt walks under Run and resting tapers to normal at eight stamina",()=>{
  function gain(input,stamina,policy=kineticPolicy,down=false){
    const m=card({kineticPolicy:policy}),[a]=m.players;
    a.stamina=stamina;
    if(down)Object.assign(a,{mode:"down",age:12,duration:80,landed:true});
    tick(m,input);
    return [Number(((a.stamina-stamina)*60).toFixed(5)),a.speed,a.runTicks];
  }
  const tilt={x:-38/127};
  assert.deepEqual(gain({...tilt,run:true},6),gain(tilt,6));
  assert.equal(gain({...tilt,run:true},6,"response-v2")[0],-3);
  assert.equal(gain({x:-39/127,run:true},6)[0],-3);
  assert.equal(gain({},4)[0],19.5);
  assert.equal(gain({x:-1},6)[0],13.75);
  assert.equal(gain({},6,kineticPolicy,true)[0],10.75);
  assert.equal(gain({},8)[0],18);
  assert.equal(gain({},4,"response-v2")[0],18);
});

test("opposing the landing slide brakes without reversing or altering flight",()=>{
  function land(input,policy=kineticPolicy){
    const m=card({kineticPolicy:policy,movementTuning:{version:2}}),[a]=m.players;
    for(let i=0;i<10;i++)tick(m,{x:-1});
    tick(m,{act:"jump",x:-1});
    for(let i=0;i<33;i++)tick(m);
    assert.equal(a.mode,"jump");
    tick(m,input);
    assert.equal(a.mode,"ready");
    return [a.landingMotion,a.vx];
  }
  const [normal,coast]=land({});
  const [braced,slower]=land({x:1});
  assert.deepEqual(normal,braced);
  assert.ok(coast<slower && slower<0);
  for(const input of [{x:-1},{z:1},{x:1,guard:true}])assert.equal(land(input)[1],coast);
  assert.equal(land({x:1},"response-v2")[1],coast);
});

for(const slot of [0,1])for(const light of [false,true]){
  test(`Event Horizon clearance and Bash Landing support in seat ${slot}, light and reduced ${light}`,async()=>{
    const rear=await signatureRig({owner:"nova",target:"chelsea",slot,test:"rear"},{light,reduced:light});
    assert.deepEqual([rear.at,rear.impact],[44,119]);
    assert.ok(rear.low>=250 && rear.head<175 && rear.hip<160 && rear.settle<20,JSON.stringify(rear));
    const front=await signatureRig({owner:"britt",target:"wrecking_ball",slot,test:"front"},{light,reduced:light});
    assert.deepEqual([front.at,front.impact],[30,79]);
    assert.ok(front.samples>0 && front.support<5 && front.head<310 && front.hip<225 &&
      front.settle<20 && front.hand<150,JSON.stringify(front));
  });
}
