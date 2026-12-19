// tests/early-combat-stability.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,enableOpenRulesExhibition,stepOpenRulesExhibition} from "../src/simulation.js";
for(const local of [false,true])test("first 30 seconds of "+(local?"Open Rules":"ordinary")+" combat remain valid",()=>{
 for(const seed of [1,2,17,42]){
  const m=createMatch({rules:39,mode:"singles",ids:["chad","dale"],venue:"dome",closeStart:true,seed});
  if(local)enableOpenRulesExhibition(m);
  const advance=local?stepOpenRulesExhibition:step;
  let pressId=0;
  for(let i=0;i<1800&&!m.result;i++){
   const cmd=i%23===0?{act:["punch","kick","grapple","slam","headbutt"][Math.floor(i/23)%5],pressId:++pressId}:{};
   advance(m,{0:cmd});
   for(const f of m.players)for(const key of ["x","z","angle","hp","stamina","age"])assert.ok(Number.isFinite(f[key]),seed+" tick "+m.tick+" "+key);
  }
  assert.ok(m.tick>=300||m.result,seed+" early tick stop");
 }
});
