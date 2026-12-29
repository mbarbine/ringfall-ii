// tests/adrenaline-entrypoints.test.js
// Execute the real practice-card builder so menu defaults cannot alter lessons.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import {adrenalineDefaults} from "../src/adrenaline.js";
import {motionLabLesson} from "../src/motion-lab-drill.js";
import {motionLabOptions} from "../src/motion-lab-exchange.js";

test("open rules and scripted practice keep their original reserve behavior",()=>{
  const source=readFileSync(new URL("../src/main.js",import.meta.url),"utf8");
  const start=source.indexOf("const gymOptions="),end=source.indexOf("function showOpenMatCast()",start);
  assert.ok(start>=0&&end>start);
  const castStart=source.indexOf("function cardCast("),castEnd=source.indexOf("function prefetchDesk()",castStart);
  assert.ok(castStart>=0&&castEnd>castStart);
  const openRulesLesson={id:"open-rules"},freeMountLesson={id:"free-mat",drill:"mat"};
  const selected={ids:["atlas","chelsea"],designs:[null,null],seed:71,venue:"yard",adrenaline:{...adrenalineDefaults}};
  const context={openRulesLesson,freeMountLesson,motionLabLesson,motionLabOptions,
    card:()=>selected,normalizeOpenMatCast:()=>["chad","dale"],
    selectedBase:role=>selected.ids[role==="player"?0:1],
    selectedDesign:role=>selected.designs[role==="player"?0:1]};
  vm.runInNewContext(source.slice(castStart,castEnd)+source.slice(start,end)+"\nglobalThis.bookingForLesson=gymOptions;",context);
  for(const lesson of [openRulesLesson,freeMountLesson,motionLabLesson,{id:"aerial",opening:"rail"},{id:"timing",drill:"timing"}]){
    const booked=context.bookingForLesson(lesson);
    assert.equal(booked.gymId,lesson.id);
    assert.equal(Object.hasOwn(booked,"adrenaline"),false,lesson.id);
    if(lesson===motionLabLesson){
      assert.deepEqual([...booked.ids],["chelsea","atlas"],"the selected player owns the lesson's second seat");
      assert.deepEqual([...booked.designs],selected.designs);
      assert.equal(booked.closeStart,true);
      assert.equal(booked.rules,39);
    }
  }
  assert.deepEqual(selected.adrenaline,adrenalineDefaults,"practice must not modify the next ordinary booking");
});

test("result rematch and same-seed callbacks preserve marked and historical booking rules",()=>{
  const source=readFileSync(new URL("../src/main.js",import.meta.url),"utf8");
  const start=source.indexOf("    if (!campaign)\n      actions.push([replay?.demo?");
  const end=source.indexOf("    if (replay?.demo) actions.push",start);
  assert.ok(start>=0&&end>start);
  for(const policy of [undefined,{...adrenalineDefaults,enabled:false}]){
    const options={mode:"singles",seed:31,...(policy?{adrenaline:policy}:{})};
    const calls=[],panels=[];
    const context={actions:[],campaign:null,replay:null,excursion:null,
      m:{options,players:[],result:{winner:1}},story:{rows:()=>[],adjustment:()=>null},
      crypto:{getRandomValues:values=>values.fill(12)},Uint32Array,
      play:(...args)=>calls.push(args),overlay:(...args)=>panels.push(args),displayName:()=>"",restoreOverlay(){}};
    vm.runInNewContext(source.slice(start,end),context);
    context.actions.find(([label])=>label==="Rematch")[1]();
    context.actions.find(([label])=>label==="Timeline")[1]();
    panels[0][3].find(([label])=>label==="Same seed")[1]();
    assert.equal(calls.length,2);
    for(const args of calls){
      assert.equal(args[5].recordedBooking,true);
      assert.equal(Object.hasOwn(args[0],"adrenaline"),!!policy);
      if(policy)assert.deepEqual(args[0].adrenaline,policy);
    }
    assert.equal(calls[0][5].refreshLearning,true,"fresh rematches alone request a new local learning snapshot");
    assert.equal(calls[1][5].refreshLearning,undefined,"Same seed keeps the original learning snapshot");
    assert.equal(calls[1][0].seed,31);
  }
});
