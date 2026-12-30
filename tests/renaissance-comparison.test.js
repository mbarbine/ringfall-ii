import test from "node:test";
import assert from "node:assert/strict";
import {resolve} from "node:path";
import {simulate} from "../tools/dockyard/episode.js";
import {angles,authorityRow,comparisonAction,observedPhases,phases} from "../tools/renaissance/comparison-action.mjs";
import {assetPath,baseline,comparisonOptions,controlsMatch,pairFrames,pngBytes} from "../tools/renaissance/comparison.mjs";
import {throwStage} from "../src/performance.js";
import {supportWeight} from "../src/grip-fit.js";

test("pin the unmodified original, a different full candidate SHA and a separate output",()=>{
  assert.equal(baseline,"884073e25a53d8befb68b9af8e20600486beaa93");
  const revision="a".repeat(40),args=["--baseline","old","--root","new","--out","private","--revision"];
  assert.deepEqual(comparisonOptions([...args,revision]),{baseline:resolve("old"),root:resolve("new"),out:resolve("private"),revision});
  for(const invalid of [baseline,revision.slice(0,7),"","HEAD"])assert.throws(()=>comparisonOptions([...args,invalid]));
  assert.throws(()=>comparisonOptions(["--out","tmp","--revision",revision]));
  assert.throws(()=>comparisonOptions([...args,revision,"--source","https://example.test"]));
  assert.throws(()=>comparisonOptions(["--baseline",".","--revision",revision,"--out","private"]));
});

test("all captured ticks replay the legal Dockyard commands from bell through both ready",()=>{
  const episode=simulate(),original=comparisonAction(),replay=comparisonAction(structuredClone(original.commands));
  assert.deepEqual(original.options,episode.options);
  assert.deepEqual(original.commands,episode.frames.slice(1,episode.both+1).map(frame=>frame.commands));
  assert.deepEqual(replay.rows.map(row=>row.state),episode.frames.slice(0,episode.both+1).map(row=>authorityRow(row.match)));
  assert.deepEqual(replay.plan,original.plan);
  const {rows,plan}=original;
  assert.deepEqual(plan.map(shot=>shot.phase),["opening","approach","first-contact","load","release","landing","prone","recovery"]);
  const [start,approach,contact,load,release,impact,prone,ready]=plan.map(shot=>shot.tick);
  assert.equal(start,0);
  assert.equal(approach,contact-1);
  assert.equal(contact,episode.marks.find(m=>m.label==="Tie-up").tick);
  assert.equal(impact,episode.beat);
  assert.equal(prone,impact+12);
  assert.equal(ready,episode.both);
  const stage=t=>throwStage(rows[t].match.players[0]);
  assert(stage(load-1)<.51&&stage(load)>=.51&&supportWeight(stage(load))>.99);
  assert(stage(release-1)<.81&&stage(release)>=.81&&supportWeight(stage(release))===0);
  assert.equal(rows[prone].match.players[1].mode,"down");
});

test("missing grips, interrupted lifts, wrong cards, mistimed commands and spurious impacts fail closed",()=>{
  const {commands,rows,plan}=comparisonAction();
  const [,before,grip,load,,landing]=plan.map(shot=>shot.tick);
  const corrupt=structuredClone(commands);
  corrupt[before][0]={act:"kick",pressId:1};
  assert.throws(()=>comparisonAction(corrupt),/Command/);
  assert.throws(()=>comparisonAction(commands.slice(0,-1)),/Command/);
  assert.throws(()=>comparisonAction([...commands,[{},{}]]),/Recovery/);
  for(const [tick,change] of [
    [0,row=>{row.match.players[1].id="chad";}],
    [grip,row=>{row.events=[];}],
    [grip,row=>{row.match.players[1].target=1;}],
    [load,row=>{row.match.players[1].mode="ready";}],
    [landing,row=>{row.events.find(e=>e.type==="throw").outcome="blocked";}],
    [landing,row=>{row.match.tick++;}],
    [landing,row=>{row.match.players[1].hp=100;}],
  ]){
    const broken=rows.slice();
    broken[tick]=structuredClone(rows[tick]);change(broken[tick]);
    assert.throws(()=>observedPhases(broken));
  }
  assert.throws(()=>observedPhases(rows.slice(0,-1)),/recovery/);
});

const sha=c=>c.repeat(64);
function shots(role){
  return angles.flatMap((angle,view)=>phases.map((phase,i)=>({
    angle,phase,tick:i*9,path:[role,view?"ringside":"hard-cam",phase].join("-")+".png",
    sha256:sha(role==="baseline"?"1":"2"),authoritySha256:sha(String(i)),cameraSha256:sha(view?"a":"b"),
    lightingSha256:sha("c"),poseSha256:sha("d")
  })));
}
test("a different grain pattern permits a matched still, while mismatched controls never qualify",()=>{
  const a=shots("baseline"),b=shots("candidate"),rows=pairFrames(a,b);
  assert.equal(rows.length,16);
  assert(controlsMatch(rows)&&rows.every(row=>!row.byteIdentical));
  assert(!controlsMatch([]));
  for(const key of ["poseSha256","lightingSha256","cameraSha256","authoritySha256"]){
    const changed=structuredClone(b);
    for(const row of changed.filter(row=>row.phase==="load"))row[key]=sha("e");
    assert(!controlsMatch(pairFrames(a,changed)));
  }
  for(const mutate of [
    frames=>frames.pop(),
    frames=>{frames[0].path="../unrelated.png";},
    frames=>{frames[1].angle="Ringside";},
    frames=>{frames[2].tick++;},
    frames=>{frames[0].authoritySha256=sha("f");},
    frames=>{frames[8].sha256="unknown";},
    frames=>{for(const row of frames)row.cameraSha256=sha("a");},
  ]){
    const invalid=structuredClone(b);
    mutate(invalid);
    assert.throws(()=>pairFrames(a,invalid));
  }
});

test("loopback route admits original image and model assets without accepting paths to arbitrary files",()=>{
  const origin="http://127.0.0.1:4187/";
  for(const name of ["characters/chad-strand-groom.e7138c119bf8.glb","venue/surfaces/concrete-photo.630f6dea6f5f.webp","portraits/dale.png"])
    assert.equal(assetPath(origin+name),"public/"+name);
  for(const name of ["../kit/x.png","kit/../secret.png","kit/%2e%2e/secret.png","kit/file.js","kit/x.png?token=secret",
    "public/kit/x.jpg","kit//x.png","kit/private\\x.png","video/file.png","kit/file.png#hash"])
    assert.throws(()=>assetPath(origin+name));
  assert.throws(()=>assetPath("https://example.test/kit/a.png"));
  assert.throws(()=>assetPath("http://127.0.0.1:41870/kit/a.png"));
  assert.throws(()=>pngBytes("data:image/jpeg;base64,AAAA"));
  assert.throws(()=>pngBytes("data:image/png;base64,"+Buffer.alloc(2048).toString("base64")));
});
