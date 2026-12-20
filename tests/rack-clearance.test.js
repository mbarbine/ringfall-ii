// tests/rack-clearance.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {rackClearance} from '../src/rack-clearance.js';
const v=(x=0,y=0,z=0)=>({x,y,z,set(x,y,z){Object.assign(this,{x,y,z});return this;},multiplyScalar(s){return this.set(this.x*s,this.y*s,this.z*s);}});
const len=a=>Math.hypot(a.x,a.y,a.z);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10);
test('centered torso receives a finite mirrored lateral clearance offset',()=>{
 for(const spine of [v(0,1,0),v(0,0,1),v(1,1,0),v(1,0,1)])for(const side of [-1,1])for(const weight of [.05,.1,.25,1]){
  const out=v(),preferred=v(side,0,0);
  assert.equal(rackClearance(out,v(),spine,preferred,.376,weight),true);
  near(dot(out,spine),0);assert.ok(len(out)>0&&len(out)<=.376+1e-12);
  assert.ok(dot(out,preferred)>0);
 }
});
test('normal nonzero clearance retains the exact prior correction envelope',()=>{
 for(const length of [.001,.08,.2,.34])for(const weight of [0,.05,.1,.25,1])for(const guard of [0,.315]){
  const out=v(),w=Math.min(1,weight*4),expected=Math.max(guard-length,(.376-length)*w*w*(3-2*w));
  assert.equal(rackClearance(out,v(0,0,length),v(0,1,0),v(1,0,0),.376,weight,guard),expected>0);
  near(out.z,Math.max(0,expected));near(out.x,0);near(out.y,0);
 }
});
test('no weight or overlap leaves the pose unchanged unless the existing acquisition guard requires clearance',()=>{
 const out=v();assert.equal(rackClearance(out,v(),v(0,1,0),v(1,0,0),.376,0),false);
 assert.equal(rackClearance(out,v(0,0,.5),v(0,1,0),v(1,0,0),.376,1),false);
 assert.equal(rackClearance(out,v(),v(0,1,0),v(-1,0,0),.376,0,.315),true);near(out.x,-.315);
 assert.equal(rackClearance(out,v(),v(),v(1,0,0),.376,1),true);near(out.x,.376);
});
