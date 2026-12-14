// tests/published33-36-compatibility.test.js
// Published inputs, outcomes and packets must replay through their original authority graph.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {preservedRules,preservedAuthority} from "../src/preserved.js";
import {createMatch,step,bot,nearest,partnerSpot,canCover,cleanInput,currentRules} from "../src/simulation.js";
import {packFrame,readFrame,sampleFrame,Highlight} from "../src/broadcast.js";
import {observeDecisions} from "../src/exchange-read.js";
import {contextualChoice} from "../src/context-command.js";
import {guidance,parryAdvice} from "../src/controls.js";
import {attachCalls,nextCombo} from "../src/call-pad.js";

const releases=[
  {rules:33,merge:"dd75b102da3af3d0192dc8b602d21278e403bb44",tree:"ca1ab1d1507f6d73bfa854f30784ab34aa5a6aad",
    files:125,bytes:1072461,sha:"2e1a8d606d5194f398ffb20b308692472cf786ecd36eedf6068f3c2403e9e335"},
  {rules:34,merge:"4dce20915d6f5ad2410786993395d210ab49c34d",tree:"129ecfed6a99e43cb0949d0779ea50deb82cb6b3",
    files:127,bytes:1092612,sha:"1d701a0d3753e0c7c70edd782a80067151fc2bac1b6163c1f0734fbd067b32f7"},
  {rules:35,merge:"e50a50da5794329fc90e3b276ebba3e42a4c5c77",tree:"bd9ec304eeb9eb85dcc58eab8aadf9df1a096dc7",
    files:130,bytes:1115034,sha:"b57354592ef0cd84bbb38329d7418aa28d84e96f21f79fe63beba75589dc4b36"},
  {rules:36,merge:"afa4475d1bd1975658c9d9572d0f1549da8a3303",tree:"9974ce754532f3228e87ce097b3216050933e1a8",
    files:131,bytes:1124298,sha:"37cf9c81c1280015261411fc474df423b7fc210fdf43421065e8d71c43d04e48"},
];
const keys={KeyJ:"punch",KeyK:"kick",KeyL:"grapple",KeyO:"action",KeyX:"dodge"};
const archives=new Map();
for(const {rules} of releases) {
  const load=file=>import(`../src/legacy/rules${rules}/src/${file}.js`);
  const [authority,codec,advice,context,read,calls,impact]=await Promise.all(
    ["simulation","broadcast","controls","context-command","exchange-read","call-pad","impact"].map(load));
  archives.set(rules,{authority,codec,advice,context,read,calls,impact});
}

function helpers(actual,expected,old) {
  for(const f of actual.players) {
    const g=expected.players[f.slot],p=nearest(actual,f),q=old.authority.nearest(expected,g);
    assert.equal(p?.slot,q?.slot);
    assert.deepEqual(partnerSpot(actual,f),old.authority.partnerSpot(expected,g));
    assert.equal(canCover(actual,f,p),old.authority.canCover(expected,g,q));
    assert.deepEqual(contextualChoice(actual,f,p,{act:"action",guard:true}),
      old.context.contextualChoice(expected,g,q,{act:"action",guard:true}));
    assert.deepEqual(guidance(actual,f,keys),old.advice.guidance(expected,g,keys));
    assert.deepEqual(parryAdvice(actual,f,keys,false,{x:0,z:0}),
      old.advice.parryAdvice(expected,g,keys,false,{x:0,z:0}));
    const recipes=old.impact.recipesFor(actual.version);
    assert.deepEqual(nextCombo(actual,f,p,recipes),old.calls.nextCombo(expected,g,q,recipes));
    const a=structuredClone(actual),b=structuredClone(expected);
    assert.deepEqual(bot(a,a.players[f.slot]),old.authority.bot(b,b.players[f.slot]));
    assert.deepEqual(a,b,"the historical bot mutates only its original state");
  }
}

function manual(rules,owner=0) {
  let queued=false,picked=false,answered=false;
  return m=>{
    const f=m.players[owner];let hand={},reply={};
    if(rules===33) {
      if(m.tick===0)hand={act:"slam",z:1};
      else if(!queued && f.mode==="throw" && f.duration-f.age<=12) {
        hand={act:"headbutt"};queued=true;
      }
    } else if(rules===34) {
      if(m.tick===0)hand={act:"fly",z:-1};
    } else if(rules===35) {
      hand=({5:{act:"punch"},12:{act:"kick"},19:{act:"punch"}})[m.tick]??{};
    } else {
      if(m.tick===0)hand={act:"slam",x:-1};
      else if(!picked && (f.mode==="grip" && f.commit?.act==="slam" || f.mode==="throw")) {
        hand={act:"punch"};picked=true;
      }
      if(!answered && f.releaseMove?.lane && f.age>f.releaseMove.at) {
        reply={act:"punch"};answered=true;
      }
    }
    return {[owner]:hand,[1-owner]:reply};
  };
}

