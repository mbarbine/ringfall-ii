// tests/fight-sense.test.js
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {Vector3,Scene} from "three";
import {createMatch,step} from "../src/simulation.js";
import {moves,roster,venues} from "../src/league.js";
import {blends,strikes,throws} from "../src/spotbook.js";
import {chooseStrike,chooseThrow,linkStrike} from "../src/fight-sense.js";
import {runningPunch} from "../src/run-choice.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {throwTicks} from "../src/movebook.js";
import {ImpactFX} from "../src/ringside.js";
import {refereeBeat} from "../src/referee-beats.js";
import {rebound} from "../src/fall-motion.js";
import art from "../src/data/visuals.json" with {type:"json"};

for(const rules of [25,26])test("all four influences remain reachable in the rules"+rules+" weighted selector across the roster and venues",()=>{
  const used=new Set(),histories=new Set();
  let decisions=0;
  for(const [i,{id}] of roster.entries()) {
    assert.equal(blends[id].length,4);
    const log=[];
    for(const venue of Object.keys(venues))for(let trial=0;trial<32;trial++){
      const m=createMatch({rules,venue,ids:[id,roster[(i+trial%21+1)%roster.length].id],seed:trial*8761+i*13+venue.length});
      const [f,p]=m.players;
      const x=.27*Math.cos(trial),z=.22*Math.sin(trial);
      Object.assign(f,{x:0,z:0,angle:Math.PI/2,chain:trial+1,kicks:3,throws:trial+1,vx:trial%4});
      Object.assign(p,{x:.75+trial%6*.116,z:0,angle:-Math.PI/2+z,guard:trial%3===0});
      const before=structuredClone(m);
      for(const act of ["punch","kick","grapple"]) {
        const cmd={act,x,z};
        const select=()=>act==="grapple"?chooseThrow(m,f,p,cmd,"suplex"):
          chooseStrike(m,f,p,cmd,act==="punch"?"jab":"front_kick");
        const result=select();
        assert.equal(select(),result);
        if(act!=="grapple") {
          assert.equal(moves[result].animationKey==="kick",act==="kick");
          assert.ok(moves[result].staminaCost<=f.stamina);
        } else assert.equal(moves[result].category,"grapple");
        used.add(result);log.push(result);decisions++;
      }
      assert.deepEqual(m,before);
    }
    histories.add(log.join(" "));
  }
  assert.equal(histories.size,roster.length);
  for(const [id,profile] of [...Object.entries(strikes),...Object.entries(throws)])
    if(profile.since<=rules)assert.ok(used.has(id),id);
  console.log(decisions+" deterministic selections across "+roster.length+" fighters");
});

test("explicit calls, weak stamina, training and replay routes have priority over weighted selection",()=>{
  for(const seed of [1,61,436,1129]) {
    const m=createMatch({seed}),[f,p]=m.players;
    Object.assign(f,{chain:6,x:0,z:0,kicks:2,throws:3});
    p.x=1.1;
    for(const axes of [{x:1},{guard:true},{z:-1}]) {
      assert.equal(chooseStrike(m,f,p,{act:"punch",...axes},"jab"),"jab");
      assert.equal(chooseThrow(m,f,p,{act:"kick",...axes},"slam"),"slam");
    }
    f.stamina=2;
    assert.equal(chooseStrike(m,f,p,{act:"kick"},"low_kick"),"low_kick");
    m.version=21;
    assert.equal(chooseThrow(m,f,p,{act:"grapple"},"slam"),"slam");
    m.version=22;m.options.mode="training";
    assert.equal(chooseThrow(m,f,p,{act:"punch"},"slam"),"slam");
  }
});

async function rig(id) {
  const data=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
  const model=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),"");
  return buildActor(id,model.scene);
}
const point=b=>b.getWorldPosition(new Vector3());
test("all paired releases on tall and short rigs maintain bone lengths and finish with one landing",async()=>{
  for(const ids of [["chelsea","atlas"],["atlas","chelsea"],["chad","dale"]]) {
    const actors=await Promise.all(ids.map(rig));
    try {
      for(const id of Object.keys(throws)) {
        const m=createMatch({ids}),[f,p]=m.players;
        const duration=throwTicks(id);
        Object.assign(f,{mode:"throw",target:1,action:id,angle:Math.PI/2,x:0,z:0,age:0,duration});
        Object.assign(p,{mode:"thrown",target:0,action:id,angle:-Math.PI/2,x:.75,z:0,age:0,duration});
        let high=-Infinity;
        for(let t=0;t<duration+40;t++) {
          step(m,[{},{}]);
          poseCard(actors,m);
          for(const actor of actors)for(const c of actor.contacts)for(const chain of [c.arm,c.leg]) {
            const tip=point(chain.tip);
            assert.ok(tip.distanceTo(point(chain.upper))<chain.first+chain.second+.002,id);
          }
          high=Math.max(high,point(actors[1].bones.pelvis).y);
        }
        assert.ok(high>.6,id);
        assert.equal(m.events.filter(e=>e.move===id && e.outcome==="hit").length,1,id);
        assert.equal(m.marks.length,1,id);
        assert.equal(p.mode,"down",id);
      }
    } finally {for(const a of actors)a.release();}
  }
});

