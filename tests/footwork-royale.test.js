// tests/footwork-royale.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {cpuCommand} from "../src/cpu-brain.js";
import {venues} from "../src/league.js";

const start=(mode="singles")=>createMatch({mode,seed:17,venue:"dome",spacing:"footwork-v1"});
const idle={0:{},1:{},2:{},3:{}};
test("guard space settles and old cards retain legacy spacing",()=>{
  const m=start(),[a,b]=m.players;
  Object.assign(a,{x:0,z:0});Object.assign(b,{x:.74,z:0});
  for(let i=0;i<20;i++)step(m,idle);
  assert.ok(Math.abs(b.x-a.x-.92)<.001);
  assert.equal(createMatch({mode:"singles"}).options.spacing,undefined);
  assert.equal(createMatch(m.options).options.spacing,"footwork-v1");
});
test("CPU gives ground in the pocket and still commits its strike",()=>{
  const m=start(),[a,b]=m.players;
  Object.assign(a,{x:0,z:0});Object.assign(b,{x:.94,z:0});
  const move=cpuCommand(m,b,{x:-1,z:0});
  assert.ok(move.x>0);
  a.z=.23;m.tick++;
  assert.deepEqual(cpuCommand(m,b,{x:-1,z:0}),move);
  assert.ok(cpuCommand(m,b,{act:"punch"}).act);
});
for(const side of [-1,1])for(const axis of ["x","z"])for(const save of [true,false])
test("rope "+axis+side+(save?" save":" elimination"),()=>{
  const m=start("royale"),f=m.players[0];
  const line={x:0,z:0,nx:0,nz:0,owner:1,[axis]:side*venues.dome[axis],["n"+axis]:side};
  Object.assign(f,{mode:"over-rope",age:0,duration:27,ropeLine:line,target:1,x:line.x,z:line.z});
  for(let i=0;i<130;i++){
    const pull=save && f.mode==="apron" && f.age===28;
    step(m,pull?{...idle,0:{act:"action"}}:idle);
  }
  assert.equal(f.eliminated,!save);
  assert.equal(f.outside,!save);
  assert.equal(f.ropeLine,null);
  assert.equal(f.mode,save?"ready":"out");
  assert.equal(m.events.filter(e=>e.type==="elimination").length,save?0:1);
});

test("retreat creates space across seeds without reading human commands",()=>{
  const counts=[];
  for(const spacing of ["footwork-v1","footwork-v2"]){
    let opened=0;
    for(let seed=1;seed<=20;seed++){
      const m=createMatch({mode:"singles",seed,spacing,venue:"dome"});
      assert.equal(createMatch(m.options).options.spacing,spacing);
      const [a,b]=m.players;
      Object.assign(a,{x:0,z:0});
      Object.assign(b,{x:1.6,z:0});
      for(let tick=0;tick<30;tick++)step(m,{0:{x:-1,z:0}});
      if(Math.hypot(a.x-b.x,a.z-b.z)>1.9)opened++;
    }
    counts.push(opened);
  }
  assert.ok(counts[1]>=14 && counts[1]>counts[0],String(counts));
});

for(const range of [.95,1.3,1.6]){
  test("opening controls at "+range+" m",()=>{
    for(const act of ["punch","kick","grapple"]){
      const m=createMatch({mode:"singles",spacing:"footwork-v3",seed:1,venue:"dome"});
      const [a,b]=m.players;
      Object.assign(a,{x:0,z:0});
      Object.assign(b,{x:range,z:0});
      step(m,{0:{act}});
      if(act==="grapple" && range<=1.4){
        assert.equal(a.mode,"grip");
        assert.equal(b.mode,"held");
      }else{
        assert.equal(a.mode,"attack");
        if(act==="grapple")assert.equal(a.action,"grapple_miss");
        else assert.ok(a.action && a.action!=="grapple_miss");
      }
    }
  });
  test("retreat from "+range+" m at bell and established neutral",()=>{
    for(const settled of [false,true]){
      let opened=0;
      for(let seed=1;seed<=20;seed++){
        const m=createMatch({mode:"singles",spacing:"footwork-v3",seed,venue:"dome"});
        const [a,b]=m.players;
        if(settled){m.tick=600;a.age=b.age=40;}
        Object.assign(a,{x:0,z:0});
        Object.assign(b,{x:range,z:0});
        for(let tick=0;tick<30;tick++)step(m,{0:{x:-1,z:0}});
        if(Math.hypot(a.x-b.x,a.z-b.z)>range+.3)opened++;
      }
      assert.ok(opened>=(settled?(range<1.4?17:12):18),String(opened));
    }
  });
}
test("standing CPU can still secure a sustained in-range grab",()=>{
  const m=createMatch({mode:"singles",spacing:"footwork-v3",seed:1,venue:"dome"});
  const [a,b]=m.players;
  m.tick=600;a.age=b.age=40;
  Object.assign(a,{x:0,z:0});Object.assign(b,{x:1,z:0});
  const propose=()=>cpuCommand(m,b,{act:"grapple"});
  assert.equal(propose().act,undefined);
  m.tick+=8;
  assert.equal(propose().act,"grapple");
});
