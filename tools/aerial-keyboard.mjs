// tools/aerial-keyboard.mjs
// Consume the real match desk checkpoints from gameplay-evidence.spec.js.
// Keep the review still small. The original PNG and trace stay in test output.
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {calls} from './aerial-sequence.js';

const keys={aerial:'Space',aerial_kick:'K',aerial_elbow:'J',frog_splash:'L'};
const root=process.argv[2]??'test-results',out='docs/evidence/rendered/aerial';
const rows={};
for(const path of readdirSync(root,{recursive:true})){
 if(!path.endsWith('/03-recovered.json'))continue;
 const file=join(root,path);
 const d=JSON.parse(readFileSync(file,'utf8'));
 const {report:r,strike}=d,id=strike?.started?.move;
 if(!Object.hasOwn(keys,id))continue;
 assert.ok(!rows[id],'Multiple results for '+id+' in '+root);
 const {started,resolution}=strike;
 assert.equal(d.screenshotError,null);
 for(const errors of [d.errors,d.assets,r.faults])assert.deepEqual(errors,[]);
 assert.ok(r.invalid===0&&r.pairMotion.alerts===0&&r.latest.players[0].mode==='ready');
 assert.ok(started.status==='started'&&started.act===calls[id]&&started.pressId&&started.actionInstance);
 assert.ok(strike.frames>=3&&strike.articulation>.04&&strike.travel>.15);
 assert.ok(resolution.move===id&&resolution.t>started.tick&&resolution.contact.kind==='aerial');
 assert.equal(r.events.filter(e=>e.slot===0&&e.contact?.kind==='aerial'&&e.t>=started.tick).length,1);
 for(const k of ['missing','duplicates','lossOnMiss','invalidLoss'])assert.equal(r.impactIntegrity[k],0);
 const jpg=execFileSync('ffmpeg',['-loglevel','error','-i',join(dirname(file),'03-recovered.png'),'-frames:v','1','-q:v','3','-f','mjpeg','-']);
 rows[id]={key:keys[id],revision:d.revision,metadata:r.metadata,started,frames:strike.frames,
  firstPoseTick:strike.firstPoseTick,lastPoseTick:strike.lastPoseTick,travel:strike.travel,articulation:strike.articulation,
  resolution,impactIntegrity:r.impactIntegrity,frameP95Ms:r.frameP95Ms,drawP95Ms:r.drawP95Ms,
  before:d.beforeTick,after:d.afterTick,src:'data:image/jpeg;base64,'+jpg.toString('base64')};
}
assert.deepEqual(Object.keys(rows).sort(),Object.keys(keys).sort());
mkdirSync(out,{recursive:true});
writeFileSync(out+'/keyboard.js','const airKeys='+JSON.stringify(rows)+';\n');
