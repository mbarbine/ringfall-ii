// tests/unleashed-streaming-film.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {AssetScheduler} from "../src/asset-scheduler.js";
import {filmEditList} from "../src/film-edit-list.js";
import {HighlightDesk} from "../src/highlight-desk.js";
test("asset scheduler bounds active work, honors priority and recovers from failures",async()=>{
 const scheduler=new AssetScheduler(1),order=[];let release;
 const a=scheduler.run(()=>new Promise(r=>{release=r}));
 const b=scheduler.run(()=>order.push("low"),0),c=scheduler.run(()=>order.push("high"),10);
 await Promise.resolve();release();await Promise.all([a,b,c]);
 assert.deepEqual(order,["high","low"]);
 await assert.rejects(scheduler.run(()=>{throw Error("asset unavailable")}));
 assert.equal(await scheduler.run(()=>42),42);
 assert.equal(scheduler.stats().peak,1);assert.equal(scheduler.stats().failed,1);
});
test("edit list is reproducible, nonoverlapping and never uses unrecorded ticks",()=>{
 const desk=new HighlightDesk();
 desk.observe(120,[{t:120,n:1,type:"throw",label:"Suplex",slot:0,target:1}],null);
 desk.observe(220,[{t:220,n:2,type:"signature",label:"Finish",slot:1,target:0}],null);
 const input={marks:desk.rows,recordedThrough:240,href:"https://frwf2.ja1.io/exhibition.html?a=chad&b=dale&seed=4&secret=bad",
  card:{ids:["chad","dale"],rules:39,seed:4,venue:"dome",format:"standard"}};
 const report=filmEditList(input);
 assert.deepEqual(report,filmEditList(input));
 assert.equal(report.clips.length,2);
 assert.ok(report.clips[1].sourceIn>=report.clips[0].sourceOut);
 assert.ok(report.clips.every(c=>c.sourceOut<=240&&c.contact>=c.sourceIn&&!c.replay.includes("secret")));
 assert.ok(report.durationSeconds>filmEditList({...input,cinematic:false}).durationSeconds);
 assert.throws(()=>filmEditList({...input,recordedThrough:21601}));
});
