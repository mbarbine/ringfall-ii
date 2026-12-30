import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";

// Instrument a private copy. No tracing or benchmark switches in the solver.
const raw=await readFile(new URL("../src/cloth-sweep.js",import.meta.url),"utf8");
async function observed(full){
 let code=raw;
 function once(pattern,replacement){
  assert.equal(code.split(pattern).length,2,pattern);
  code=code.replace(pattern,replacement);
 }
 once("from 'three';","from "+JSON.stringify(import.meta.resolve("three"))+";");
 if(full)once("const changed=!paired&&plan","const changed=false&&plan");
 once("    if(!(changed[i]|changed[j]))return;",
  "    if(!(changed[i]|changed[j])){stats.skipped++;return;}");
 once("  function visit(i,j){","  function visit(i,j){stats.visits++;");
 once("    collisions++;","    stats.contacts.push([t,a,b,c,d,u,v,w,r,x,y,z]);collisions++;");
 once("      if(!collisions)break;",
  "      stats.passes.push([pass,collisions,boxes.slice(),world.slice()]);if(!collisions)break;");
 code+="\nexport {separatedFeatures};export const stats={contacts:[],passes:[],visits:0,skipped:0};";
 return import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
}

// Each independent reference test uses the extrema at the two endpoints.
// Corner numbers are deliberately independent of the solver's coordinate offsets.
const features=[];
for(let i=0;i<3;i++){
 features.push([[i],[3,4,5]],[[0,1,2],[3+i]]);
 for(let j=0;j<3;j++)features.push([[i,(i+1)%3],[3+j,3+(j+1)%3]]);
}
function separated(p,q,left,right){
 for(let k=0;k<3;k++){
  const below=(data,a,b)=>Math.max(...a.map(i=>data[3*i+k]))<Math.min(...b.map(i=>data[3*i+k]));
  if(below(p,left,right)&&below(q,left,right)||below(p,right,left)&&below(q,right,left))return true;
 }
 return false;
}
test("all fifteen feature predicates reproduce endpoint extrema including ties and changing directions",async()=>{
 const {separatedFeatures}=await observed(false);
 const p=new Float64Array(18),q=p.slice();
 function check(){
  const mask=separatedFeatures(p,q,0,3,6,9,12,15);
  for(const [i,[left,right]] of features.entries()){
   assert.equal(!!(mask>>>(i*2)&3),separated(p,q,left,right),"feature "+i);
  }
 }
 // Exhaust every binary ordering of the six corners at both endpoints.
 for(let bits=0;bits<4096;bits++){
  for(let i=0;i<6;i++){
   p[3*i]=(bits>>i)&1;
   q[3*i]=(bits>>(i+6))&1;
  }
  check();
 }
 let state=34;
 const sample=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)>>>20)-2048;
 for(let n=0;n<512;n++){
  for(let i=0;i<18;i++){p[i]=sample()/1024;q[i]=sample()/1024;}
  p[n%18]=-0;q[n%18]=0;
  if(n%19===0)q[(n+3)%18]=NaN;
  check();
 }
});

function replay(module){
 const points=[];
 for(let i=0;i<128;i++){
  const x=(i%16)*.21,z=(i>>4)*.22;
  // Two disconnected panels per patch. Only selected patches cross.
  points.push(x-.06,-.011,z-.06,x+.06,-.011,z-.06,x,-.011,z+.06,
   x-.02,.011,z-.02,x+.02,.011,z-.02,x,.011,z+.02);
 }
 const world=Float32Array.from(points),rest=world.slice();
 const index=Uint32Array.from({length:world.length/3},(_,i)=>i),rep=index.slice();
 // A hit on a distant seam copy must also update its remote ancestor boxes.
 rep[6*113+3]=3;
 const mesh={world,rest,inside:new Uint8Array(rep.length),graph:{rep}};
 const sweep=module.sweepShell(mesh,{index:{array:index}}),frames=[];
 sweep(8,true);
 for(const [tick,active] of [[9,[0]],[9,[57,66]],[9,[]],[9,[0,8]],[10,[]],[11,[100]],[22,[]],[23,[127]]]){
  world.set(rest);
  for(const i of active)for(let k=18*i+1;k<18*i+18;k+=3)world[k]*=-1;
  const count=sweep(tick);
  frames.push([tick,count,world.slice(),sweep.last.slice(),sweep.from.slice(),sweep.prior]);
 }
 return {frames,passes:module.stats.passes,contacts:module.stats.contacts};
}
test("sparse retries preserve every impulse, pass and refitted box across distant welds and repeated seeks",async()=>{
 const full=await observed(true),sparse=await observed(false);
 const expected=replay(full),actual=replay(sparse);
 assert(expected.contacts.length>0);
 assert(expected.passes.some(([pass])=>pass>0));
 assert.deepEqual(actual,expected);
 assert(sparse.stats.skipped>0);
 assert(sparse.stats.visits<full.stats.visits);
});
