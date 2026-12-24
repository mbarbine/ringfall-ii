// tests/adrenaline.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createMatch,step,bot} from "../src/simulation.js";
import {adrenalineDefaults,normalizeAdrenalineTuning,adrenalineEligible,adrenalineStatus} from "../src/adrenaline.js";
import {kineticPolicy,staminaCap} from "../src/kinetic-recovery.js";
import {damageFactor} from "../src/endurance.js";

const json=value=>JSON.parse(JSON.stringify(value));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
function card(options={}){
  const m=createMatch({ids:["chad","dale"],venue:"dome",mode:"singles",kineticPolicy,
    adrenaline:{...adrenalineDefaults,triggerWindowSeconds:0},...options});
  m.players.forEach((f,i)=>Object.assign(f,{x:i%2?4:-4,z:i>1?3:-3}));
  return m;
}
function qualify(m,slot=0,stamina=0){
  Object.assign(m.players[slot],{hp:25,stamina});
  for(const p of m.players)if(p.slot!==slot)p.hp=50;
  return m.players[slot];
}
const human=m=>Object.fromEntries(m.players.map(f=>[f.slot,{}]));
function tick(m,commands={}){step(m,{...human(m),...commands});}

test("adrenaline tuning is versioned, finite, bounded and strips untrusted state",()=>{
  for(const value of [null,undefined,true,[],{}, {version:2}])assert.equal(normalizeAdrenalineTuning(value),null);
  assert.deepEqual(normalizeAdrenalineTuning({version:1}),adrenalineDefaults);
  assert.deepEqual(normalizeAdrenalineTuning({version:1,enabled:false}),{...adrenalineDefaults,enabled:false});
  const tuned=normalizeAdrenalineTuning({version:1,durationSeconds:Infinity,healthThreshold:NaN,
    fatigueThreshold:-10,opponentHealthThreshold:500,triggerWindowSeconds:-1,used:true,reserve:5000});
  assert.deepEqual(tuned,{...adrenalineDefaults,fatigueThreshold:1,opponentHealthThreshold:100,triggerWindowSeconds:0});
  assert.equal(normalizeAdrenalineTuning({version:1,durationSeconds:500}).durationSeconds,30);
});

for(const slot of [0,1])test(`health and fatigue thresholds are inclusive and independent of opponent fatigue, seat ${slot}`,()=>{
  for(const reserve of [0,10,1000]){
    const m=card(),f=qualify(m,slot),rival=m.players[1-slot];
    f.stamina=staminaCap(f)*.25;rival.stamina=reserve;
    assert.equal(adrenalineEligible(m,f),true);
    tick(m);
    assert.equal(m.adrenaline.slot,slot);
    assert.equal(adrenalineStatus(m,f).active,true);
    assert.equal(m.events.filter(e=>e.type==="adrenaline").length,1);
  }
});

test("each missing trigger condition holds the boost and never spends its once-per-match allowance",()=>{
  const fixtures=[
    m=>m.players[0].hp=25.001,
    m=>m.players[0].stamina=staminaCap(m.players[0])*.2501,
    m=>m.players[1].hp=49.999,
    m=>m.players[0].hp=0,
    m=>m.players[0].eliminated=true,
    m=>m.players[1].eliminated=true,
    m=>m.intermission={t:0,slot:1,method:"fixture"},
    m=>m.phase="result",
  ];
  for(const change of fixtures){
    const m=card();qualify(m);change(m);
    assert.equal(adrenalineEligible(m,m.players[0]),false);
    tick(m);
    assert.equal(m.adrenaline.used,false);
    assert.equal(m.events.some(e=>e.type==="adrenaline"),false);
  }
});

test("fatigue uses the individual wrestler's full stamina capacity",()=>{
  for(const id of ["chad","dale","atlas","nova"]){
    const m=card({ids:[id,id==="dale"?"chad":"dale"]}),f=qualify(m);
    f.stamina=staminaCap(f)*.25;
    assert.equal(adrenalineEligible(m,f),true,id);
    f.stamina+=.001;
    assert.equal(adrenalineEligible(m,f),false,id);
  }
});

