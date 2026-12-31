// tests/presentation-arena-light-roster.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFileSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';

// Real light placement and shadow coverage with explicit render-boundary doubles.
const three=`export class Vector3 {
  constructor(){this.set(0,0,0);}
  set(x,y,z){Object.assign(this,{x,y,z});return this;}
  copy(v){return this.set(v.x,v.y,v.z);}
  add(v){return this.set(this.x+v.x,this.y+v.y,this.z+v.z);}
  lerp(v,t){return this.set(this.x+(v.x-this.x)*t,this.y+(v.y-this.y)*t,this.z+(v.z-this.z)*t);}
}
export class Color {set(v){this.value=v;return this;}copy(v){return this.set(v.value);}lerp(){return this;}}`;
async function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'frwf-arena-light-roster-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const src=join(dir,'src'),lib=join(dir,'node_modules/three');
  mkdirSync(src);mkdirSync(lib,{recursive:true});
  writeFileSync(join(dir,'package.json'),'{"type":"module"}');
  writeFileSync(join(lib,'package.json'),'{"type":"module","exports":"./index.js"}');
  writeFileSync(join(lib,'index.js'),three);
  writeFileSync(join(src,'wild-card.js'),'export const targets={};');
  for(const name of ['arena-light','presentation-detail'])
    copyFileSync(new URL('../src/'+name+'.js',import.meta.url),join(src,name+'.js'));
  const {directLights}=await import(pathToFileURL(join(src,'arena-light.js')).href);
  const {Vector3,Color}=await import(pathToFileURL(join(lib,'index.js')).href);
  return (players,opts={})=>{
    const light=()=>({position:new Vector3(),color:new Color()});
    const key={...light(),target:light(),shadow:{mapSize:new Vector3(),camera:{updateProjectionMatrix(){}}}};
    const arena={venueId:'dome',quality:'cinematic',key,rim:light(),ambient:light(),
      renderer:{shadowMap:{enabled:true}},touchDisplay:{matches:false},minimizeMotion:{matches:false}};
    const m={version:39,tick:100,players,objects:[],...opts},fill=light();
    directLights(arena,m,{ring:true},fill,.4,.2);
    return {fill:{...fill.position},fillIntensity:fill.intensity,key:{...key.position},
      rim:{...arena.rim.position},rimIntensity:arena.rim.intensity,resolution:key.shadow.mapSize.x,
      half:key.shadow.camera.right,exposure:arena.renderer.toneMappingExposure};
  };
}
const pair=[{x:2,z:3},{x:4,z:5}];
test('occupied pair retains authored fill, exposure and shadow dimensions',async t=>{
  const draw=await fixture(t),result=draw(pair);
  assert.deepEqual(result.fill,{x:4.72,y:2.51,z:5.88});
  assert.equal(result.resolution,2048);assert.equal(result.half,10);assert.equal(result.exposure,1.06);
});
for(const [name,roster] of [['null',[pair[0],null,pair[1]]],['undefined',[pair[0],undefined,pair[1]]],['sparse',[pair[0],,pair[1]]]]){
  test(`${name} roster slot preserves the exact occupied-pair lighting`,async t=>{
    const draw=await fixture(t);assert.deepEqual(draw(roster),draw(pair));
  });
}
test('entirely vacant roster retains empty-roster fallback',async t=>{
  const draw=await fixture(t);assert.deepEqual(draw([null,undefined]),draw([]));
});
test('eliminated and nonfinite actors still contribute no fill',async t=>{
  const draw=await fixture(t);assert.deepEqual(draw([...pair,{x:99,z:99,eliminated:true},{x:Infinity,z:0}]),draw(pair));
});
