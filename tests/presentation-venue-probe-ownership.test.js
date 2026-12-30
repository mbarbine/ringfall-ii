// tests/presentation-venue-probe-ownership.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// Run the real probe lifecycle with deterministic PMREM and radiance fixtures.
// No Three renderer, GPU timing or rendered-pixel evidence is implied.
const probeURL=new URL('../src/venue-probe.js',import.meta.url).href;
const fixtureURL=source=>'data:text/javascript,'+encodeURIComponent(source);
const threeURL=fixtureURL(`export const RGBAFormat=1, FloatType=2, EquirectangularReflectionMapping=3, LinearSRGBColorSpace=4, NearestFilter=5, HalfFloatType=6;
export const DataUtils={toHalfFloat:()=>0};
export const counts={generated:0,disposed:0};
export class DataTexture {constructor(data,width,height,format,type){this.data=data;this.type=type;}dispose(){}}
export class PMREMGenerator {fromEquirectangular(source){counts.source=source;counts.generated++;return {texture:{probe:counts.generated},dispose(){counts.disposed++;}};}dispose(){}}`);
const radianceURL=fixtureURL(`export function venueRadiance(id){return {data:new Float32Array(4),width:1,height:1,intensity:id==='b'?0.8:0.6};}`);
const {counts}=await import(threeURL);
const hook=registerHooks({resolve(specifier,context,nextResolve){
  if(context.parentURL===probeURL){
    if(specifier==='three')return {url:threeURL,shortCircuit:true};
    if(specifier==='./venue-radiance.js')return {url:radianceURL,shortCircuit:true};
  }
  return nextResolve(specifier,context);
}});
let venueProbe;
try { ({venueProbe}=await import(probeURL)); } finally { hook.deregister(); }
for(const native of [false,true]){
const backend=native?'WebGPU':'WebGL';
const setup=()=>{
  const scene={environment:null,environmentIntensity:1};
  const renderer=native?{backend:{isWebGPUBackend:true}}:{extensions:{has:()=>true}};
  const update=venueProbe(renderer,scene);
  return {scene,update};
};
test(backend+': missing initial venue uses and reuses default radiance',()=>{
  const {scene,update}=setup();const before=counts.generated,disposed=counts.disposed;
  update(null,true);const texture=scene.environment;
  assert.ok(texture);assert.equal(scene.environmentIntensity,.6);
  assert.equal(counts.source.type,native?6:2);
  assert.ok(counts.source.data instanceof (native?Uint16Array:Float32Array));
  update(null,true);assert.equal(scene.environment,texture);
  update(null,false);assert.equal(scene.environment,null);assert.equal(scene.environmentIntensity,1);
  update(null,true);assert.equal(scene.environment,texture);assert.equal(counts.generated,before+1);
  update('b',true);assert.notEqual(scene.environment,texture);assert.equal(scene.environmentIntensity,.8);
  assert.equal(counts.generated,before+2);assert.equal(counts.disposed,disposed+1);
  update.dispose();assert.equal(scene.environment,null);assert.equal(scene.environmentIntensity,1);
});
test(backend+': normal detach and re-enable reuse the existing probe',()=>{
  const {scene,update}=setup();const before=counts.generated;
  update('a',true);const texture=scene.environment;
  assert.equal(scene.environmentIntensity,.6);
  assert.equal(counts.source.type,native?6:2);
  assert.ok(counts.source.data instanceof (native?Uint16Array:Float32Array));
  update('a',false);assert.equal(scene.environment,null);assert.equal(scene.environmentIntensity,1);
  update('a',true);assert.equal(scene.environment,texture);assert.equal(counts.generated,before+1);
  update.dispose();assert.equal(scene.environment,null);
});
test(backend+': external environment remains untouched while it owns the scene',()=>{
  const {scene,update}=setup();update('a',true);
  const external={};scene.environment=external;scene.environmentIntensity=.9;
  update('b',true);assert.equal(scene.environment,external);assert.equal(scene.environmentIntensity,.9);
  update.dispose();assert.equal(scene.environment,external);assert.equal(scene.environmentIntensity,.9);
});
test(backend+': same-venue probe reacquires after external owner leaves without rebuilding',()=>{
  const {scene,update}=setup();const before=counts.generated;
  update('a',true);const texture=scene.environment;
  scene.environment={};scene.environmentIntensity=.9;update('a',true);
  scene.environment=null;scene.environmentIntensity=.75;update('a',true);
  assert.equal(scene.environment,texture);assert.equal(scene.environmentIntensity,.6);assert.equal(counts.generated,before+1);
  update('a',false);assert.equal(scene.environment,null);assert.equal(scene.environmentIntensity,.75);update.dispose();
});
test(backend+': direct external clear reacquires and restores latest intensity',()=>{
  const {scene,update}=setup();update('a',true);const texture=scene.environment;
  scene.environment=null;scene.environmentIntensity=.83;update('a',true);
  assert.equal(scene.environment,texture);update.dispose();assert.equal(scene.environment,null);assert.equal(scene.environmentIntensity,.83);
});
test(backend+': venue change after external release replaces the target exactly once',()=>{
  const {scene,update}=setup();const before=counts.generated,disposed=counts.disposed;
  update('a',true);const texture=scene.environment;
  scene.environment={};update('a',true);scene.environment=null;scene.environmentIntensity=.7;
  update('b',true);assert.notEqual(scene.environment,texture);assert.equal(scene.environmentIntensity,.8);
  assert.equal(counts.generated,before+2);assert.equal(counts.disposed,disposed+1);
  update.dispose();assert.equal(scene.environmentIntensity,.7);
});
}
