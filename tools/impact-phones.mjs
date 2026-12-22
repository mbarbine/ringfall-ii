// tools/impact-phones.mjs
// Curate only the final shortcut receipts and corresponding viewport screenshots.
import {readdirSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const root=process.argv[2],out='docs/evidence/rendered/landings';
assert.ok(root,'Supply the Playwright output directory');
const files=readdirSync(root,{recursive:true});
const names=['03-aerial-recovery','03-aerial_elbow-recovery','03-aerial_kick-recovery','03-frog_splash-recovery','04-flip-splash','03-flip-elbow-recovery'];
const rows=names.map(name=>{
 const found=files.filter(path=>path.split(/[\\/]/).pop()===name+'.json');
 assert.equal(found.length,1,name);
 const file=join(root,found[0]);
 const {revision,beforeTick,afterTick,detail,errors,assets,screenshotError}=JSON.parse(readFileSync(file,'utf8'));
 assert.ok(!errors.length&&!assets.length&&!screenshotError,name);
 const sample=detail.journey?{...detail.journey[0],outcome:detail.journey.at(-1).outcome}:detail;
 assert.ok(sample.frames>=3&&sample.started.move===sample.outcome.move&&sample.started.tick<sample.outcome.t);
 const src='data:image/png;base64,'+readFileSync(file.slice(0,-5)+'.png').toString('base64');
 return {revision,name,beforeTick,afterTick,detail:sample,src};
});
assert.equal(new Set(rows.map(r=>r.revision)).size,1);
mkdirSync(out,{recursive:true});
rows.forEach((row,i)=>writeFileSync(out+'/phone-'+i+'.js','phones.push('+JSON.stringify(row)+');\n'));
