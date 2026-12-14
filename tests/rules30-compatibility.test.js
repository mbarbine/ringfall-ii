// tests/rules30-compatibility.test.js
// Exercise the public dispatch routes against the immutable deployed graph.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {createMatch,step,bot,nearest,partnerSpot,canCover,cleanInput,currentRules} from "../src/simulation.js";
import {packFrame,readFrame,sampleFrame,Highlight} from "../src/broadcast.js";
import {poseCard} from "../src/ensemble.js";
import {observeDecisions} from "../src/exchange-read.js";
import {Input} from "../src/input.js";
import * as published from "../src/legacy/rules30/src/simulation.js";
import * as codec from "../src/legacy/rules30/src/broadcast.js";
import {poseCard as publishedPose} from "../src/legacy/rules30/src/ensemble.js";
import {buildActor} from "../src/legacy/rules30/src/actors.js";
import {observeDecisions as publishedDecisions} from "../src/legacy/rules30/src/exchange-read.js";
import art from "../src/legacy/rules30/src/data/visuals.json" with {type:"json"};

test("the deployed rules30 graph retains its recorded source bytes",async()=>{
  const base=new URL("../src/legacy/rules30/",import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",base),"utf8"));
  assert.equal(manifest.deployedMerge,"d1a428f7b584645a2741faa5253c44ddc3086dda");
  assert.equal(manifest.sourceTree,"594e3064bc28317ca138810d93814b9903957996");
  assert.equal(manifest.files.length,119);
  let bytes=0;
  const fingerprint=createHash("sha256");
  for(const entry of manifest.files) {
    const data=await readFile(new URL(entry.path,base));
    const sha=createHash("sha256").update(data).digest("hex");
    const blob=createHash("sha1").update(`blob ${data.length}\0`).update(data).digest("hex");
    assert.equal(data.length,entry.bytes,entry.path);
    assert.equal(sha,entry.sha256,entry.path);
    assert.equal(blob,entry.gitBlob,entry.path);
    fingerprint.update(sha+"  "+entry.path+"\n");
    bytes+=data.length;
  }
  assert.equal(bytes,manifest.sourceBytes);
  assert.equal(fingerprint.digest("hex"),manifest.sourceSHA256);
});

const tape=(tick)=>({0:{x:tick%150<55?1:-.2,
  act:tick%19?null:["punch","kick","grapple","action"][tick%4]}});

test("rules30 AI and recorded commands retain exact authority, helpers and decision traces",()=>{
  assert.equal(createMatch().version,currentRules);
  assert.equal(createMatch({rules:31}).version,31);
  for(const [options,manual] of [
    [{seed:31337,ids:["chad","dale"],venue:"dome"},false],
    [{seed:31337,ids:["chad","dale"],venue:"dome"},true],
    [{seed:838,mode:"tag",ids:["chad","dale","mondo","nova"],venue:"backstage"},false],
  ]) {
    const actual=createMatch({...options,rules:30});
    const expected=published.createMatch({...options,rules:30});
    const trace=observeDecisions(actual),baseline=publishedDecisions(expected);
    assert.deepEqual(actual,expected);
    for(let tick=0;tick<750 && actual.phase==="live";tick++) {
      const commands=manual?tape(tick):{};
      step(actual,structuredClone(commands));
      published.step(expected,structuredClone(commands));
      if(tick%31===0)assert.deepEqual(actual,expected,"authority at "+actual.tick);
    }
    assert.deepEqual(actual,expected);
    assert.deepEqual(trace,baseline);
    if(manual)assert.ok(trace.length>0,"the public observer follows the archived human-command WeakMap");
    else assert.equal(trace.length,0,"the deployed observer does not record CPU commands");
    for(const f of actual.players) {
      const old=expected.players[f.slot];
      assert.equal(nearest(actual,f)?.slot,published.nearest(expected,old)?.slot);
      assert.deepEqual(partnerSpot(actual,f),published.partnerSpot(expected,old));
      assert.equal(canCover(actual,f,nearest(actual,f)),
        published.canCover(expected,old,published.nearest(expected,old)));
      const a=structuredClone(actual),b=structuredClone(expected);
      assert.deepEqual(bot(a,a.players[f.slot]),published.bot(b,b.players[f.slot]));
      assert.deepEqual(a,b);
    }
    assert.equal(Object.hasOwn(actual.players[0],"actionInstance"),false);
  }
});

test("rules30 packets keep actionStart at field66 and sample the original highlight history",()=>{
  const m=createMatch({rules:30,mode:"training",drill:"inside",seed:91,ids:["chad","dale"]});
  const highlights=new Highlight(),oldHighlights=new codec.Highlight();
  let previous=structuredClone(m),seenAction=false;
  for(let tick=0;tick<120;tick++) {
    step(m,{0:{act:tick%37===0?"punch":null},1:{}});
    highlights.record(m);oldHighlights.record(m);
    if(m.players[0].mode==="attack") {
      const packet=packFrame(m,0,undefined,undefined,m.tick-4);
      assert.deepEqual(packet,codec.packFrame(m,0,undefined,undefined,m.tick-4));
      assert.equal(packet.p[0].length,67);
      assert.equal(packet.p[0][66],m.players[0].actionStart);
      assert.equal(typeof packet.p[0][66],"number");
      const decoded=readFrame(previous,packet);
      assert.deepEqual(decoded,codec.readFrame(previous,packet));
      assert.equal(Object.hasOwn(decoded.players[0],"actionInstance"),false);
      seenAction=true;
    }
    if(tick%4===3) {
      for(const offset of [.25,1,2.5]) {
        const at=previous.tick+offset;
        assert.deepEqual(sampleFrame(previous,m,at),codec.sampleFrame(previous,m,at));
      }
      previous=structuredClone(m);
    }
  }
  assert.ok(seenAction);
  assert.ok(highlights.best,"actual contact produced a highlight");
  assert.deepEqual(highlights.history,oldHighlights.history);
  assert.deepEqual(highlights.best,oldHighlights.best);
  const frames=highlights.best.frames;
  for(let tick=frames[0].tick;tick<=frames.at(-1).tick;tick+=.5)
    assert.deepEqual(highlights.at(tick),oldHighlights.at(tick));
});

test("published input keeps six or ten captured edges and strips repair-only command fields",()=>{
  for(const act of ["punch","kick","grapple","action","headbutt","throw"]) {
    const raw={x:.34,z:-.91,guard:true,run:false,act,pressId:81,neutral:true,paced:true};
    assert.deepEqual(cleanInput(raw,30),published.cleanInput(raw));
  }
  assert.equal(cleanInput({act:"throw",pressId:81},39).act,"throw");
  const held={x:1,z:0,guard:false,run:false,act:null};
  for(const [rules,limit] of [[30,6],[31,10],[32,10],[37,10],[38,10],[39,10]]) {
    const input=Object.assign(Object.create(Input.prototype),{
      edges:[],guardTap:0,rules:()=>rules,pollGamepad:()=>({...held}),active:()=>true,
    });
    for(let press=0;press<12;press++)input.push("punch",press,{...held,x:press/10});
    assert.equal(input.edges.length,limit);
    assert.equal(input.rejected.reason,"queue-full");
    for(let press=0;press<limit;press++) {
      const command=input.sample(null,rules);
      assert.equal(command.x,press/10);
      assert.equal(command.act,"punch");
      assert.equal(Object.hasOwn(command,"pressId"),rules===39);
    }
    assert.equal(input.sample(null,rules).act,null);
  }
});

function matrices(actors) {
  return actors.flatMap(actor=>{
    actor.root.updateMatrixWorld(true);
    return [actor.root,actor.pivot,...Object.values(actor.bones)]
      .flatMap(bone=>bone.matrixWorld.elements);
  });
}

test("public30 production-rig guard, throw and escape poses use the archived solve order",async()=>{
  const ids=["chad","dale"],sources=[];
  for(const id of ids) {
    const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
    const data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
    sources.push((await new GLTFLoader().parseAsync(data,"")).scene);
  }
  const contexts=[
    {drill:"inside",ticks:30,commands:()=>({0:{guard:true},1:{guard:true}}),mode:"ready"},
    {drill:"inside",ticks:130,commands:t=>({0:{act:t===0?"grapple":t===8?"punch":null},1:{}}),mode:"thrown"},
    {drill:"breakout",ticks:120,commands:t=>({0:{act:t>=58 && t%6===0?"punch":null},1:{}}),mode:"covered"},
  ];
  for(const lightRig of [false,true])for(const context of contexts) {
    const actual=ids.map((id,i)=>buildActor(id,sources[i]));
    const expected=ids.map((id,i)=>buildActor(id,sources[i]));
    [...actual,...expected].forEach(actor=>{actor.lightRig=lightRig;});
    const m=createMatch({rules:30,mode:"training",drill:context.drill,seed:48,ids});
    const modes=new Set();
    try {
      for(let tick=0;tick<context.ticks && m.phase==="live";tick++) {
        step(m,context.commands(tick));
        m.players.forEach(f=>modes.add(f.mode));
        if(tick%3)continue;
        poseCard(actual,m);publishedPose(expected,m);
        assert.deepEqual(matrices(actual),matrices(expected),context.drill+" tick "+m.tick);
      }
      assert.ok(modes.has(context.mode),"the fixture reached "+context.mode);
    } finally { [...actual,...expected].forEach(actor=>actor.release()); }
  }
});
