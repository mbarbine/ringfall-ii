// tools/measure-ringwear.mjs
// Optional offline audit against the FRWF1 heritage checkout at
// 7b11c651b4d881f51f0581bfc4b0b412e327d2b7. No archive dependency in play.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import art from '../src/data/visuals.json' with {type:'json'};
import {cutFor} from '../src/ringwear-pattern.js';

const root=process.argv[2]??'heritage';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const manifest=await readFile(join(root,'src/game/presentation/generated/garment-coverage.json'));
assert.equal(digest(manifest),'7c1d32da9825b777f69fe657c8f586162292090dcccfcde05b55ffe5fe594742');
const {fighters}=JSON.parse(manifest);
async function body(bytes){
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  let skin;
  scene.traverse(m=>{if(m.isSkinnedMesh&&m.material.name==='skin-and-ring-gear')skin=m;});
  assert.ok(skin);
  return skin;
}
const file=await readFile(join(root,'public/characters/chad.24389d09e8b4.glb'));
assert.equal(digest(file),fighters.chad.sourceAssetSha256);
const template=await body(file);
const {skinIndex,uv}=template.geometry.attributes;
for(const model of new Set(Object.values(art.fighters).map(f=>f.model))){
  const current=await body(await readFile('public'+model));
  assert.equal(digest(current.geometry.index.array),digest(template.geometry.index.array),model);
  assert.equal(digest(current.geometry.attributes.uv.array),digest(uv.array),model);
}
const masks=new Set(),fallback=[];
for(const [id,record] of Object.entries(fighters)){
  assert.match(record.url,/^\/characters\/garment\.[0-9a-f]{12}\.bin$/);
  const mask=await readFile(join(root,'public',record.url));
  masks.add(record.sha256);
  assert.equal(digest(mask),record.sha256,id);
  assert.equal(mask.length,skinIndex.count);
  assert.equal(mask.filter(Boolean).length,record.coveredVertices);
  if(!record.coveredVertices){fallback.push(id);continue;}
  // Use the same reference skeleton on all UVs. Boot and finger paint
  // never takes part in either measurement.
  function covered(part){
    let total=0,hits=0;
    for(let i=0;i<mask.length;i++){
      const name=template.skeleton.bones[skinIndex.getX(i)].name;
      if(!name.endsWith(part))continue;
      total++;
      if(mask[i])hits++;
    }
    return Number((hits/total).toFixed(3));
  }
  const pair=[covered('Forearm'),covered('Thigh')];
  const {sleeve,leg}=cutFor(id);
  assert.deepEqual([sleeve,leg],pair,id);
  console.log(id,...pair);
}
console.log('Distinct masks',masks.size,'empty entries',fallback.join(', '));