function feature(rules,match,seen,owner) {
  const hit=match.events.filter(event=>event.outcome==="hit");
  if(rules===33) {
    assert.ok(seen.has("afterThrow"),"the fresh descent call entered its historical queue");
    assert.ok(hit.some(event=>event.move==="crater_spinebuster"));
    assert.ok(hit.some(event=>event.move==="head_plunge"));
  } else if(rules===34) {
    assert.ok(seen.has("flight"));
    assert.ok(hit.some(event=>event.move==="skywheel_high_kick"));
    assert.equal(match.race.scores[owner],1,"the real aerial hit advances the saved match objective");
  } else if(rules===35) {
    assert.ok(hit.some(event=>event.move==="eclipse_high_punch" && event.flurry==="PKP"));
  } else {
    assert.ok(seen.has("releaseMove"));
    assert.ok(match.events.some(event=>event.type==="release" && event.slot===owner));
    assert.ok(match.events.some(event=>event.type==="slip" && event.slot===1-owner));
    assert.ok(match.players.every(f=>f.mode==="ready"),"the matched release returns both seats upright");
    assert.equal(hit.some(event=>event.type==="throw"),false,"a turned-out release does not invent a landing hit");
  }
}

test("the authority registry selects published30–38 without claiming current or unknown versions",()=>{
  assert.deepEqual(preservedRules,[30,31,32,33,34,35,36,37,38]);
  for(const rules of preservedRules)assert.equal(preservedAuthority(rules).currentRules,rules);
  for(const rules of [29,39,undefined,"33"])assert.equal(preservedAuthority(rules),null);
  assert.equal(currentRules,39);assert.equal(createMatch().version,39);
});

test("historical named-control widgets rebind exact commands across replay and current graph switches",async()=>{
  const panel=()=>{
    const buttons=Array.from({length:4},()=>({hidden:false,textContent:"",dataset:{},
      setAttribute(){},removeAttribute(){}}));
    return {hidden:false,buttons,querySelectorAll:()=>buttons};
  };
  const input=()=>({keys:{},aim:{guard:false}});
  const actualPanel=panel(),actualInput=input(),paint=attachCalls(actualPanel,actualInput);
  const read=(root,controls)=>({hidden:root.hidden,buttons:root.buttons.map(b=>({hidden:b.hidden,text:b.textContent})),
    commands:[1,2,3,4].map(n=>controls.resolveCall("call"+n))});
  for(const rules of [31,32,33,34,35,36,37,38,39,31]) {
    const match=createMatch({rules,ids:["chad","dale"],seed:17,closeStart:true});
    if(rules===39) {paint(match,...match.players,{tie:true},null,false);continue;}
    const publishedCalls=await import(`../src/legacy/rules${rules}/src/call-pad.js`);
    const otherPanel=panel(),otherInput=input(),historic=publishedCalls.attachCalls(otherPanel,otherInput);
    for(let t=0;t<24;t++) {
      step(match,{0:t===0?{act:"grapple"}:{},1:{}});
      actualInput.aim.guard=otherInput.aim.guard=t>=12;
      const args=[match,...match.players,{tie:true},null,false];
      paint(...args);historic(...args);
      assert.deepEqual(read(actualPanel,actualInput),read(otherPanel,otherInput),`rules${rules} tick${match.tick}`);
    }
  }
});

