// tests/presentation-arena-light.test.js
// Exercise the real house-light host without requiring a WebGL context.
import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFileSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';

// These are explicit render-boundary fixtures, not Three or GPU measurements.
const three=`export class Vector3 {constructor(x=0,y=0,z=0){this.set(x,y,z);}set(x,y,z){Object.assign(this,{x,y,z});return this;}sub(v){return this.set(this.x-v.x,this.y-v.y,this.z-v.z);}length(){return Math.hypot(this.x,this.y,this.z);}normalize(){const n=this.length()||1;return this.set(this.x/n,this.y/n,this.z/n);}lerp(v,t){return this.set(this.x+(v.x-this.x)*t,this.y+(v.y-this.y)*t,this.z+(v.z-this.z)*t);}}
export class Color {copy(c){return this;}}
class Object3D {constructor(){this.position=new Vector3();this.scale={};this.quaternion={setFromUnitVectors(){}};}}
export class Group extends Object3D {children=[];add(...v){this.children.push(...v);}}
export class CylinderGeometry {translate(){}}
export class BufferGeometry {setAttribute(){}}
export class Float32BufferAttribute {constructor(){}}
export class ShaderMaterial {constructor(v){Object.assign(this,v);}}
export class PointsMaterial extends ShaderMaterial {}
export class Mesh extends Object3D {constructor(geometry,material){super();Object.assign(this,{geometry,material});}}
export class Points extends Mesh {}
export class PointLight extends Object3D {constructor(color,intensity){super();Object.assign(this,{color,intensity});}}
export const AdditiveBlending=2;`;
async function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'frwf-house-light-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const src=join(dir,'src'),lib=join(dir,'node_modules/three');mkdirSync(src);mkdirSync(lib,{recursive:true});
  writeFileSync(join(dir,'package.json'),'{"type":"module"}');writeFileSync(join(lib,'package.json'),'{"type":"module","exports":"./index.js"}');writeFileSync(join(lib,'index.js'),three);
  for(const name of ['house-light','crowd','crowd-life','crowd-personality','audience','phase-maturity','flight-response','aerial-response']){
    // Baseline comparisons predate the optional new crowd-life module.
    try{copyFileSync(new URL('../src/'+name+'.js',import.meta.url),join(src,name+'.js'));}catch(e){if(name!=='crowd-life'||e.code!=='ENOENT')throw e;}
  }
  writeFileSync(join(src,'arena-light.js'),'export function directLights(arena,m,venue,fill,heat,beat,wash){fill.position.set(0,2.51,1.88);fill.intensity=6.8+heat*2.55+beat*3.5;}');
  writeFileSync(join(src,'impact-presentation.js'),"export function selectImpactWash(events){return events.find(e=>e.type==='fixture-wash')?.wash??null;}");
  const {houseLight}=await import(pathToFileURL(join(src,'house-light.js')).href);
  const scene={add(g){this.group=g;}},draw=houseLight(scene),arena={quality:'high',renderer:{shadowMap:{enabled:true}},minimizeMotion:{matches:false},key:{color:{}},rim:{color:{}}};
  return {arena,draw,group:scene.group};
}
const player=(slot,x,z,guard=false)=>({slot,x,z,guard,outside:false,mode:'ready'});
const match=(players=[player(0,-.6,0,true),player(1,.6,0)],extra={})=>({version:39,tick:130,phase:'live',players,events:[],options:{seed:739,mode:'singles'},...extra});
const quiet=()=>match([player(0,-6,0),player(1,6,0)]);
function sample(f,m,tabletop=false){f.draw(f.arena,m,{x:4,z:4},tabletop);const [a,b,haze,fill,left,right]=f.group.children;return {visible:f.group.visible,count:f.group.children.length,fill:fill.intensity,position:{...fill.position},banks:[left.intensity,right.intensity],beams:[a.material.uniforms.glow.value,b.material.uniforms.glow.value]};}
test('existing practicals carry sustained tension without adding render objects',async t=>{const f=await fixture(t),idle=sample(f,quiet()),m=match(),before=structuredClone(m),tense=sample(f,m);assert.equal(tense.count,idle.count);assert.ok(tense.fill>idle.fill);assert.ok(tense.banks[0]>idle.banks[0]);assert.ok(tense.beams[0]>idle.beams[0]);assert.deepEqual(m,before);assert.deepEqual(sample(f,m),tense);});
test('motion reduction and legacy rules preserve the quiet lighting',async t=>{const f=await fixture(t),m=match();f.arena.minimizeMotion.matches=true;assert.deepEqual(sample(f,m),sample(f,quiet()));f.arena.minimizeMotion.matches=false;assert.deepEqual(sample(f,{...m,version:38}),sample(f,{...quiet(),version:38}));});
test('active resolved impact suppresses the added sustained fill',async t=>{const f=await fixture(t),events=[{type:'fixture-wash',t:130,n:1,wash:{amount:1}}];assert.deepEqual(sample(f,match(undefined,{events})),sample(f,{...quiet(),events}));});
test('performance and tabletop use the original visibility controls',async t=>{const f=await fixture(t),m=match();f.arena.quality='performance';assert.equal(sample(f,m).visible,false);f.arena.quality='high';assert.equal(sample(f,m,true).visible,false);});
