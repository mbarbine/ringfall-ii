import test from "node:test";
import assert from "node:assert/strict";
import {assertGraphicsIsolation} from "../tools/renaissance/graphics-entry.mjs";

const file=name=>"assets/"+name+"-ABCDEF12.js";
const page=name=>({type:"asset",source:'<script src="/'+file(name)+'" type="module"></script>'});
const chunk=(id,imports=[],dynamicImports=[])=>({type:"chunk",modules:{[id]:{}},
  imports:imports.map(file),dynamicImports:dynamicImports.map(file)});
function emitted(){
  return {
    "index.html":page("home"),"exhibition.html":page("show"),"motion-lab.html":page("motion"),
    "gpu-arena.html":page("gpu"),"render-lab.html":page("lab"),
    [file("home")]:chunk("src/main.js",["math"],["arena"]),
    [file("show")]:chunk("src/exhibition.js",["math","arena"]),
    [file("motion")]:chunk("tools/dockyard/viewer.js",["arena"]),
    [file("arena")]:chunk("src/arena.js",["math"]),
    [file("math")]:chunk("node_modules/three/build/three.core.js"),
    [file("gpu")]:chunk("src/gpu-arena.js",["arena"],["driver"]),
    [file("lab")]:chunk("src/render-lab.js",["math"],["gpu"]),
    [file("driver")]:chunk("node_modules/three/build/three.webgpu.js",["math"])
  };
}

test("shared Three math stays legal and the renderer remains available on demand",()=>{
  const bundle=emitted();
  bundle[file("math")].imports.push(file("arena"));
  assert.doesNotThrow(()=>assertGraphicsIsolation(bundle));
});
test("an eager or deferred ordinary route cannot pick up native code inside a shared chunk",()=>{
  for(const module of ["node_modules/three/build/three.webgpu.js","node_modules/three/build/three.nodes.js",
    "node_modules/three/examples/jsm/tsl/display/TRAANode.js","src/gpu-arena-quality.js","src/render-lab-arena.js"]){
    const bundle=emitted();
    bundle[file("arena")].modules[module.replaceAll("/","\\")]={};
    assert.throws(()=>assertGraphicsIsolation(bundle),/Experimental graphics reached index/);
  }
  for(const id of ["show","motion"]){
    const bundle=emitted();
    bundle[file(id)].dynamicImports.push(file("driver"));
    assert.throws(()=>assertGraphicsIsolation(bundle),/Experimental graphics reached/);
  }
});
test("HTML preloads, missing imports and removed native backends cannot bypass the graph audit",()=>{
  for(const name of ["index.html","gpu-arena.html","render-lab.html"]){
    const bundle=emitted();
    bundle[name].source+='<link rel="modulepreload" href="/'+file("driver")+'">';
    assert.throws(()=>assertGraphicsIsolation(bundle),/graphics reached|renderer preloaded/);
  }
  const missing=emitted();
  delete missing[file("arena")];
  assert.throws(()=>assertGraphicsIsolation(missing),/Missing emitted/);
  const dropped=emitted();
  dropped[file("gpu")].dynamicImports=[];
  assert.throws(()=>assertGraphicsIsolation(dropped),/Missing lazy WebGPU/);
});