test("seeded delay counts only eligible simulation ticks and rechecks health before activation",()=>{
  const m=card({adrenaline:adrenalineDefaults});qualify(m);
  const delay=m.adrenaline.triggerAfterTicks;
  assert.ok(delay>1 && delay<=120);
  for(let i=0;i<delay-1;i++)tick(m,{0:{guard:true}});
  assert.equal(m.adrenaline.used,false);
  const waited=m.adrenaline.eligibleTicks;
  m.players[1].hp=49;
  for(let i=0;i<50;i++)tick(m,{0:{guard:true}});
  assert.equal(m.adrenaline.eligibleTicks,waited);
  assert.equal(m.adrenaline.used,false);
  m.players[1].hp=50;
  tick(m,{0:{guard:true}});
  assert.equal(m.adrenaline.used,false);
  tick(m,{0:{guard:true}});
  assert.equal(m.adrenaline.used,true);
  assert.equal(m.adrenaline.startTick,m.tick);
});

test("different seeds vary activation timing without consuming the combat random stream",()=>{
  const delays=new Set();
  for(let seed=1;seed<=12;seed++){
    const m=card({seed,adrenaline:adrenalineDefaults});qualify(m);
    delays.add(m.adrenaline.triggerAfterTicks);
    const rng=m.rng;
    while(!m.adrenaline.used && m.tick<200)tick(m,{0:{guard:true}});
    assert.equal(m.adrenaline.startTick,m.adrenaline.triggerAfterTicks+1);
    assert.equal(m.rng,rng);
  }
  assert.ok(delays.size>8);
});

test("one global activation selects an eligible opponent in a four-wrestler card",()=>{
  const m=card({mode:"tag",ids:["chad","dale","mondo","sonny"]});
  qualify(m,0);m.players[2].hp=25;m.players[2].stamina=0;
  m.players[1].hp=49;m.players[3].hp=49;
  assert.equal(adrenalineEligible(m,m.players[0]),false,"a healthy teammate cannot qualify a wrestler");
  m.players[2].hp=100;
  assert.equal(adrenalineEligible(m,m.players[0]),false,"teammate health is still ignored");
  m.players[2].hp=25;m.players[1].hp=50;
  assert.equal(adrenalineEligible(m,m.players[0]),true);
  assert.equal(adrenalineEligible(m,m.players[2]),true);
  tick(m);
  assert.ok([0,2].includes(m.adrenaline.slot));
  assert.equal(m.events.filter(e=>e.type==="adrenaline").length,1);
  const owner=m.adrenaline.slot;
  for(let i=0;i<800;i++)tick(m,{0:{guard:true},2:{guard:true}});
  assert.equal(m.adrenaline.slot,owner);
  assert.equal(m.events.filter(e=>e.type==="adrenaline").length,1);
});

test("free-for-all trigger ignores eliminated healthy opponents",()=>{
  const m=card({mode:"royale",ids:["chad","dale","mondo","sonny"]});qualify(m);
  for(const p of m.players.slice(1)){p.hp=49;p.eliminated=true;}
  m.players[1].hp=100;
  assert.equal(adrenalineEligible(m,m.players[0]),false);
  m.players[1].eliminated=false;
  tick(m);
  assert.equal(m.adrenaline.used,true);
});

for(const durationSeconds of [1,10,30])test(`immunity lasts exactly ${durationSeconds*60} ticks and returns saved fatigue`,()=>{
  const m=card({adrenaline:{...adrenalineDefaults,triggerWindowSeconds:0,durationSeconds}}),f=qualify(m,0,7);
  Object.assign(f,{mode:"stun",age:0,duration:100000});
  tick(m);
  assert.equal(m.adrenaline.endTick-m.adrenaline.startTick,durationSeconds*60);
  assert.equal(f.stamina,staminaCap(f));
  assert.equal(m.adrenaline.reserve,7);
  const end=m.adrenaline.endTick;
  while(m.tick<end-1){tick(m);assert.equal(f.stamina,staminaCap(f));}
  assert.equal(adrenalineStatus(m,f).active,true);
  near(adrenalineStatus(m,f).remainingSeconds,1/60);
  tick(m);
  assert.equal(adrenalineStatus(m,f).active,false);
  assert.equal(f.stamina,7);
  assert.equal(Object.getOwnPropertyDescriptor(f,"stamina").get,undefined);
  assert.equal(m.adrenaline.used,true);
});

for(const act of ["punch","kick","jump","dodge"])test(`zero-reserve ${act} starts through ordinary inputs without a stamina charge`,()=>{
  const m=card(),f=qualify(m);
  tick(m,{0:{act,pressId:1}});
  const receipt=f.inputReceipts?.find(r=>r.pressId===1 && r.status==="started");
  assert.ok(receipt,JSON.stringify(f.inputReceipts));
  assert.equal(f.stamina,staminaCap(f));
  assert.equal(m.adrenaline.reserve,0);
  assert.equal(f.hp,25);
  assert.equal(f.hype,0);
});

