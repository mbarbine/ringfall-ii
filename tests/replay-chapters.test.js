import test from "node:test";
import assert from "node:assert/strict";
import {replayChapters,replayChapterAt} from "../src/replay-controls.js";

test("chapter anchors are exact ticks inside an immutable recorded clip",()=>{
  const clip=Object.freeze({start:20,tick:90,end:144});
  const before=JSON.stringify(clip);
  const chapters=replayChapters(clip,240);
  assert.deepEqual(chapters,{setup:20,contact:90,aftermath:103,end:144});
  for(const [tick,key] of [[20,"setup"],[89,"setup"],[90,"contact"],[102,"contact"],[103,"aftermath"],[144,"aftermath"]])
    assert.equal(replayChapterAt(chapters,tick),key);
  assert.equal(JSON.stringify(clip),before);
});

test("short captures show only recorded chapters and reject impossible bounds",()=>{
  assert.deepEqual(replayChapters({start:20,tick:90,end:92},92),{setup:20,contact:90,aftermath:92,end:92});
  assert.deepEqual(replayChapters({start:20,tick:90,end:90},90),{setup:20,contact:90,aftermath:null,end:90});
  assert.deepEqual(replayChapters({start:90,tick:90,end:92},92),{setup:null,contact:90,aftermath:92,end:92});
  for(const clip of [null,{start:-1,tick:0,end:2},{start:3,tick:2,end:4},
    {start:1,tick:3,end:2},{start:1,tick:2,end:96},{start:1,tick:2.1,end:3}])
    assert.equal(replayChapters(clip,95),null);
});

test("ordinary replay after the recorded trim has no active highlight chapter",()=>{
  const chapters=replayChapters({start:20,tick:90,end:144},240);
  assert.equal(replayChapterAt(chapters,144),"aftermath");
  assert.equal(replayChapterAt(chapters,145),null);
  assert.equal(replayChapterAt(chapters,240),null);
});
test("terminal-contact clips stop marking contact after their final tick",()=>{
  const chapters=replayChapters({start:20,tick:90,end:90},240);
  assert.equal(replayChapterAt(chapters,90),"contact");
  assert.equal(replayChapterAt(chapters,91),null);
});
test("contact-first short clips can be revisited without leaving stale chapter selection",()=>{
  const chapters=replayChapters({start:90,tick:90,end:92},240);
  assert.equal(replayChapterAt(chapters,93),null);
  assert.equal(replayChapterAt(chapters,92),"aftermath");
  assert.equal(replayChapterAt(chapters,90),"contact");
  assert.equal(replayChapterAt(chapters,89),null);
});
