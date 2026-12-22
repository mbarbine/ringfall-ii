import test from "node:test";
import assert from "node:assert/strict";
import {Texture,Vector2} from "three";
import {Arena} from "../src/arena.js";
import {guidance,touchAdvice} from "../src/controls.js";
import {createMatch,step} from "../src/simulation.js";
import {kineticPolicy} from "../src/kinetic-recovery.js";
import {shoulderDescent,shoulderRelease} from "../src/performance.js";
import {signatureRig} from "../tools/signature-rigs.mjs";

const card=(policy=kineticPolicy)=>createMatch({ids:["chad","dale"],kineticPolicy:policy});
const tick=(m,command={})=>step(m,[command,{}]);
const tip=(m,aim={})=>guidance(m,m.players[0],{},aim);

test("the Dodge cue follows a single real press until release or cancellation",()=>{
  for(const act of ["punch","kick"]){
    const m=card(),[f,p]=m.players;
    tick(m,{act:"dodge",pressId:1});
    while(f.age<11){
      assert.doesNotMatch(tip(m).cue,/Queue/);
      tick(m);
    }
    assert.equal(tip(m).cue,"Queue Punch or Kick");
    for(const held of [{guard:true},{run:true}])assert.equal(tip(m,held).cue,"");
    tick(m,{act,pressId:2});
    const expected=act==="punch"?"Punch":"Kick";
    assert.equal(tip(m).cue,expected+" queued · Guard cancels");
    assert.equal(touchAdvice(m,f,tip(m),{coach:tip(m).cue}).cue,tip(m).cue);
    p.outside=true;
    assert.equal(tip(m).cue,"");
    p.outside=false;
    tick(m,{guard:true});
    assert.equal(f.pendingPresses.length,0);
    assert.equal(tip(m,{guard:true}).cue,"");
    while(f.mode==="dodge")tick(m);
    assert.doesNotMatch(tip(m).cue,/queue/i);
  }
});

test("the retreat prompt stays off weaves, invalid targets, interruptions and older cards",()=>{
  for(const kind of ["weave","eliminated","down","intermission","recovery-v1"]){
    const m=card(kind==="recovery-v1"?kind:kineticPolicy),[f,p]=m.players;
    tick(m,{act:"dodge"});
    for(let i=0;i<11;i++)tick(m);
    if(kind==="weave")f.guardContact={weave:true};
    if(kind==="eliminated")p.eliminated=true;
    if(kind==="down")p.mode="down";
    if(kind==="intermission")m.intermission=true;
    assert.doesNotMatch(tip(m).cue,/queue/i);
  }
});

test("a held exhausted Guard shows recovery advice until blocking actually resumes",()=>{
  const m=card(),[f]=m.players,held={guard:true};
  f.stamina=.5;
  tick(m,held);
  const advice=tip(m,held);
  assert.equal(advice.defense,"Guard down");
  assert.match(touchAdvice(m,f,advice,{guard:true,coach:""}).cue,/Stand or walk/);
  assert.match(tip(m,{...held,run:true}).cue,/Release Run/);
  assert.equal(tip(m,{guard:false}).tiredGuard,undefined);
  for(let i=0;i<20&&!f.guard;i++)tick(m,{...held,x:1});
  assert.equal(f.guard,true);
  assert.equal(tip(m,held).defense,"Guard up");
  assert.ok(f.guardStart==null);
});

test("Performance changes venue filtering on both new and cached maps without repeat uploads",()=>{
  for(const [limit,normal] of [[16,8],[4,4],[0,1]]){
    const arena=Object.assign(Object.create(Arena.prototype),{
      textures:new Map(),textureLoader:{load:()=>new Texture()},
      renderer:{capabilities:{getMaxAnisotropy:()=>limit},shadowMap:{}},
      key:{shadow:{mapSize:new Vector2(1024,1024)}},touchDisplay:{matches:false},resize(){}
    });
    const floor=arena.texture("floor",4);
    assert.equal(floor.anisotropy,normal);
    arena.configure("performance",false);
    const poster=arena.texture("poster");
    assert.equal(floor.anisotropy,1);
    assert.equal(poster.anisotropy,1);
    assert.equal(floor.version,normal===1?0:1);
    arena.configure("performance",true);
    assert.equal(floor.version,normal===1?0:1);
    arena.configure("cinema",true);
    arena.configure("auto",false);
    assert.equal(arena.texture("floor",4),floor);
    assert.equal(floor.anisotropy,normal);
    assert.equal(poster.anisotropy,normal);
    assert.equal(floor.version,normal===1?0:2);
  }
});

test("the front drive uses the shoulder path only on responsive, non-rack releases",()=>{
  const owner={responsive:true},f={action:"signature_wrecking_ball"};
  assert.ok(shoulderRelease(owner,f));
  assert.ok(!shoulderRelease({},f));
  assert.ok(!shoulderRelease(owner,{...f,rack:{id:"press"}}));
  assert.ok(!shoulderRelease(owner,{...f,rear:true}));
  assert.ok(shoulderRelease(owner,{action:"signature_vex",rear:true}));
  assert.ok(!shoulderRelease(owner,{action:"signature_atlas"}));
});

test("shoulder descent moves forward between the unchanged shoulder apex and mat contact",()=>{
  let last=0;
  for(let i=1;i<=1000;i++){
    const u=i/1000,stage=shoulderDescent(u);
    if(u<=.51||u===1)assert.equal(stage,u);
    assert.ok(stage>last && stage<=1 && stage>=u);
    last=stage;
  }
});

for(const slot of [0,1])for(const light of [false,true]){
  test(`release and reversal stay continuous in slot ${slot}, light and reduced ${light}`,async()=>{
    const rig=(owner,target,test)=>signatureRig({owner,target,test,slot},{light,reduced:light});
    const drive=await rig("wrecking_ball","atlas","front");
    assert.deepEqual([drive.at,drive.impact],[30,75]);
    assert.ok(drive.head<320 && drive.hip<230 && drive.hand<215 && drive.settle<22,JSON.stringify(drive));
    assert.ok(drive.samples>0 && drive.support<5);
    const inverted=await rig("atlas","chelsea","rear");
    assert.deepEqual([inverted.at,inverted.impact],[44,103]);
    assert.ok(inverted.low>=260 && inverted.head<240 && inverted.hip<220 && inverted.hand<200,
      JSON.stringify(inverted));
    const seat=await rig("dale","wrecking_ball","front");
    assert.deepEqual([seat.at,seat.impact],[30,83]);
    assert.ok(seat.samples>0 && seat.support<5 && seat.hand<180,JSON.stringify(seat));
    const reverse=await rig("john","wrecking_ball","reverse");
    assert.deepEqual([reverse.at,reverse.impact],[52,60]);
    assert.ok(reverse.low>=260 && reverse.head<100 && reverse.hand<170);
    for(const [test,target,start,impact,head,hip] of [
      ["front","wrecking_ball",30,68,355,230],["rear","chelsea",44,82,255,185]
    ]){
      const r=await rig("vex",target,test);
      assert.deepEqual([r.at,r.impact],[start,impact]);
      assert.ok(r.low>=260 && r.head<head && r.hip<hip && r.hand<215 && r.settle<25,JSON.stringify(r));
    }
  });
}
