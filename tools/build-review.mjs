// tools/build-review.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {catalog} from './render-grips.js';
const out='docs/evidence/',read=p=>fs.readFileSync(p,'utf8');
const rows=read('shots/log.jsonl').trim().split('\n').map(s=>JSON.parse(s));
assert.deepEqual(rows.map(r=>r.id),catalog);
const photos=rows.map(row=>{
 const {id,move,receiver}=row;
 if(id==='whip')assert.equal(receiver,'whipped');
 else assert.equal(id,move);
 const data=fs.readFileSync('shots/'+id+'.jpg');
 assert.ok(data.length>3500,id);
 return {...row,src:'data:image/jpeg;base64,'+data.toString('base64')};
});
const files=[];
for(let i=0;i<photos.length;i+=25){
 const name='rendered/frames-'+i+'.js';
 fs.writeFileSync(out+name,'photos.push(...'+JSON.stringify(photos.slice(i,i+25))+');');
 files.push('<script src="'+name+'"></script>');
}
fs.writeFileSync(out+'index.html',read('tools/review.html').replace('<!--frames-->',files.join('\n')));
