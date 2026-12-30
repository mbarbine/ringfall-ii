// tests/presentation-contact-light-near-plane.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// Exact production module; deterministic vector and material collaborators.
// These checks establish geometric placement, not rendered pixels or GPU timing.
const moduleURL=new URL('../src/contact-light.js',import.meta.url).href;
const fixture='data:text/javascript,'+encodeURIComponent(`
export const SRGBColorSpace='srgb',LinearFilter=1,AdditiveBlending=2;
export class Vector3 {
  constructor(x=0,y=0,z=0){this.set(x,y,z);}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}
  copy(v){return this.set(v.x,v.y,v.z);}
  subVectors(a,b){return this.set(a.x-b.x,a.y-b.y,a.z-b.z);}
  length(){return Math.hypot(this.x,this.y,this.z);}
  divideScalar(n){return this.set(this.x/n,this.y/n,this.z/n);}
  negate(){return this.set(-this.x,-this.y,-this.z);}
  dot(v){return this.x*v.x+this.y*v.y+this.z*v.z;}
  addScaledVector(v,n){return this.set(this.x+v.x*n,this.y+v.y*n,this.z+v.z*n);}
}
export class DataTexture {constructor(data,width,height){this.image={data,width,height};}}
export class SpriteMaterial {constructor(options){Object.assign(this,options);}}
export class Sprite {constructor(material){this.material=material;this.position=new Vector3();this.scale=new Vector3();this.updates=0;}updateWorldMatrix(){this.updates++;}}
`);
const hook=registerHooks({resolve(specifier,context,nextResolve){
  if(context.parentURL===moduleURL&&specifier==='three')return {url:fixture,shortCircuit:true};
  return nextResolve(specifier,context);
}});
let ContactLight;
try {({ContactLight}=await import(moduleURL));} finally {hook.deregister();}
const {Vector3}=await import(fixture);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,`${a} != ${b}`);
const camera=(orthographic=false,eye=new Vector3(),forward=new Vector3(0,0,-1))=>({
  isOrthographicCamera:orthographic,near:.05,
  getWorldPosition:v=>v.copy(eye),getWorldDirection:v=>v.copy(forward),
});
const render=(light,cam)=>{light.sprite.onBeforeRender(null,null,cam);return light.sprite.position;};
const create=(origin,occlude=true)=>{const light=new ContactLight({add(){}});light.draw(origin,{outcome:'hit'},.01,true,null,occlude);return light;};

test('off-axis perspective cue keeps three quarters of near-plane clearance and its projected centre',()=>{
  const origin=new Vector3(.027,0,-.051),light=create(origin),p=render(light,camera());
  // Within the shipped 34-degree vertical FOV at 16:9.
  assert.ok(origin.x/-origin.z<Math.tan(17*Math.PI/180)*16/9);
  assert.ok(-p.z>.05,'cue centre crossed the near plane');
  close(-p.z,.05075);close(p.x/-p.z,origin.x/-origin.z);
});
test('off-axis orthographic cue cannot be lifted into the near plane',()=>{
  const origin=new Vector3(2,1,-.051),p=render(create(origin),camera(true));
  assert.ok(-p.z>.05,'cue centre crossed the near plane');close(-p.z,.05075);
  close(p.x,origin.x);close(p.y,origin.y);
});
test('on-axis close and ordinary far views preserve prior bias',()=>{
  close(render(create(new Vector3(0,0,-.1)),camera()).z,-.0875);
  close(render(create(new Vector3(0,0,-2)),camera()).z,-1.85);
  close(render(create(new Vector3(0,0,-2)),camera(true)).z,-1.85);
});
test('repeated passes use the original anchor and each eye direction',()=>{
  const origin=new Vector3(.027,0,-.051),light=create(origin),cam=camera();
  const first=render(light,cam).z;close(render(light,cam).z,first);
  const side=camera(false,new Vector3(1,0,-.051),new Vector3(-1,0,0));
  const p=render(light,side);close(p.x,.177);close(p.z,origin.z);close(light.anchor.x,origin.x);
});
test('unoccluded cue retains exact world anchor and avoids matrix updates',()=>{
  const origin=new Vector3(.027,0,-.051),light=create(origin,false),p=render(light,camera());
  close(p.x,origin.x);close(p.z,origin.z);assert.equal(light.sprite.updates,0);
});
test('already clipped and behind-eye anchors are not moved nearer',()=>{
  for(const origin of [new Vector3(2,0,-.04),new Vector3(2,0,.01)]){
    for(const cam of [camera(),camera(true)]){const p=render(create(origin),cam);close(p.x,origin.x);close(p.z,origin.z);}
  }
});
