// tools/build-ringwear-review.mjs
// Bundle only matched Playwright frames. The review runs without a server.
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {roster} from '../src/league.js';

const dir='test-results/ringwear/';
const json=async path=>JSON.parse(await readFile(dir+path,'utf8'));
const [base,now]=await Promise.all(['before','after'].map(side=>json(side+'/run.json')));
const frames={},names=Object.fromEntries(roster.map(f=>[f.id,f.name]));
async function pair(key){
  assert.ok(!frames[key],key);
  const [before,after]=await Promise.all(['before','after'].map(side=>readFile(dir+side+'/'+key+'.webp')));
  assert.notDeepEqual(before,after,key);
  frames[key]=[before,after].map(bytes=>bytes.toString('base64'));
}
assert.equal(now.length,base.length);
for(const [i,{id,name,calls}] of now.entries()){
  assert.equal(id,base[i].id);
  assert.equal(name,base[i].name);
  assert.equal(calls-base[i].calls,/^(ready|back|salute|kick|motion-\d+)$/.test(name)?1:2);
  await pair(id+'-'+name);
}
for(const id of Object.keys(names)){
  for(const shot of ['ready','back','salute','kick'])assert.ok(frames[id+'-'+shot]);
}
const arena=await json('after/bout.json');
assert.deepEqual(arena.result,(await json('before/bout.json')).result);
for(const shot of ['entrance','ready','finish','reduced'])await pair('bout-'+shot);
const html=await readFile(new URL('ringwear-review.html',import.meta.url),'utf8');
const data=JSON.stringify({frames,names}).replaceAll('<','\\u003c');
await writeFile(dir+'FRWF2-Ringwear.html',html.replace('/*DATA*/null',()=>data));
console.log(Object.keys(frames).length,'matched pairs',arena.result);
