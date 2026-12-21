// tools/flight-keyboard.mjs
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const rows=[],roots=process.argv.slice(2),dest='docs/evidence/rendered/flight';
const expected=['vault_high_cross','switch_air_kick','flying_clinch','rebound','jumping_knee','spear'];
for(const root of roots.length?roots:['test-results'])for(const path of readdirSync(root,{recursive:true})){
 if(!/^[^/]+\/(jump-|sprint-|running-)[\w-]+\.json$/.test(path))continue;
 const file=join(root,path),d=JSON.parse(readFileSync(file)),r=d.report;
 const range=d.checkpoint.startsWith('running-');
 const started=range?r.receipts.filter(a=>a.slot===0&&a.status==='started').at(-1):d.strike.started;
 assert.ok(expected.includes(started.move)&&started.actionInstance&&started.pressId);
 const id=started.move;
 const resolution=range?r.events.find(e=>e.slot===0&&e.t>started.tick&&e.move===id&&e.outcome):d.strike.resolution;
 assert.equal(d.screenshotError,null);
 for(const errors of [d.errors,d.assets,r.faults])assert.deepEqual(errors,[]);
 assert.equal(r.invalid,0);
 for(const k of ['missing','duplicates','lossOnMiss','invalidLoss'])assert.equal(r.impactIntegrity[k],0);
 const frames=r.frames.filter(f=>f.players[0].instance===started.actionInstance&&f.players[0].move===id).length;
 assert.ok(frames>=2&&(!resolution||resolution.t>started.tick));
 if(!range)assert.ok(resolution.outcome==='hit'&&resolution.loss>0&&d.strike.articulation>.04);
 const jpg=execFileSync('ffmpeg',['-loglevel','error','-i',file.replace(/json$/,'png'),'-frames:v','1','-vf','scale=720:-2','-q:v','4','-f','mjpeg','-']);
 rows.push({id,revision:d.revision,checkpoint:d.checkpoint,started,frames,before:d.beforeTick,after:d.afterTick,
  rate:Math.round(r.frameP95Ms),resolution:resolution??null,src:'data:image/jpeg;base64,'+jpg.toString('base64')});
}
assert.deepEqual(rows.filter(r=>!r.checkpoint.startsWith('running-')).map(r=>r.id).sort(),expected.sort());
assert.equal(rows.length,9);
rows.sort((a,b)=>a.checkpoint.localeCompare(b.checkpoint));
writeFileSync(dest+'/keyboard.js','const flightKeys='+JSON.stringify(rows)+';\n');