test("high-speed scenery contact fires once, and the official reacts between counts",()=>{
  const m=createMatch({venue:"backstage"}),[f,p]=m.players;
  const rail=m.objects.find(o=>o.kind==="rail");
  Object.assign(p,{mode:"whipped",x:rail.x,z:rail.z+.74,whip:{dx:0,dz:-1,remaining:2},target:f.slot});
  for(let i=0;i<9;i++)step(m,[{},{}]);
  assert.equal(m.events.filter(e=>e.prop==="rail").length,1);
  assert.ok(m.objects.find(o=>o.kind==="rail").brokenAt>0);
  assert.equal(p.mode,"stun");
  assert.ok(refereeBeat(m,false,null).recoil>.3);
  assert.equal(refereeBeat(m,false,{age:47}),undefined);
  assert.equal(refereeBeat(m,true,null),undefined);
  assert.ok(rebound(.14,1.5,.35)>rebound(.35,1.5,.35));
  assert.equal(rebound(.68,1.5,.35),0);
});

test("overlapping sprays persist across a second contact and clear on rewind or reduced motion",async()=>{
  const m=createMatch(),actors=await Promise.all(m.players.map(p=>rig(p.id)));
  const fx=new ImpactFX(new Scene());
  try {
    poseCard(actors,m);
    for(let i=1;i<=2;i++){
      m.tick=i*6;
      m.events.push({n:i,t:m.tick,move:"jab",slot:0,target:1,type:"punch",mark:true,zone:"head",outcome:"hit"});
      fx.draw(m,actors,true,true);
    }
    assert.equal(fx.bursts.length,2);
    assert.ok(fx.drops.count>=48 && fx.drops.count<=192);
    fx.draw(m,actors,true,false);
    assert.ok(fx.drops.count<48);
    m.tick=1;
    fx.draw(m,actors,true,true);
    assert.equal(fx.bursts.length,0);
    fx.draw(m,actors,false,true);
    assert.equal(fx.drops.visible,false);
  } finally {actors.forEach(a=>a.release());}
});

test("a confirmed opener has a distinct, repeatable return for each button and respects overrides",()=>{
  const routes=new Set();
  let calls=0;
  for(const [index,{id}] of roster.entries())for(const [first,s] of Object.entries(strikes)) {
    const m=createMatch({ids:[id,roster[(index+1)%roster.length].id],seed:4099+index*103+s.wind});
    const [f,p]=m.players;
    Object.assign(f,{x:0,z:0,angle:0,chain:3,stamina:90,recentStrikes:[first],
      combo:{opener:first,until:96,target:p.slot}});
    Object.assign(p,{x:0,z:.96,angle:Math.PI});
    const prefix=moves[first].animationKey==="kick"?"K":"P";
    for(const act of ["punch","kick"])for(const x of [-.26,0,.26]) {
      const fallback=act==="punch"?"rail_cross":"step_kick";
      const select=cmd=>linkStrike(m,f,p,{act,...cmd},prefix,fallback);
      const result=select({x});
      assert.equal(result,select({x}));
      assert.equal(moves[result].animationKey==="kick",act==="kick");
      assert.notEqual(result,first);
      assert.equal(select({x:1}),fallback);
      assert.equal(select({guard:true}),fallback);
      routes.add(first+"/"+result);calls++;
    }
    m.tick=97;
    assert.equal(linkStrike(m,f,p,{act:"punch"},prefix,"jab"),"jab");
  }
  assert.ok(routes.size>200);
  console.log(calls+" seeded second presses, "+routes.size+" unique ordered links");
});

test("a flying entry requires closing speed, a clear lane and a different last strike",()=>{
  const m=createMatch({venue:"dome"}),[f,p]=m.players;
  Object.assign(f,{x:0,z:0,angle:0,runTicks:25,vz:5,stamina:90});
  Object.assign(p,{x:0,z:1.94,angle:Math.PI});
  assert.equal(runningPunch(m,f,p),"diving_forearm");
  f.vz=-5;
  assert.equal(runningPunch(m,f,p),"rebound");
  f.vz=5;f.recentStrikes=["diving_forearm"];
  assert.notEqual(runningPunch(m,f,p),"diving_forearm");
  p.z=1.12;p.guard=true;
  assert.equal(runningPunch(m,f,p),"running_uppercut");
});
