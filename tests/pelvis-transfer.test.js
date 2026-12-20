// tests/pelvis-transfer.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../src/contact.js',import.meta.url),'utf8');
const extract=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\n}',start)+2;assert.ok(start>=0&&end>start);return source.slice(start,end);};
class Vec {
  constructor(x=0,y=0,z=0){Object.assign(this,{x,y,z});}
  copy(v){Object.assign(this,{x:v.x,y:v.y,z:v.z});return this;}
  subVectors(a,b){return this.copy({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});}
  length(){return Math.hypot(this.x,this.y,this.z);}
  lengthSq(){return this.length()**2;}
  setLength(n){const k=this.length()?n/this.length():0;return this.copy({x:this.x*k,y:this.y*k,z:this.z*k});}
  applyQuaternion(){return this;}
  add(v){return this.copy({x:this.x+v.x,y:this.y+v.y,z:this.z+v.z});}
}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const root={getWorldQuaternion:q=>q};
function shift(rules,knee,target){
  const moves=[];
  const actor={rules,planted:true,transition:{action:'test'},root};
  const chain={first:.5,second:.5,upper:{getWorldPosition:out=>out.copy(new Vec())}};
  runInNewContext(extract('shiftWeight')+'\nshiftWeight(actor,contact,chain,target,knee,1);',{actor,contact:{leg:{}},chain,target,knee,hip:new Vec(),transfer:new Vec(),rootQ:{},inverse:{copy(){return this;},invert(){return this;}},clamp,moveBase:(a,v)=>moves.push(new Vec(v.x,v.y,v.z))});
  assert.equal(moves.length,1);
  return moves[0];
}
test('current elbow support transfer uses the upper-arm span, never steps backwards to reach forward',()=>{
  for(const side of [-1,1])for(const y of [.32,.36,.4,.44]){
    const x=side*Math.sqrt(.56**2-y*y),v=shift(39,true,new Vec(x,y,0));
    assert.ok(v.x*side>0);assert.equal(v.y,0);assert.ok(v.length()<=.375);
  }
});
test('ordinary full-arm reach and archived elbow projection retain their existing behavior',()=>{
  const full=shift(39,false,new Vec(.96,.4,0));
  assert.ok(full.x>0&&full.x<.375);assert.equal(full.y,0);
  assert.ok(shift(38,true,new Vec(.4,.4,0)).x<0);
});
test('pelvis refit keeps each planted boot pitch without replanting free limbs',()=>{
  for(const rules of [38,39]){
    const a={phase:.3,leg:{},roll:.31},b={phase:.6,leg:{},roll:-.18},free={phase:null,leg:{},roll:.8};
    const actor={rules,planted:true,transition:{tick:10,action:'test',age:3},root,pivot:{position:new Vec(),updateWorldMatrix(){}},contacts:[a,b,free]};
    const calls=[];let grounded=0;
    runInNewContext(extract('moveBase')+'\nmoveBase(actor,new Vector3(.05,0,0));',{actor,Vector3:Vec,rootQ:{},groundPelvis:()=>grounded++,plantBoot:(foot,q,roll=0)=>calls.push([foot,roll])});
    assert.equal(grounded,1);assert.equal(calls.length,2);assert.equal(calls[0][0],a);assert.equal(calls[1][0],b);
    assert.deepEqual(calls.map(c=>c[1]),rules>=39?[.31,-.18]:[0,0]);
    assert.equal(actor.pivot.position.x,.05);
  }
});