for(const release of releases) {
  const {rules}=release,old=archives.get(rules);
  test(`published rules${rules} retain the complete exact authority/render/UI closure`,async()=>{
    const base=new URL(`../src/legacy/rules${rules}/`,import.meta.url);
    const manifest=JSON.parse(await readFile(new URL("manifest.json",base),"utf8"));
    assert.equal(manifest.deployedMerge,release.merge);assert.equal(manifest.sourceTree,release.tree);
    assert.equal(manifest.files.length,release.files);assert.equal(manifest.entries.callPad,"src/call-pad.js");
    const fingerprint=createHash("sha256");let bytes=0;
    for(const entry of manifest.files) {
      const data=await readFile(new URL(entry.path,base));
      const sha=createHash("sha256").update(data).digest("hex");
      assert.equal(data.length,entry.bytes,entry.path);assert.equal(sha,entry.sha256,entry.path);
      assert.equal(createHash("sha1").update("blob "+data.length+"\0").update(data).digest("hex"),entry.gitBlob,entry.path);
      fingerprint.update(sha+"  "+entry.path+"\n");bytes+=data.length;
    }
    assert.equal(bytes,release.bytes);assert.equal(bytes,manifest.sourceBytes);
    assert.equal(fingerprint.digest("hex"),release.sha);assert.equal(manifest.sourceSHA256,release.sha);
  });

  test(`rules${rules} real continuation, flight, style or breakfall commands preserve full state and packets`,()=>{
    for(const owner of rules===36?[0,1]:[0]) {
      const options={rules,ids:["chad","dale"],seed:17,closeStart:true,opening:"pocket",discipline:3,
        ...(rules===34?{contract:"flight"}:{})};
      const actual=createMatch(options),expected=old.authority.createMatch(options),commands=manual(rules,owner);
      const history=new Highlight(),historic=new old.codec.Highlight(),seen=new Set();
      let previous=structuredClone(actual);
      assert.deepEqual(actual,expected);
      for(let t=0;t<220 && actual.phase==="live";t++) {
        const input=commands(actual);
        step(actual,structuredClone(input));old.authority.step(expected,structuredClone(input));
        assert.deepEqual(actual,expected,`rules${rules} seat${owner} tick${actual.tick}`);
        history.record(actual);historic.record(expected);
        for(const f of actual.players)for(const key of ["afterThrow","flight","wire","releaseMove"])
          if(f[key])seen.add(key);
        if(t%37===0)helpers(actual,expected,old);
        if(t%4!==3)continue;
        const packet=packFrame(actual,0,undefined,undefined,previous.tick);
        assert.deepEqual(packet,old.codec.packFrame(expected,0,undefined,undefined,previous.tick));
        assert.ok(packet.p.every(row=>row.length===72));
        for(const f of actual.players) {
          assert.equal(packet.p[f.slot][66],f.actionStart);
          // Published packets disclose queued presence without leaking the future command.
          assert.equal(packet.p[f.slot][70],f.afterThrow?true:f.afterThrow);
          assert.equal(packet.p[f.slot][71],f.tieFinish?true:f.tieFinish);
          assert.equal(f.actionInstance,undefined);assert.equal(f.inputReceipts,undefined);
        }
        const wire=JSON.parse(JSON.stringify(packet));
        assert.deepEqual(readFrame(previous,wire),old.codec.readFrame(previous,wire));
        for(const offset of [.25,1,2.5])
          assert.deepEqual(sampleFrame(previous,actual,previous.tick+offset),old.codec.sampleFrame(previous,expected,previous.tick+offset));
        previous=structuredClone(actual);
      }
      feature(rules,actual,seen,owner);
      assert.deepEqual(history.history,historic.history);assert.deepEqual(history.best,historic.best);
      if(history.best)for(const frame of history.best.frames)
        assert.deepEqual(history.at(frame.tick),historic.at(frame.tick));
    }
  });

  test(`rules${rules} CPU observers and physical command normalization remain historical`,()=>{
    for(const act of ["punch","kick","headbutt","grapple","slam","drag","fly","throw"]) {
      const raw={act,x:.34,z:-.91,guard:true,run:false,paced:true,pressId:81,neutral:true};
      assert.deepEqual(cleanInput(raw,rules),old.authority.cleanInput(raw));
    }
    for(const seed of [17,77]) {
      const options={rules,ids:["chad","dale"],seed,closeStart:true,discipline:seed===17?1:3};
      const actual=createMatch(options),expected=old.authority.createMatch(options);
      const trace=observeDecisions(actual),historic=old.read.observeDecisions(expected);
      for(let t=0;t<480 && actual.phase==="live";t++) {
        step(actual,{});old.authority.step(expected,{});
        assert.deepEqual(actual,expected,`rules${rules} CPU seed${seed} tick${actual.tick}`);
        if(t%67===0)helpers(actual,expected,old);
      }
      assert.ok(actual.events.some(event=>event.outcome),"CPU reached a scored exchange");
      assert.deepEqual(trace,historic);
    }
  });
}
