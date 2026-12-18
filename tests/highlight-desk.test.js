import assert from "node:assert/strict";
import test from "node:test";
import { HighlightDesk, makeHighlightClip, highlightFrame, highlightTickCost, exhibitionLink, readSharedHighlight, resolveSharedHighlight } from "../src/highlight-desk.js";

test("a nearby setup is replaced by the contact, then a finish takes priority", () => {
  const d=new HighlightDesk();
  const setup=Object.freeze({type:"rope",t:90,n:1,label:"Off the ropes"});
  d.observe(90,Object.freeze([setup]));
  const captured=d.rows;
  d.observe(124,[{type:"throw",t:123,n:2,label:"Corner throw",loss:24,outcome:"hit"}]);
  assert.deepEqual(d.rows.map(({tick,start,kind})=>({tick,start,kind})),[{tick:123,start:33,kind:"Throw"}]);
  assert.equal(captured[0].label,"Off the ropes");
  d.observe(140,[{type:"cover",t:140,n:3,label:"Cover"}]);
  assert.equal(d.revision,2,"weaker event should not redraw the picker");
  d.observe(164,[],Object.freeze({method:"Pinfall"}));
  assert.deepEqual(d.rows.map(({tick,kind,label,start})=>({tick,kind,label,start})),
    [{tick:164,kind:"Finish",label:"Pinfall",start:44}]);
});

test("rundown is bounded and ordered, retaining an earlier high-priority beat", () => {
  const d=new HighlightDesk();
  d.observe(0,[{type:"signature",t:0,n:1,label:"Opening signature"}]);
  for (let i=1;i<150;i++) d.observe(i*100,[{type:"rope",t:i*100,n:i+1,label:"Ropes"}]);
  const marks=d.rows.map(row=>row.tick);
  assert.equal(marks.length,18);
  assert.equal(marks[0],0);
  assert.equal(marks.at(-1),14900);
  assert.deepEqual(marks,[...marks].sort((a,b)=>a-b));
  assert.ok(Object.isFrozen(d.rows));
  assert.ok(Object.isFrozen(d.rows[0]));
});

test("older replay events without serial, outcome, or event time still produce usable highlights", () => {
  const d=new HighlightDesk();
  d.observe(11,[{type:"parry",label:"Turned aside"}]);
  d.observe(12,[{type:"signature",t:99,label:"Not happened yet"},{type:"signature",t:-9,label:"Invalid"}]);
  d.observe(185,[{type:"toString",t:185,label:"Not a real cue"},{type:"signature",t:185,label:"  "}]);
  assert.deepEqual(d.rows.map(({start,kind})=>({start,kind})),[{start:0,kind:"Counter"}]);
});

test("observed events are never modified and identical replay data gives identical edits", () => {
  const cues=Object.freeze([
    Object.freeze({type:"near-fall",t:40,n:1,label:"Two and a half"}),
    Object.freeze({type:"punch",t:155,n:2,label:"Counter right",outcome:"hit",riposte:true,loss:14}),
    Object.freeze({type:"dive-hit",t:300,n:3,label:"Top rope",outcome:"hit",loss:18}),
  ]);
  const options=()=>{const d=new HighlightDesk(); for(let e of cues)d.observe(e.t,[e]); return d.rows;};
  assert.deepEqual(options(),options());
  assert.deepEqual(options().map(row=>row.kind),["Near fall","Counter","Flight"]);
  assert.equal(cues[1].loss,14);
  assert.equal(cues[1].score,undefined);
});

test("cuts an observed throw from wide setup into high replay, then stops within recorded footage", () => {
  const desk = new HighlightDesk();
  desk.observe(120,[{type:"throw",t:120,n:2,label:"Throw",slot:0,target:1,axis:.4}]);
  const [mark] = desk.rows;
  const clip = makeHighlightClip(mark,140);
  assert.equal(clip.start,30);
  assert.equal(clip.end,140);
  assert.equal(makeHighlightClip(mark,119),null);
  assert.equal(makeHighlightClip(mark,999).end,174);
  assert.deepEqual(highlightFrame(clip,90,true),{phase:"setup",rate:1,shot:null});
  const contact = highlightFrame(clip,120,true);
  assert.equal(contact.phase,"contact");
  assert.ok(contact.rate>.43 && contact.rate<.45);
  assert.deepEqual(contact.shot,{type:"throw",slot:0,target:1,axis:.4,t:120,reviewAngle:3});
  assert.equal(highlightFrame(clip,140,true).phase,"end");
  assert.deepEqual(highlightFrame(clip,120,false),{phase:"contact",rate:1,shot:null});
  assert.equal(highlightFrame(null,120,true),null);
});

test("replay does not invent a camera subject for missing or identical fighter slots", () => {
  const desk = new HighlightDesk();
  desk.observe(120,[{type:"parry",t:120,label:"No target",slot:1}]);
  desk.observe(260,[{type:"near-fall",t:260,label:"Same slots",attacker:1,defender:1}]);
  for (const mark of desk.rows) assert.equal(highlightFrame(makeHighlightClip(mark,300),mark.tick,true).shot,null);
});

