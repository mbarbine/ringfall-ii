// tests/gpu-arena-clock.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {FixedClock,ArenaEdges,stickAxis} from "../src/gpu-arena-clock.js";
test("simulation clock stays at sixty ticks per second across display rates",()=>{
 for(const hz of [30,60,120,144]){
  const c=new FixedClock();let ticks=0;c.frame(0,()=>ticks++);
  for(let i=1;i<=hz*5;i++)c.frame(i*1000/hz,()=>ticks++);
  assert.equal(ticks,300);
 }
});
test("stall catchup is bounded and pause does not accumulate credit",()=>{
 const c=new FixedClock();let n=0;c.frame(0,()=>n++);c.frame(1000,()=>n++);
 assert.equal(n,5);assert.ok(c.dropped>900);c.reset();c.frame(9000,()=>n++);assert.equal(n,5);
});
test("physical button edges are FIFO, bounded and never reused as held commands",()=>{
 const q=new ArenaEdges(2);assert.equal(q.press("kick",{x:1}),true);assert.equal(q.press("punch",{x:-1}),true);
 assert.equal(q.press("slam"),false);assert.equal(q.dropped,1);
 assert.deepEqual(q.sample({x:0}),{x:1,act:"kick",pressId:1});
 assert.deepEqual(q.sample({x:0}),{x:-1,act:"punch",pressId:2});
 assert.deepEqual(q.sample({x:0}),{x:0,act:null});
 q.press("throw");q.clear();assert.equal(q.sample({}).act,null);q.press("corner");assert.equal(q.sample({}).pressId,4);
 assert.equal(stickAxis(.1),0);assert.equal(stickAxis(-2),-1);
});

test("stale frame timestamps cannot double spend elapsed simulation time",()=>{
 const c=new FixedClock();let ticks=0;const step=()=>ticks++;
 c.frame(0,step);c.frame(50,step);
 assert.equal(ticks,3);
 assert.equal(c.frame(10,step),0);
 assert.equal(c.frame(50,step),0);
 assert.equal(c.frame(100,step),3);
 assert.equal(ticks,6);assert.equal(c.dropped,0);
});
test("stale timestamps after a stall cannot create extra catchup or dropped time",()=>{
 const c=new FixedClock();let ticks=0;const step=()=>ticks++;
 c.frame(0,step);c.frame(1000,step);
 const dropped=c.dropped;
 for(const at of [10,NaN,Infinity,1000,999,1000])assert.equal(c.frame(at,step),0);
 assert.equal(ticks,5);assert.equal(c.dropped,dropped);
 assert.equal(c.frame(1050,step),3);
});
test("reset explicitly admits a new clock epoch without stale credit",()=>{
 const c=new FixedClock();let ticks=0;const step=()=>ticks++;
 c.frame(100,step);c.frame(110,step);c.frame(105,step);
 c.reset();assert.equal(c.frame(0,step),0);assert.equal(c.frame(50,step),3);
 assert.equal(ticks,3);assert.equal(c.dropped,0);
});
