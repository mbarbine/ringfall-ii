// tests/segment-triangle-distance.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Euler,Matrix4,Triangle,Vector3} from 'three';
import {segmentProbe,segmentTriangleDistance} from '../tools/segment-triangle-distance.mjs';

const point=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const face=new Triangle(point(),point(1,0,0),point(0,1,0));
const cases=[
 {name:'interior plane crossing',a:point(.25,.25,-1),b:point(.25,.25,1),triangle:face,want:0},
 {name:'parallel separation above the face',a:point(.1,.1,2),b:point(.4,.1,2),triangle:face,want:2},
 {name:'interior edge minimum between sampled endpoints',a:point(.5,-.2,-1),b:point(.5,-.2,1),triangle:face,want:.2},
 {name:'endpoint over the face',a:point(.25,.25,1),b:point(.25,.25,2),triangle:face,want:1},
 {name:'finite segment excludes a closer supporting-line point',a:point(2,0,1),b:point(3,0,1),triangle:face,want:Math.SQRT2},
 {name:'coplanar crossing with both endpoints outside',a:point(-1,.25,0),b:point(1,.25,0),triangle:face,want:0},
 {name:'zero-length segment',a:point(.25,.25,1),b:point(.25,.25,1),triangle:face,want:1},
 {name:'collinear triangle',a:point(.5,2,-1),b:point(.5,2,1),triangle:new Triangle(point(),point(1,0,0),point(.5,0,0)),want:2},
 {name:'point triangle',a:point(.5,2,-1),b:point(.5,2,1),triangle:new Triangle(point(.5),point(.5),point(.5)),want:2},
];

for(const entry of cases)test('segment/triangle distance: '+entry.name,()=>{
 const {a,b,triangle,want}=entry,original=[a,b,triangle.a,triangle.b,triangle.c].map(p=>p.toArray());
 for(const [start,end,tri] of [[a,b,triangle],[b,a,triangle],
  [a,b,new Triangle(triangle.c,triangle.b,triangle.a)]]){
  const result=segmentTriangleDistance(start,end,tri);
  assert.ok(Math.abs(result.distance-want)<1e-11,JSON.stringify({actual:result.distance,want}));
  assert.ok(Math.abs(result.first.distanceTo(result.second)-result.distance)<1e-11);
 }
 assert.deepEqual([a,b,triangle.a,triangle.b,triangle.c].map(p=>p.toArray()),original);
 const transform=new Matrix4().makeRotationFromEuler(new Euler(.43,-.71,.22));transform.setPosition(4,-3,2);
 const turned=new Triangle(...[triangle.a,triangle.b,triangle.c].map(p=>p.clone().applyMatrix4(transform)));
 const result=segmentTriangleDistance(a.clone().applyMatrix4(transform),b.clone().applyMatrix4(transform),turned);
 assert.ok(Math.abs(result.distance-want)<1e-10,'A rigid world transform must preserve the distance');
});

test('segment/triangle witnesses are feasible and no worse than a dense independent point sample',()=>{
 let seed=17;
 const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/2**32*4-2;};
 for(let n=0;n<50;n++){
  const a=point(random(),random(),random()),b=point(random(),random(),random());
  const triangle=new Triangle(point(random(),random(),random()),point(random(),random(),random()),point(random(),random(),random()));
  const result=segmentTriangleDistance(a,b,triangle),line=b.clone().sub(a);
  const t=line.lengthSq()?result.first.clone().sub(a).dot(line)/line.lengthSq():0;
  assert.ok(t>=-1e-10&&t<=1+1e-10,'First witness lies on the finite segment');
  assert.ok(a.clone().addScaledVector(line,t).distanceTo(result.first)<1e-9);
  assert.ok(triangle.closestPointToPoint(result.second,point()).distanceTo(result.second)<1e-9,'Second witness lies on the triangle');
  for(let k=0;k<=100;k++){
   const sample=a.clone().lerp(b,k/100),distance=sample.distanceTo(triangle.closestPointToPoint(sample,point()));
   assert.ok(result.distance<=distance+1e-9,'Point sampling can only overestimate the continuous minimum');
  }
 }
});

test('independent surface probes retain their own closest pair through repeated degenerate and interior queries',()=>{
 const probe=segmentProbe(),second=segmentProbe();
 const anchor=second(point(0,0,1),point(0,0,2),face);
 const snapshot=structuredClone(anchor);
 const saved=[];
 for(const {a,b,triangle} of [...cases,...cases.slice().reverse()]){
  const individual=segmentTriangleDistance(a,b,triangle);
  saved.push({individual,copy:structuredClone(individual)});
  const result=probe(a,b,triangle);
  assert.deepEqual(result,individual);
  assert.notEqual(result.first,result.second);
  assert.notEqual(result.first,individual.first);
  assert.notEqual(result.second,individual.second);
  assert.deepEqual(structuredClone(anchor),snapshot);
 }
 for(const {individual,copy} of saved)assert.deepEqual(structuredClone(individual),copy);
});
