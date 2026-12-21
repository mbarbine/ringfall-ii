// tools/clinch-live.mjs
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const dir=process.argv[2];
assert.ok(dir,'Pass the test output folder for the Inside three keyboard run.');
const names=readdirSync(dir,{recursive:true}).filter(name=>name.endsWith('/inside.json'));
assert.equal(names.length,1,'Expected one unambiguous drill capture');
const frames=JSON.parse(readFileSync(join(dir,names[0]),'utf8'));
assert.ok(frames.every((f,i)=>Number.isFinite(f.tick)&&(!i||f.tick>frames[i-1].tick)&&
 f.src.startsWith('data:image/jpeg;base64,')&&f.src.length>5000));
assert.deepEqual([...new Set(frames.map(f=>f.link))],[1,2,3,4]);
for(const link of [1,2,3,4]){
 const set=frames.filter(f=>f.link===link);
 assert.equal(new Set(set.map(f=>f.move)).size,1);
 assert.ok(set.every(f=>f.owner===(link===4?'throw':'grip')&&f.receiver===(link===4?'thrown':'held')));
 assert.deepEqual([...new Set(set.map(f=>f.phase))],link===4?['release']:['start','hit']);
}
writeFileSync('docs/evidence/rendered/clinch/live.js','clinchLive.push(...'+JSON.stringify(frames)+');\n');
