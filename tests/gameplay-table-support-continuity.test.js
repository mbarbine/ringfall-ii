// tests/gameplay-table-support-continuity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {boardHeight,splitTop,tableSize} from '../src/table.js';

// Minimal scene-graph observer: capture the actual renderer's transformations
// without a browser or Three.js. Transform local points in its YXZ convention.
function scene(x,y,z){
 const group={children:[],add(mesh){this.children.push(mesh);}};
 const clone=()=>({visible:true,scale:{x:1},rotation:{set(x,y,z,order){Object.assign(this,{x,y,z,order});}},
  position:{set(x,y,z){Object.assign(this,{x,y,z});}},matrix:{set(...elements){this.elements=elements;}},traverse(){}});
 return {group,fold:splitTop({position:{x,y,z},clone},group)};
}
function topPoint(leaf,u,v){
 const x=u*leaf.scale.x,y=tableSize.height,z=v;
 const c=Math.cos(leaf.rotation.z),s=Math.sin(leaf.rotation.z),a=Math.cos(leaf.rotation.y),b=Math.sin(leaf.rotation.y);
 const rx=x*c-y*s,ry=x*s+y*c;
 return {x:leaf.position.x+rx*a+z*b,y:leaf.position.y+ry,z:leaf.position.z-rx*b+z*a};
}

test('late settling support follows actual moving and rebounding board surfaces',()=>{
 const record=Object.freeze({x:1.3,z:-2,broken:true});
 for(const floor of [0,-.67]){
  const {group,fold}=scene(record.x,floor,record.z);
  for(let n=290;n<=340;n++){
   const age=n/1000;fold(true,age);
   for(const leaf of group.children.slice(1))for(const u of [-.72,0,.72])for(const v of [-.30,0,.30]){
    const p=topPoint(leaf,u,v);
    assert.ok(Math.abs(boardHeight(record,p.x,p.z,age)-(p.y-floor))<1e-9,`surface mismatch at ${age}s`);
   }
  }
 }
});

test('support fades in continuously after the fracture and is fixed after settling',()=>{
 const record={x:0,z:0,broken:true};
 const {group,fold}=scene(0,0,0);
 for(const age of [0,.18,.219999,.22])assert.equal(boardHeight(record,.85,.13,age),0);
 let last=0;
 for(let n=220;n<=340;n++){
  const age=n/1000;fold(true,age);
  const p=topPoint(group.children[2],0,0),h=boardHeight(record,p.x,p.z,age);
  assert.ok(h>=0&&h<=p.y+1e-9);
  assert.ok(Math.abs(h-last)<.004,`discontinuous support at ${age}s`);last=h;
 }
 fold(true,1.2);
 for(const leaf of group.children.slice(1)){
  for(const age of [.34,1.2,10,100]){
   const p=topPoint(leaf,0,0);assert.equal(boardHeight(record,p.x,p.z,age),.085);
   const outside=topPoint(leaf,0,.46);assert.equal(boardHeight(record,outside.x,outside.z,age),0);
  }
 }
 assert.equal(boardHeight(record,0,0,1.2),0);
 assert.equal(boardHeight({...record,broken:false},.85,.13,1.2),0);
});

test('invalid samples never contaminate IK; seek order cannot change results',()=>{
 const record=Object.freeze({x:0,z:0,broken:true});
 for(const bad of [NaN,Infinity,-Infinity,undefined]){
  assert.equal(boardHeight(record,bad,0,.3),0);assert.equal(boardHeight(record,0,bad,.3),0);
  assert.equal(boardHeight(record,0,0,bad),0);assert.equal(boardHeight({...record,x:bad},.8,0,.3),0);
 }
 const times=[.22,.25,.29,.31,.34,.9,8];
 const forward=times.map(t=>boardHeight(record,.83,.12,t));
 assert.deepEqual(forward,[...times].reverse().map(t=>boardHeight(record,.83,.12,t)).reverse());
});
