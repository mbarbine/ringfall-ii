// tests/first-bell.test.js
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {createMatch,step} from "../src/simulation.js";
import {packFrame,readFrame} from "../src/broadcast.js";
import {roster} from "../src/league.js";
import {strikes,throws} from "../src/spotbook.js";
import {observeDecisions} from "../src/exchange-read.js";
import art from "../src/data/visuals.json" with {type:"json"};

const room=m=>readFrame(createMatch(m.options),JSON.parse(JSON.stringify(packFrame(m))));
const jump=i=>i===0?{act:"jump"}:i===4?{act:"grapple"}:{};
const close={closeStart:true};
const routes=[
  [{}, "bell_cutter"],[{x:1},"quarry_spinebuster"],
  [{z:-1},"mill_whirl"],[{z:1},"switch_side_toss"]
];
test("only the new singles opening changes the bell and it survives a replay",()=>{
  for(const options of [{rules:30},{mode:"online"},{mode:"tag",ids:["dale","chad","vex","nova"]},{mode:"training"}])
    assert.deepEqual(createMatch({...options,...close}),createMatch(options));
  const m=createMatch(close);
  assert.deepEqual(createMatch(m.options),m);
  assert.equal(m.players[1].x-m.players[0].x,1.1);
});
test("both seats can catch in four directions, with a single damage event on the landing",()=>{
  for(const slot of [0,1])for(const [dir,id] of routes) {
    const m=createMatch(close),p=m.players[1-slot],a=m.players[slot];
    const replay=createMatch(m.options);
    for(let i=0;i<99;i++) {
      const cmd=i===4?{...jump(i),x:(dir.x??0)*(slot?-1:1),z:(dir.z??0)*(slot?-1:1)}:jump(i);
      const both={[slot]:cmd,[1-slot]:{}};
      step(m,both);step(replay,both);
      if(i===7)assert.equal(room(m).players[slot].flight.finish,id);
      if(i===19) {
        assert.equal(a.action,id);
        assert.equal(p.mode,"thrown");
        assert.equal(p.hp,100);
      }
    }
    assert.equal(m.events.filter(e=>e.aerialCatch).length,1);
    assert.deepEqual(m.events.filter(e=>e.outcome==="hit").map(e=>e.type),["throw"]);
    assert.ok(p.hp<100);
    assert.deepEqual(m,replay);
  }
});
test("space, early guard, a sidestep or a reversal each defeat a flying clinch",()=>{
  for(const stop of ["short","block","evade","reversal"]) {
    const m=createMatch({closeStart:stop!=="short"});
    for(let i=0;i<100;i++)step(m,[jump(i),stop==="block"?{guard:true}:
      stop==="evade" && i===13?{act:"dodge"}:stop==="reversal" && i===25?{act:"grapple"}:{}]);
    assert.ok(m.events.some(e=>e.outcome===stop || e.type===stop),stop);
    assert.equal(m.players[1].hp,100);
    assert.equal(m.events.some(e=>e.type==="throw"),false);
  }
});

async function rig(id) {
  const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  return buildActor(id,scene);
}
const world=b=>b.getWorldPosition(new Vector3());
test("the loaded rigs visibly move on startup and stay finite through all four gathers",async()=>{
  const actors=await Promise.all(["chad","dale"].map(rig));
  const trace=(act,dir={})=>{
    const m=createMatch(close),points=[];
    for(let i=-3;i<(act==="jump"?94:5);i++){
      if(i>=0)step(m,[i===0?{act}:act==="jump"&&i===4?{...jump(i),...dir}:{},{}]);
      poseCard(actors,m);
      for(const actor of actors)for(const c of actor.contacts)for(const chain of [c.arm,c.leg]){
        const d=world(chain.tip).distanceTo(world(chain.upper));
        assert.ok(Number.isFinite(d) && d<chain.first+chain.second+.002);
      }
      points.push(actors[0].contacts.flatMap(c=>[world(c.arm.tip),world(c.leg.tip)]));
    }
    return points.slice(3);
  };
  try {
    const idle=trace(null);
    for(const act of ["punch","kick"]) {
      const samples=trace(act).map((limbs,i)=>Math.max(...limbs.map((p,k)=>
        k%2===(act==="punch"?0:1)?p.distanceTo(idle[i][k]):0)));
      console.log(act,"tip displacement in mm, age 0–4",samples.map(x=>Math.round(1000*x)));
      assert.ok(samples[2]>.01);
    }
    for(const [dir] of routes){
      trace("jump",dir);
      // Withhold eight samples just before impact, as in a stalling replay.
      // A stale airborne pose must not hang above the scored mat contact.
      const m=createMatch(close),rider=actors[1];
      for(let i=0;i<96;i++){
        step(m,[i===4?{...jump(i),...dir}:jump(i),{}]);
        const f=m.players[1];
        if(f.mode==="thrown" && f.duration-f.age<8)continue;
        poseCard(actors,m);
        if(f.mode==="down" && f.landed)break;
      }
      assert.equal(m.players[1].landed,true);
      const belt=world(rider.bones.pelvis).y-rider.root.position.y;
      assert.ok(belt>.09 && belt<.22,"pelvis above the mat on landing in m = "+belt);
    }
  } finally {actors.forEach(a=>a.release());}
});

