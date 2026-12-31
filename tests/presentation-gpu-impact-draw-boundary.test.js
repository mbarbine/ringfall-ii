// tests/presentation-gpu-impact-draw-boundary.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {gpuImpactFX} from "../src/gpu-impact-fx.js";
const hit={n:9,t:20,outcome:"hit",type:"dive-hit",mat:true,defender:0,impulse:1};
function fixture(t){
 let mesh,reads=0;
 const joint={getWorldPosition(p){reads++;return p.set(0,1.5,0);}};
 const fx=gpuImpactFX({add(m){mesh=m;}});
 t.after(()=>fx.close());
 return {draw:(events,tick=22)=>fx.draw({tick,events,players:[{}]},[{bones:{head:joint,pelvis:joint},root:joint}],false,false),
  count:()=>mesh.count,reads:()=>reads};
}
test("missing and invalid event rows do not interrupt the next confirmed GPU contact",t=>{
 const f=fixture(t);
 f.draw([null,undefined,{n:1,t:Symbol("tick"),outcome:"hit"},hit]);
 assert.ok(f.count()>0);assert.equal(f.reads(),1);
});
test("a non-string ground move cannot throw or select an authored GPU contact origin",t=>{
 const f=fixture(t),g=fixture(t);
 f.draw([{...hit,move:{[Symbol.toPrimitive](){throw Error("coercion");}}}]);g.draw([hit]);
 assert.equal(f.count(),g.count());assert.ok(f.count()>0);assert.equal(f.reads(),1);
});
test("a nonfinite presentation clock does not capture a stale origin",t=>{
 const f=fixture(t);f.draw([hit],NaN);
 assert.equal(f.count(),0);assert.equal(f.reads(),0);
 f.draw([hit],22);assert.ok(f.count()>0);assert.equal(f.reads(),1);
});
test("invalid clocks cannot erase the last valid rewind boundary",t=>{
 const f=fixture(t);f.draw([hit],22);
 assert.equal(f.reads(),1);f.draw([hit],NaN);
 f.draw([{...hit,t:17}],19);assert.ok(f.count()>0);assert.equal(f.reads(),2);
});
