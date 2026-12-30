import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

// Observe the two private helpers without adding a runtime test interface.
const source=await readFile(new URL("../src/cloth-contact.js",import.meta.url),"utf8");
const helpers=source.slice(source.indexOf("function relax("),source.indexOf("function project("));
const {relax,closest}=await import("data:text/javascript;base64,"+
 Buffer.from(helpers+"\nexport {relax,closest};").toString("base64"));

function scalar(mesh,passes,free){
 const {row,list,active,blend}=mesh.graph;
 for(let pass=0;pass<passes;pass++){
  const previous=mesh.world.slice();
  for(const i of active){
   const w=free?Math.max(.65,blend[i]):blend[i];
   for(let c=0;c<3;c++){
    let sum=0;
    for(let j=row[i];j<row[i+1];j++)sum+=previous[list[j]+c];
    const x=previous[3*i+c];
    mesh.world[3*i+c]=x+w*(sum/(row[i+1]-row[i])-x);
   }
  }
 }
}

test("panel smoothing preserves per-coordinate sums at seams and regular interiors",()=>{
 const points=[],row=[0],list=[],active=[],blend=[];
 const values=[-0,-0,-0,1e20,.125,-1e20,-.25,1e-7,-3,7.75,1,2,0];
 for(let i=0;i<values.length;i++){
  points.push(values[i],i%3?0:-0,values[values.length-i-1]);
  blend.push(i/16);
  // Connected neighbours are always active. Vertex zero is a lining copy.
  for(let j=0;j<i;j++)list.push(3*(1+(i+5*j)%(values.length-1)));
  row.push(list.length);
  if(i)active.push(i);
 }
 const world=Float32Array.from(points);
 const graph={active:Uint16Array.from(active),list:Uint16Array.from(list),
  row:Uint32Array.from(row),blend:Float32Array.from(blend),tmp:world.slice().fill(NaN)};
 for(const free of [false,true])for(const passes of [0,1,2,3,4,5,9,26]){
  const sample={world:world.slice(),graph},reference={world:world.slice(),graph};
  scalar(reference,passes,free);
  relax(sample,passes,free);
  assert.deepEqual(sample.world,reference.world,"free="+free+" passes="+passes);
 }
});

test("the first equal support wins across adjacent planes and odd-sized banks",()=>{
 for(let n=1;n<=21;n++){
  const group=Array.from({length:n},(_,index)=>({index}));
  group.planes=new Float64Array(4*n);
  for(let first=0;first<n;first++){
   for(let i=0;i<n;i++){
    // Values depend on all three coordinates. Every plane from first
    // onward ties for the highest score, including the odd final plane.
    group.planes.set([.5,-.25,.75,i<first?1:-1],i*4);
   }
   assert.equal(closest(group,2,.5,-.75),group[first]);
   group.planes[first*4]=NaN;
   assert.equal(closest(group,2,.5,-.75),group[first+1]??group[0]);
  }
 }
});
