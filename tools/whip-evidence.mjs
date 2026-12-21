// tools/whip-evidence.mjs
// Pass the results directory produced by the Irish whip Playwright test.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {join} from 'node:path';
const dir=process.argv[2];
assert.ok(dir,'Expected a Playwright result directory');
const result=JSON.parse(readFileSync(join(dir,'05-irish-whip.json'),'utf8'));
const {settings,report,detail}=result;
assert.equal(report.invalid,0);
assert.deepEqual(result.errors,[]);
assert.deepEqual(result.assets,[]);
assert.equal(report.impactIntegrity.duplicates,0);
assert.equal(report.impactIntegrity.missing,0);
const frames=report.frames.flatMap(f=>{
 const p=f.players.find(p=>p.slot===1&&p.mode==='whipped');
 return p&&f.poseTick>=detail.whip.t?[{tick:f.poseTick,pelvis:p.bones.pelvis}]:[];
});
assert.ok(new Set(frames.map(f=>f.tick)).size>=3);
assert.equal(frames.length,detail.frames);
assert.equal(detail.started.tick,detail.whip.t);
assert.equal(detail.started.act,'grapple');
assert.equal(report.events.filter(e=>e.type==='rope').length,1);
const start=frames[0].pelvis;
const travel=Math.max(...frames.map(f=>Math.hypot(...f.pelvis.map((x,i)=>x-start[i]))));
assert.ok(travel>1&&Math.abs(travel-detail.travel)<1e-6);
const shot=readFileSync(join(dir,'05-flight.png'));
assert.equal(shot.readUInt32BE(0),0x89504e47);
const data={settings,press:detail.started,contact:report.events.find(e=>e.type==='rope').t,travel,frames,
 gap:report.maxFrameGapMs,src:'data:image/png;base64,'+shot.toString('base64')};
writeFileSync('docs/evidence/rendered/ropes/live.js','const whipFilm='+JSON.stringify(data)+';\n');