test("held guard, sprint fatigue and fatigue-related damage factors use full effective reserve",()=>{
  const m=card(),f=qualify(m);
  tick(m,{0:{guard:true}});
  assert.equal(f.guard,true);
  for(let i=0;i<60;i++)tick(m,{0:{guard:true}});
  assert.equal(f.stamina,staminaCap(f));
  for(let i=0;i<30;i++)tick(m,{0:{x:1,run:true}});
  assert.equal(m.adrenaline.reserve,0);
  assert.equal(f.stamina,staminaCap(f));
  assert.ok(f.speed>3);
  near(damageFactor(m,f),damageFactor(m,{...f,stamina:staminaCap(f)}));
});

test("grapple acquisition, imported carry drains and release stay available at zero saved reserve",()=>{
  for(const owner of [0,1]){
    const m=card(),a=qualify(m,owner),b=m.players[1-owner];
    Object.assign(a,{x:-.45,z:0});Object.assign(b,{x:.45,z:0});
    tick(m,{[owner]:{act:"grapple",pressId:1}});
    assert.equal(a.mode,"grip");
    tick(m,{[owner]:{act:"prop",pressId:2}});
    for(let i=0;i<40 && a.mode==="grip";i++)tick(m);
    assert.equal(a.mode,"carrier");
    for(let i=0;i<15;i++)tick(m,{[owner]:{x:1}});
    assert.equal(a.mode,"carrier");
    assert.equal(a.stamina,staminaCap(a));
    assert.equal(m.adrenaline.reserve,0);
    tick(m,{[owner]:{act:"kick",pressId:3}});
    for(let i=0;i<130 && b.mode!=="down";i++)tick(m);
    assert.equal(b.mode,"down");
    assert.ok(b.hp<50);
    assert.equal(m.events.filter(e=>e.outcome==="hit" && e.attacker===owner).length,1);
    assert.equal(m.adrenaline.reserve,0);
  }
});

test("real incoming damage and knockdowns remain possible during immunity",()=>{
  const m=card(),f=qualify(m),p=m.players[1];
  Object.assign(f,{x:-.45,z:0});Object.assign(p,{x:.45,z:0});
  tick(m,{1:{act:"kick",pressId:1}});
  for(let i=0;i<80 && f.hp===25;i++)tick(m);
  assert.ok(f.hp<25,"immunity must not protect HP");
  assert.equal(adrenalineStatus(m,f).active,true);
  assert.equal(f.stamina,staminaCap(f));
  Object.assign(f,{mode:"down",age:0,duration:180,landed:true});
  for(let i=0;i<45;i++)tick(m);
  assert.equal(adrenalineStatus(m,f).active,true);
  assert.equal(m.adrenaline.reserve,0);
});

test("CPU decisions see the same available budget as a normally fresh wrestler",()=>{
  const m=card(),f=qualify(m);
  tick(m);
  const fresh=structuredClone(m);
  delete fresh.options.adrenaline;delete fresh.adrenaline;
  assert.deepEqual(bot(m,f),bot(fresh,fresh.players[0]));
});

test("structuredClone and JSON checkpoints resume active immunity without losing saved fatigue",()=>{
  const m=card({adrenaline:{...adrenalineDefaults,triggerWindowSeconds:0,durationSeconds:1}}),f=qualify(m,0,6);
  tick(m,{0:{act:"kick",pressId:1}});
  for(let i=0;i<12;i++)tick(m);
  const clones=[structuredClone(m),json(m)];
  assert.equal(clones[0].adrenaline.reserve,6);
  assert.equal(clones[0].players[0].stamina,staminaCap(f));
  for(let i=0;i<100;i++){
    const commands=i===10?{0:{act:"jump",pressId:2}}:{0:{guard:true}};
    tick(m,commands);for(const restored of clones)tick(restored,commands);
    for(const restored of clones)assert.deepEqual(json(restored),json(m));
  }
  assert.equal(m.adrenaline.restored,true);
  assert.ok(m.players[0].stamina<7,"expiry must not keep the virtual full bar");
});

test("ending the match or eliminating the boosted wrestler restores fatigue and shortens the visible interval",()=>{
  for(const stop of [m=>m.phase="result",m=>m.players[0].eliminated=true,m=>m.players[0].hp=0]){
    const m=card(),f=qualify(m,0,4);tick(m);const start=m.tick;
    stop(m);tick(m);
    assert.equal(adrenalineStatus(m,f).active,false);
    assert.equal(m.adrenaline.endTick,m.tick);
    assert.ok(m.adrenaline.endTick<=start+1);
    assert.ok(f.stamina<5);
    assert.equal(m.adrenaline.used,true);
  }
});

