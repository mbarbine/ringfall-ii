// tools/continuity-slam.mjs
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const revision=process.argv[3];
assert.match(revision??'',/^[a-f0-9]{40}$/);
const rows=[],root=process.argv[2]??'test-results';
for(const path of readdirSync(root,{recursive:true})){
 if(!/^[^/]+\/return_sweep_kick\.json$/.test(path))continue;
 const file=join(root,path),d=JSON.parse(readFileSync(file)),r=d.report;
 const {started,frames,articulation}=d.strike,id=started.move;
 const [resolution,...extra]=r.events.filter(e=>e.attacker===0&&e.t>started.tick&&e.outcome);
 const guard=r.events.findLast(e=>e.slot===0&&e.type==='parry'&&e.t<started.tick);
 assert.ok(guard&&guard.loss===0&&started.tick-guard.t<=26);
 assert.ok(!extra.length&&resolution.move===id&&resolution.outcome==='hit'&&resolution.loss>0);
 assert.ok(frames>=3&&articulation>.04&&r.latest.phase==='result');
 assert.equal(d.screenshotError,null);
 assert.equal(d.status,'passed');
 assert.equal(r.invalid,0);
 for(const errors of [d.errors,d.assets,r.faults])assert.deepEqual(errors,[]);
 for(const k of ['missing','duplicates','lossOnMiss','invalidLoss'])assert.equal(r.impactIntegrity[k],0);
 const jpg=execFileSync('ffmpeg',['-loglevel','error','-i',file.replace(/json$/,'png'),'-frames:v','1','-vf','scale=720:-2','-q:v','4','-f','mjpeg','-']);
 rows.push({id,revision:d.revision,checkpoint:d.checkpoint,guard,started,frames,articulation,before:d.beforeTick,after:d.afterTick,
  rate:Math.round(r.frameP95Ms),resolution,src:'data:image/jpeg;base64,'+jpg.toString('base64')});
}

assert.equal(rows.length,1);
assert.equal(rows[0].revision,revision);
{

 const dir=process.argv[2];
 const snaps=['01-tie','02-throw','03-landing'].map(name=>{
  const paths=readdirSync(dir,{recursive:true}).filter(p=>p.endsWith('/'+name+'.json'));
  assert.equal(paths.length,1);
  const file=join(dir,paths[0]),d=JSON.parse(readFileSync(file));
  assert.equal(d.screenshotError,null);
  assert.equal(d.status,'passed');
  const jpg=execFileSync('ffmpeg',['-loglevel','error','-i',file.replace(/json$/,'png'),'-frames:v','1','-vf','scale=800:-2','-q:v','3','-f','mjpeg','-']);
  return {d,frame:{name,start:d.beforeTick,end:d.afterTick,src:'data:image/jpeg;base64,'+jpg.toString('base64')}};
 });
 const {started,frames,articulation}=snaps[1].d.strike;
 const r=snaps[2].d.report;
 const hits=r.events.filter(e=>e.slot===0&&e.type==='throw'&&e.move===started.move&&e.t>=started.tick);
 assert.equal(hits.length,1);
 assert.ok(hits[0].loss>0&&frames>=3&&articulation>.04);
 assert.equal(r.receipts.filter(v=>v.act==='slam'&&v.status==='started').length,1);
 assert.equal(new Set(snaps.map(s=>s.d.revision)).size,1);
 assert.equal(snaps[0].d.revision,revision);
 const live=[];
 for(const [name,receipt] of [['slam',started],['sweep',rows[0].started]]){
  const paths=readdirSync(dir,{recursive:true}).filter(p=>p.endsWith('/'+name+'-draws.json'));
  assert.equal(paths.length,1);
  const shot=JSON.parse(readFileSync(join(dir,paths[0])));
  assert.equal(shot.revision,revision);
  assert.deepEqual(shot.started,receipt);
  assert.ok(shot.frames.length>=2 && shot.frames.length<=12);
  for(const f of shot.frames){
   assert.equal(f.move,receipt.move);
   assert.equal(f.instance,receipt.actionInstance);
   assert.ok(f.tick>=receipt.tick && f.src.startsWith('data:image/jpeg;base64,'));
  }
  live.push({name,frames:shot.frames});
 }
 writeFileSync('docs/evidence/rendered/continuity/live.js','const liveFrames='+JSON.stringify(live)+';\n');
 const record={revision,sweep:rows[0],started,frames,articulation,impact:hits[0],images:snaps.map(s=>s.frame)};
 writeFileSync('docs/evidence/rendered/continuity/slam.js','const compactSlam='+JSON.stringify(record)+';\n');
}