test("shared highlights include public seeded identity and exact trim, never arbitrary query data", () => {
  const source="https://frwf.example/exhibition.html?seed=87&a=chad&b=dale&rules=19&live=1&broadcast=1&secret=x&strategy=counter#hidden";
  const link=exhibitionLink(source,90,{start:44,tick:134,end:188});
  assert.equal(link.href,"https://frwf.example/exhibition.html?live=0&a=chad&b=dale&seed=87&rules=19&strategy=counter&highlight=44-134-188");
  assert.deepEqual(readSharedHighlight(link.searchParams),{start:44,tick:134,end:188});
  assert.equal(exhibitionLink(source,90,null).searchParams.get("tick"),"90");
});

test("reopen bounds are effort-capped and must match a scorekeeper's observed source mark", () => {
  for (const raw of ["0-100-21700","0-121-175","0-2-58","1-0-2","0-1-1&highlight=1-2-2","1-1-1","00-2-3","1e1-20-21"]) {
    assert.equal(readSharedHighlight(new URLSearchParams("live=0&highlight="+raw)),null,raw);
  }
  assert.equal(readSharedHighlight(new URLSearchParams("live=1&highlight=0-30-50")),null);
  const desk=new HighlightDesk();
  desk.observe(121,[{type:"throw",t:121,label:"Clean throw",slot:0,target:1}]);
  const cue={start:31,tick:121,end:164};
  assert.equal(resolveSharedHighlight(cue,desk.rows,163),null);
  assert.equal(resolveSharedHighlight({...cue,start:30},desk.rows,164),null);
  assert.equal(resolveSharedHighlight({...cue,end:201},desk.rows,201),null);
  assert.equal(resolveSharedHighlight(cue,desk.rows,164).subject.target,1);
});

test("impact curves anticipate and release at different rates without retiming manual playback",()=>{
  const clip=(type,kind)=>({start:10,tick:80,end:130,kind,subject:{type,slot:0,target:1}});
  const throwClip=clip("throw","Throw"), counter=clip("parry","Counter"), pin=clip("near-fall","Near fall");
  assert.ok(highlightFrame(throwClip,60,true).rate<1);
  assert.equal(highlightFrame(counter,60,true).rate,1);
  assert.ok(highlightFrame(throwClip,80,true).rate<highlightFrame(counter,80,true).rate);
  assert.ok(highlightFrame(throwClip,88,true).rate<highlightFrame(throwClip,102,true).rate);
  assert.equal(highlightFrame(throwClip,130,true).rate,1);
  assert.equal(highlightFrame(pin,80,true).shot,null);
  assert.equal(highlightFrame(clip("feint","Setup"),80,true).rate,1);
  assert.equal(highlightTickCost(throwClip,80,false),1);
  assert.equal(highlightTickCost(null,80,true),1);
});

test("fixed-tick highlight budgeting is consistent across redraw rates and stops at exact trim",()=>{
  const clip={start:23,tick:81,end:128,kind:"Flight",subject:{type:"dive-hit",slot:0,target:1}};
  function consume(packets) {
    let tick=clip.start,budget=0;
    for (const delta of packets) {
      budget+=delta;
      while(tick<clip.end && budget>=highlightTickCost(clip,tick,true)) {
        budget-=highlightTickCost(clip,tick,true);
        tick++;
      }
    }
    return {tick,budget};
  }
  const fast=consume(Array(180).fill(.5));
  const slow=consume(Array(15).fill(6));
  assert.equal(fast.tick,slow.tick);
  assert.ok(Math.abs(fast.budget-slow.budget)<1e-8);
  assert.equal(consume(Array(35).fill(6)).tick,clip.end);
  assert.equal(highlightTickCost(clip,clip.end,true),1);
});

test("anticipation holds full speed, then plunges into the beat",()=>{
  const clip={start:10,tick:80,end:130,kind:"Throw",subject:{type:"throw",slot:0,target:1}};
  // Halfway through the 26-tick lead the old smoothstep already spent
  // half the slowdown; the cubic anticipation has spent only an eighth.
  assert.ok(Math.abs(highlightFrame(clip,67,true).rate-.93)<1e-9);
  assert.ok(highlightFrame(clip,67,true).rate>highlightFrame(clip,73,true).rate);
  assert.ok(highlightFrame(clip,73,true).rate>highlightFrame(clip,79,true).rate);
  assert.ok(highlightFrame(clip,79,true).rate>highlightFrame(clip,80,true).rate);
  // Contact still bottoms out at the profile minimum, and the release
  // still breathes out over the full tail.
  assert.ok(Math.abs(highlightFrame(clip,80,true).rate-.44)<1e-9);
  assert.ok(highlightFrame(clip,88,true).rate<highlightFrame(clip,102,true).rate);
});