test("an Iron Man scored-fall reset restores round stamina without restarting or reusing adrenaline",()=>{
  const m=card({format:"ironman-5"}),f=qualify(m,0,3);tick(m);
  const end=m.adrenaline.endTick,start=m.adrenaline.startTick;
  m.intermission={t:m.tick,slot:1,method:"Pinfall"};
  for(let i=0;i<96;i++)tick(m);
  assert.equal(m.intermission,null);
  assert.equal(m.adrenaline.startTick,start);
  assert.equal(m.adrenaline.endTick,end);
  assert.equal(m.adrenaline.reserve,staminaCap(m.players[0]));
  assert.equal(adrenalineStatus(m,m.players[0]).active,true);
  while(m.tick<end)tick(m);
  qualify(m);tick(m);
  assert.equal(m.events.filter(e=>e.type==="adrenaline").length,1);
  const rematch=createMatch(m.options);
  assert.equal(rematch.adrenaline.used,false);
  qualify(rematch);tick(rematch);
  assert.equal(rematch.adrenaline.used,true);
});

test("same recorded options and commands reproduce the entire seeded match state",()=>{
  const a=card({seed:971,adrenaline:adrenalineDefaults}),b=card({...a.options});
  qualify(a);qualify(b);
  for(let i=0;i<900;i++){
    const commands={0:i%100===20?{act:"kick",pressId:i}:i%100<30?{x:1,run:true}:{guard:true}};
    tick(a,commands);tick(b,commands);
  }
  assert.deepEqual(json(a),json(b));
  assert.equal(a.events.filter(e=>e.type==="adrenaline").length,1);
});

test("unmarked, disabled and historical cards preserve their existing authority path",()=>{
  const baseline=createMatch({ids:["chad","dale"]}),invalid=createMatch({ids:["chad","dale"],adrenaline:{version:2}});
  for(let i=0;i<250;i++){step(baseline);step(invalid);}
  assert.deepEqual(baseline,invalid);
  assert.equal(Object.hasOwn(baseline.options,"adrenaline"),false);
  assert.equal(Object.hasOwn(baseline,"adrenaline"),false);
  const disabled=card({adrenaline:{...adrenalineDefaults,enabled:false}});qualify(disabled);tick(disabled);
  assert.equal(disabled.adrenaline,undefined);
  assert.ok(disabled.players[0].stamina<1);
  for(const rules of [1,29,30,38]){
    const a=createMatch({rules}),b=createMatch({rules,adrenaline:adrenalineDefaults});
    for(let i=0;i<20;i++){step(a);step(b);}
    assert.deepEqual(a,b,`rules ${rules}`);
  }
});

test("an ordinary saved input recording naturally earns one full boost from an untouched match start",()=>{
  const fixture=JSON.parse(readFileSync(new URL("./fixtures/adrenaline-recording.json",import.meta.url),"utf8"));
  const {recording,provenance}=fixture,m=createMatch(recording.options);
  assert.equal(m.version,recording.v);
  assert.ok(m.players.every(f=>f.hp===100 && f.stamina===staminaCap(f)));
  let cursor=0,cmd={};
  while(m.tick<provenance.ticks && m.phase==="live"){
    while(cursor<recording.changes.length && recording.changes[cursor][0]===m.tick)
      cmd=recording.changes[cursor++][1];
    if(m.tick===provenance.activation.before.tick){
      const [f,p]=m.players;
      assert.deepEqual({tick:m.tick,hp:f.hp,stamina:f.stamina,opponentHp:p.hp,opponentStamina:p.stamina},
        provenance.activation.before);
      assert.equal(adrenalineEligible(m,f),true);
    }
    step(m,{0:cmd});
    const expected=provenance.observations.find(row=>row.tick===m.tick);
    if(expected){
      assert.equal(m.phase,expected.phase);
      assert.deepEqual(m.players.map(f=>({hp:f.hp,stamina:f.stamina,mode:f.mode})),expected.players);
      assert.deepEqual(m.adrenaline,expected.adrenaline);
    }
  }
  assert.equal(m.tick,provenance.ticks);
  assert.equal(m.adrenaline.startTick,2270);
  assert.equal(m.adrenaline.endTick,2870);
  assert.equal(m.events.filter(e=>e.type==="adrenaline").length,1);
  assert.equal(adrenalineStatus(m,m.players[0]).active,false);
});
