// tests/match-cinema.test.js
import {test} from "node:test";
import assert from "node:assert/strict";
import {createMatchCinema,otsFrame,INTRO_TOTAL,FINISH_TOTAL} from "../src/match-cinema.js";

test("intro runs sweep, both shoulders, then release with letterbox",()=>{
  const c=createMatchCinema({reduced:false,entrances:true});
  assert.equal(c.startIntro(),true);
  const shots=[];
  let state=null,guard=0;
  while((state=c.update(1/20))&&guard++<200){
    if(shots.at(-1)!==state.shot)shots.push(state.shot);
    assert.ok(state.letterbox>=0&&state.letterbox<=1);
  }
  assert.deepEqual(shots,["sweep","ots-a","ots-b","release"]);
  assert.equal(c.active,false);
  assert.ok(INTRO_TOTAL>3&&INTRO_TOTAL<4);
});

test("finish dips, pushes and releases",()=>{
  const c=createMatchCinema({reduced:false,entrances:false});
  assert.equal(c.startFinish(),true);
  const first=c.update(.05);
  assert.equal(first.shot,"dip");
  assert.equal(first.rate,.35);
  let state=first,guard=0;
  while((state=c.update(1/20))&&guard++<200){}
  assert.equal(c.active,false);
  assert.ok(FINISH_TOTAL>2&&FINISH_TOTAL<3);
});

test("reduced motion or entrances off: intro is fully absent",()=>{
  for(const opts of [{reduced:true,entrances:true},{reduced:false,entrances:false}]){
    const c=createMatchCinema(opts);
    assert.equal(c.startIntro(),false);
    assert.equal(c.update(1/60),null);
    assert.equal(c.letterbox(),0);
  }
  // Reduced motion also kills the finish; entrances-off does not.
  assert.equal(createMatchCinema({reduced:true,entrances:false}).startFinish(),false);
  assert.equal(createMatchCinema({reduced:false,entrances:false}).startFinish(),true);
});

test("any skip ends the sequence and lifts the bars",()=>{
  const c=createMatchCinema({reduced:false,entrances:true});
  c.startIntro();
  const mid=c.update(.4);
  assert.ok(mid.letterbox>0);
  c.skip();
  assert.equal(c.active,false);
  assert.equal(c.update(1/60),null);
  assert.equal(c.letterbox(),0);
});

test("ots framing sits behind the featured wrestler, aimed at the opponent",()=>{
  const a={x:0,z:0},b={x:4,z:0};
  const f=otsFrame(a,b);
  assert.ok(f.position.x<0); // behind A, opposite B
  assert.equal(f.target.x,4);
  assert.ok(f.position.y>1.4&&f.position.y<1.7);
  const g=otsFrame(b,a);
  assert.ok(g.position.x>4); // mirrored when B is featured
  assert.equal(g.target.x,0);
});
