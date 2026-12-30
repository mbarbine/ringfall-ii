// Trace only in this fixture. Runtime loops expose no counters or timing hooks.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";

function capture(){
  const hash=createHash("sha256"),counts={};
  function call(kind,...values){
    counts[kind]=(counts[kind]??0)+1;
    hash.update(kind).update(new Uint8Array(Float64Array.from(values).buffer));
  }
  return {call,finish:()=>({counts,digest:hash.digest("hex")})};
}
async function observed(name){
  const path=new URL("../src/cloth-"+name+".js",import.meta.url);
  let code=await readFile(path,"utf8");
  function insert(pattern,replacement){
    assert.equal(code.split(pattern).length,2);
    code=code.replace(pattern,replacement);
  }
  if(name==="sweep"){
    insert("import {Matrix4} from 'three';","import {Matrix4} from "+JSON.stringify(import.meta.resolve("three"))+";");
    insert("  const feature=movingFeatures(previous,proposal,accept);",
      "  const raw=movingFeatures(previous,proposal,accept),feature=(...v)=>{record('feature',...v);raw(...v);};");
    insert("    collisions++;","    record('swept',t,a,b,c,d,u,v,w,r,x,y,z);collisions++;");
    insert("export function volumeRoots(a,b,c,d,visit){",
      "export function volumeRoots(a,b,c,d,visit){const cb=visit;visit=t=>{record('root',t);cb(t);};");
  }else{
    insert("    push(a,move);push(b,move);push(c,move);",
      "    record('contact',iteration,a,b,c,d,e,f,nx,ny,nz,move);push(a,move);push(b,move);push(c,move);");
    insert("  function push(i,t){","  function push(i,t){record('write',i,t);");
  }
  return import("data:text/javascript;base64,"+Buffer.from("let record;export function trace(f){record=f;}\n"+code).toString("base64"));
}
function surfaces(side=10){
  const vertices=[],indices=[];
  for(let layer=0;layer<2;layer++)for(let y=0;y<=side;y++)for(let x=0;x<=side;x++){
    const i=vertices.length/3;
    vertices.push(.013*x+.0021*layer,.012*y+.0032*layer,(layer?-.009:.009)+.0004*((7*x+13*y)%17));
    if(x<side&&y<side)indices.push(i,i+1,i+side+1,i+1,i+side+2,i+side+1);
  }
  const world=Float32Array.from(vertices);
  const rep=Uint16Array.from({length:world.length/3},(_,i)=>i),inside=new Uint8Array(rep.length);
  return {mesh:{world,rest:world.slice(),inside,graph:{rep}},geometry:{index:{array:Uint32Array.from(indices)}}};
}
function sweepReport(module){
  const log=capture(),{mesh,geometry}=surfaces(),{world}=mesh;
  module.trace(log.call);
  const solve=module.sweepShell(mesh,geometry);
  const plan=solve.tree.terminals;
  assert.ok(plan&&plan.bytes+solve.tree.selfPrograms.stats.bytes<=1048576);
  assert.ok(plan.masks.some(x=>x));
  solve(1);
  for(let k=2;k<world.length;k+=3)world[k]*=-1;
  const hits=solve(2);
  assert.ok(hits>0);
  log.call("positions",...world);
  return log.finish();
}

function shellReport(module){
  const log=capture();
  module.trace(log.call);
  // Place crossing pairs across high, low, and neighbouring 32-bit blocks.
  // The surrounding faces stay still so the sparse verification runs.
  const positions=[],indices=[];
  const near=new Map([[31,0],[32,1],[63,2],[64,3],[255,4],[300,5]]);
  for(let i=0;i<384;i++){
    const n=near.get(i);
    const x=n===undefined ? .3+.055*(i%20) : .11*(n>>1);
    const y=n===undefined ? .055*Math.floor(i/20) : 0;
    const face=n===undefined?[0,0,0,.014,0,0,0,.015,0]:
      n%2?[0,-.024,-.067,0,.022,-.067,0,.012,.071]:
      [-.042,0,-.04,.041,0,-.04,0,0,.04];
    for(let k=0;k<9;k+=3)positions.push(x+face[k],y+face[k+1],face[k+2]);
    indices.push(3*i,3*i+1,3*i+2);
  }
  const world=Float32Array.from(positions),initial=world.slice(),rest=world.slice();
  const rep=Uint16Array.from({length:world.length/3},(_,i)=>i);
  for(const [i,n] of near)if(n%2)for(let k=9*i;k<9*i+9;k+=3)rest[k]+=.8;
  const solve=module.shellContacts({world,rest,inside:new Uint8Array(rep.length),graph:{rep}},
    {index:{array:Uint32Array.from(indices)}});
  for(const shift of [0,.003,-.01,0]){
    world.set(initial);
    for(let k=0;k<world.length;k+=3)world[k]+=shift;
    const corrections=solve(40);
    assert.ok(corrections>0);
    log.call("positions",corrections,...world);
  }
  return log.finish();
}

// Numeric trace digests from unmodified 7fbe7fbddd451755e7b25cbc37cc1234ecca2d02.
test("ordered cell blocks preserve every original impulse and Float32 output",async()=>{
  assert.deepEqual(shellReport(await observed("shell")),{
    counts:{contact:36,write:216,positions:4},
    digest:"b42bb7eac83e31af576b1e702b624877ba20bf93fcca46e3d95fd9bd15c2402e"
  });
});
test("terminal weld masks preserve oriented features, roots, impulses and corrected coordinates",async()=>{
  assert.deepEqual(sweepReport(await observed("sweep")),{
    counts:{feature:34350,root:11713,swept:3324,positions:1},
    digest:"1d1167b3264190aa25fc74daa6578b0c80605a9fd36b2490c04fd6a4f7c8bbc7"
  });
});