test("the flying catch and mount rush lessons require their actual finishes",()=>{
  for(const drill of ["skycatch","thunder"])for(const complete of [true,false]){
    const m=createMatch({mode:"training",drill});
    for(let t=0;t<160 && !m.result;t++) {
      const cmd=drill==="skycatch"?(!complete && t===4?{act:"punch"}:jump(t)):
        t===0?{act:"punch",guard:true}:t<4?{act:complete && t===2?"kick":"punch"}:{};
      step(m,{0:cmd});
    }
    assert.equal(m.progress,complete?1:0,drill);
    assert.equal(!!m.result,complete,drill);
    if(complete)assert.equal(m.result.method,"Drill complete");
  }
});

test("a single unedited bout links the cutter, buffered mount and all three follow-ups",()=>{
  for(const cancel of [false,true]){
    const m=createMatch(close);
    for(let i=0;i<195;i++){
      const cmd=i===73?{act:"punch",guard:true}:i>=74 && i<=76?{act:i===75?"kick":"punch"}:
        cancel && i===80?{act:"dodge"}:jump(i);
      step(m,[cmd,{}]);
      if(i===77) {
        assert.deepEqual(m.players[0].groundPress.ride.map(press=>press.body),[false,true,false]);
        assert.equal(room(m).players[0].groundPress,undefined);
      }
    }
    const hits=m.events.filter(e=>e.outcome==="hit");
    assert.equal(hits[0].move,"bell_cutter");
    assert.equal(hits.length,cancel?1:5);
    if(!cancel) {
      assert.deepEqual(hits.map(e=>e.t),[73,122,142,163,184]);
      assert.equal(hits.at(-1).label,"Thunder Roll");
      assert.equal(hits.at(-1).mark,true);
    }
  }
});

test("ten Kick edges become ten separate guarded contacts across the roster",()=>{
  for(const [i,f] of roster.entries())for(const interval of [1,6,12]) {
    const m=createMatch({mode:"training",drill:"ten",ids:[f.id,roster[(i+3)%roster.length].id]});
    const trace=observeDecisions(m),launches=[];
    for(let t=0;t<370 && !m.result;t++) {
      step(m,{0:t<interval*10 && t%interval===0?{act:"kick"}:{}});
      const a=m.players[0];
      if(a.mode==="attack" && !a.age)launches.push(a.inputFeedback.pressedAt);
    }
    assert.deepEqual(launches,Array.from({length:10},(_,n)=>1+n*interval));
    assert.equal(trace.filter(r=>r.status==="started").length,10);
    assert.ok(trace.every(r=>r.options.some(o=>o.id===r.move)));
    assert.equal(m.players[1].blocks,10);
    assert.equal(m.result?.method,"Drill complete");
  }
});
test("a full kick burst in ordinary singles is interruptible and never retargets a fallen rival",()=>{
  for(const slot of [0,1])for(const mode of ["block","out-of-range","guard-cancel","down"]){
    const m=createMatch({closeStart:mode!=="out-of-range"});
    const f=m.players[slot],p=m.players[1-slot];
    for(let t=0;t<375;t++){
      const c=t<10?{act:"kick"}:t===10 && mode==="guard-cancel"?{guard:true}:{};
      step(m,{[slot]:c,[1-slot]:{guard:mode==="block"}});
      if(t===9)assert.equal(f.pendingPresses.length,9);
    }
    assert.equal(f.pendingPresses.length,0);
    if(mode==="down"){
      assert.ok(p.falls>0);
      assert.ok(f.kicks<10);
      assert.ok(!m.events.some(e=>e.mat));
    }else if(mode==="guard-cancel")assert.equal(f.kicks,1);
    else {
      assert.equal(f.kicks,10,slot+" "+mode);
      assert.equal(p.blocks,mode==="block"?10:0);
    }
  }
});
test("a dedicated headbutt lands, blocks, misses and never becomes a throw",()=>{
  for(const mode of ["hardline","miss","block"]) {
    const m=createMatch(mode==="hardline"?{mode:"training",drill:mode}:{closeStart:mode==="block"});
    for(let i=0;i<86 && !m.result;i++)step(m,[i?{}:{act:"headbutt"},{guard:mode==="block"}]);
    const hits=m.events.filter(e=>e.outcome);
    assert.deepEqual(hits.map(e=>e.move),["headbutt"]);
    assert.equal(hits[0].outcome,mode==="hardline"?"hit":mode==="miss"?"short":"block");
    assert.equal(!!m.result,mode==="hardline");
  }
});
test("every chosen discipline delivers its own neutral hands, boots and throws in a saved card",()=>{
  for(const rules of [31,32,37,38,39])for(const discipline of [0,1,2,3])for(const act of ["punch","kick","grapple"]){
    const m=createMatch({rules,closeStart:true,discipline});
    assert.deepEqual(createMatch(m.options),m);
    step(m,[{act},{}]);
    if(act==="grapple"){
      for(let i=0;i<36;i++)step(m,[!i?{act:rules>=39?"throw":rules>=37?"grapple":"kick"}:{},{}]);
    }
    const id=m.players[0].action;
    // The frozen 37 and 38 cards open style zero with this exact uppercut.
    if((rules===37 || rules===38) && discipline===0 && act==="punch")
      assert.equal(id,"furnace_uppercut");
    else assert.equal((act==="grapple"?throws:strikes)[id]?.style,discipline,id);
  }
  for(const discipline of [-1,5,"1",{}])assert.equal(createMatch({discipline}).options.discipline,undefined);
});
