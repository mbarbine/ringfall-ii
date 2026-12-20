// tests/joint-bend.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {projectBend} from '../src/joint-bend.js';
const vec=(x=0,y=0,z=0)=>({x,y,z,set(x,y,z){Object.assign(this,{x,y,z});return this;}});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const length=v=>Math.hypot(v.x,v.y,v.z);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
test('parallel and antiparallel distal links retain a unit perpendicular anatomical plane',()=>{
  for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){
    if(!x&&!y&&!z)continue;
    const axis=vec(x,y,z),out=vec();
    for(const sign of [-1,1])for(const noise of [0,1e-8,1e-5]){
      const preferred=vec(sign*x+noise,sign*y,sign*z);
      assert.equal(projectBend(out,axis,preferred,vec(0,0,1)),true);
      close(length(out),1);close(dot(axis,out),0);
      for(const angle of [.035,.055,1.65,2.62,2.70]){
        const span=.31,n=length(axis);
        const tip=vec(span*(axis.x/n*Math.cos(angle)+out.x*Math.sin(angle)),span*(axis.y/n*Math.cos(angle)+out.y*Math.sin(angle)),span*(axis.z/n*Math.cos(angle)+out.z*Math.sin(angle)));
        close(length(tip),span);close(dot(tip,axis)/(n*span),Math.cos(angle));
      }
    }
  }
});
test('nondegenerate authored bend wins; collinear samples select the anatomical fallback',()=>{
  const out=vec(),axis=vec(0,1,0);
  assert.ok(projectBend(out,axis,vec(-1,1,0),vec(0,0,1)));close(out.x,-1);close(out.z,0);
  for(const noise of [-1e-5,0,1e-5]){
    assert.ok(projectBend(out,axis,vec(noise,1,0),vec(0,0,-1)));close(out.z,-1);close(out.x,0);
  }
  assert.ok(projectBend(out,axis,axis,axis));close(length(out),1);close(dot(out,axis),0);
});
test('invalid axes do not modify the output and invalid poles use a finite fallback',()=>{
  const out=vec(2,3,4);
  for(const axis of [vec(),vec(NaN,0,1),vec(0,Infinity,1)]){
    assert.equal(projectBend(out,axis,vec(1,0,0)),false);assert.deepEqual([out.x,out.y,out.z],[2,3,4]);
  }
  assert.ok(projectBend(out,vec(0,0,1),vec(NaN,0,0),vec(0,1,0)));close(out.y,1);
});
