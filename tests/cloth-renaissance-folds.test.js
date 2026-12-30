import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const source=await readFile(new URL("../src/cloth-folds.js",import.meta.url),"utf8");
async function observed(full){
 const guard="if(directions&next[i+1])break;";
 const write="function shift(i,w,x,y,z){";
 assert(source.includes(guard)&&source.includes(write));
 const code=source.replace(guard,full?"":"if(directions&next[i+1]){trace.skips++;break;}")
  .replace(write,write+"trace.writes.push([i,w,x,y,z]);")+
  "\nexport {outward};export const trace={skips:0,writes:[]};";
 return import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
}

test("a shared direction always means an outward-facing vertex on the same layer",async()=>{
 const {outward}=await observed(false);
 const vectors=[];
 for(const x of [-1,-.99,-.04,-0,0,.04,.99,1])for(const y of [-1,-.04,0,.04,1])
  for(const z of [-1,-.04,0,.04,1])vectors.push([x,y,z]);
 for(const [x,y,z] of vectors){
  const mask=outward(x,y,z,1);
  assert.notEqual(mask,0);
  for(const [i,j,k] of vectors){
   assert.equal(mask&outward(i,j,k,0),0);
   if(mask&outward(i,j,k,1))assert(x*i+y*j+z*k>=0);
  }
 }
 for(const bad of [Infinity,-Infinity,NaN])assert.equal(outward(bad,1,1,1),0);
});

function panels(module){
 const points=[],rest=[],top=[],indices=[],inside=[],rep=[];
 // Pack several overlapping layers into a single spatial cell. Two
 // opposing folds lie among aligned normals on the shirt and waistband.
 // A distant copy also hashes into the same bin (37 cells over, one down).
 for(const [offsetX,offsetY] of [[0,0],[37/30,-1/30]]){
  for(const [span,height,upper,reverse,lining] of [
   [8,16,1,0,0],[4,15,1,1,0],[3,18,0,0,0],[1,16,1,0,1],
   [2,14,1,1,0],[1,17,1,0,0],[2,17,1,0,0],[4,20,1,0,0]
  ]){
   const first=top.length;
   for(const [x,y] of [[-span,-span],[span,-span],[0,span]]){
    points.push(offsetX+(16+x)/1024,offsetY+(16+y)/1024,height/1024);
    rest.push(first*.04+x/1024,y/1024,height/1024);
    top.push(upper);inside.push(lining);rep.push(rep.length);
   }
   indices.push(first,first+(reverse?2:1),first+(reverse?1:2));
  }
 }
 const world=Float32Array.from(points);
 const mesh={count:top.length,h:1.8,world,rest:Float32Array.from(rest),
  inside:Uint8Array.from(inside),graph:{rep:Uint16Array.from(rep)}};
 const geometry={index:{array:Uint16Array.from(indices)},attributes:{clothPattern:{getW:i=>top[i]?1:-1}}};
 const solve=module.foldConstraints(mesh,geometry),results=[];
 for(const step of [0,.004,-.001,.02,0]){
  world.set(points);
  for(let i=0;i<world.length;i+=3){
   world[i]+=step;
   world[i+2]+=(i%7-3)*step*.12;
  }
  module.trace.writes.length=0;
  const hits=solve();
  results.push({hits,world:world.slice(),writes:module.trace.writes.slice()});
 }
 return results;
}

test("cell shortcuts retain every ordered fold write through mixed panels, hash collisions and re-seeks",async()=>{
 const full=await observed(true),filtered=await observed(false);
 const reference=panels(full),result=panels(filtered);
 assert(reference[0].hits>0);
 assert.equal(reference[0].writes.length,4*reference[0].hits);
 assert.deepEqual(result,reference);
 assert(filtered.trace.skips>0);
});
