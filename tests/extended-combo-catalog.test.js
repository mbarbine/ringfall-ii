// tests/extended-combo-catalog.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {extensionRecipes,expandedComboBook,comboMayContinue,confirmedComboPrefix,chooseComboFinish,isComboFinish} from "../src/modern-combo-catalog.js";
import {playableComboRoutes} from "../src/combo-routes.js";
const originalExtensions={
 PPKP:{name:"Cross the Bridge",move:"rail_cross"},
 PPKK:{name:"Double Piston",move:"step_kick"},
 PKPPK:{name:"Rib Rattle Return",move:"switch_low_kick"},
 PKPKP:{name:"Cyclone Cross",move:"check_hook"},
 PKKP:{name:"Piston Uppercut",move:"corkscrew_uppercut"},
 PKKK:{name:"Piston Sweep",move:"return_sweep_kick"},
 KPKP:{name:"Cyclone Reversal",move:"shovel_hook"},
 KPKK:{name:"Cyclone Heel",move:"heel_drop_kick"},
 KKPP:{name:"Chop and Hook",move:"right_hook"},
 KKPK:{name:"Chop and Crescent",move:"wheel_kick"},
 KPPKP:{name:"Switch Snap Cross",move:"return_high_cross"},
 KPPKK:{name:"Switch Snap Sweep",move:"inside_reap_kick"},
 KPPPK:{name:"Prism Piston",move:"step_kick"},
 KKKPK:{name:"Halo Return",move:"pendulum_high_kick"},
 KKKKP:{name:"Tornado Cross",move:"rail_cross"},
 KKKKK:{name:"Tornado Reap",move:"inside_reap_kick"}
};
const addedExtensions={
 PKPKK:{name:"Lightning Hook Kick",move:"hook_kick"},
 PPPKK:{name:"Skyline Leaping Roundhouse",move:"jumping_roundhouse"},
 PPKKK:{name:"Rolling Thunder Boot",move:"rolling_thunder_kick"},
 PPPPKK:{name:"High Arc Roundhouse",move:"roundhouse_high"},
 PKPPP:{name:"Railway Clothesline",move:"stiff_arm"}
};
// A local extension can be a parent without becoming an ordinary published recipe.
const base=Object.fromEntries(Object.keys(extensionRecipes).map(code=>[code.slice(0,-1),{name:"Published",move:"front_kick"}])
 .filter(([prefix])=>!Object.hasOwn(extensionRecipes,prefix)));
test("the original sixteen and five additional routes preserve the local recipe graph",()=>{
 assert.deepEqual(extensionRecipes,{...addedExtensions,...originalExtensions});
 const book=expandedComboBook(base);
 assert.equal(expandedComboBook(base),book);
 assert.equal(base.PPKK,undefined);assert.equal(book.PPKK,extensionRecipes.PPKK);
 assert.throws(()=>expandedComboBook({...base,PPKK:originalExtensions.PPKK}),/Duplicate combo extension PPKK/);
 for(const [code,recipe] of Object.entries(extensionRecipes)){
  const prefix=code.slice(0,-1),next=code.at(-1);
  assert.ok(/^[PK]{4,6}$/.test(code));
  assert.ok(!base[code]);assert.equal(book[code],recipe);assert.ok(book[prefix]);
  if(Object.hasOwn(base,prefix))assert.equal(comboMayContinue(base,prefix,next),false);
  else {assert.equal(code,"PPKKK");assert.equal(prefix,"PPKK");}
  assert.equal(comboMayContinue(book,prefix,next),true);
  assert.equal(comboMayContinue(book,code),code==="PPKK");
  assert.equal(comboMayContinue(book,code,"P"),false);
  assert.equal(comboMayContinue(book,code,"K"),code==="PPKK");
  assert.equal(confirmedComboPrefix({combo:{code:prefix,target:1,until:100}},1,100,book,next),prefix);
  assert.equal(confirmedComboPrefix({combo:{code:prefix,target:1,until:100}},0,100,book,next),"");
  assert.equal(confirmedComboPrefix({combo:{code:prefix,target:1,until:100}},1,101,book,next),"");
 }
});
test("extension choices use the same adaptive finisher selector and receipt identity",()=>{
 const book=expandedComboBook(base),code="PPKP",f={mode:"ready",x:0,z:0,stamina:30,combo:{code:"PPK",target:1,until:100}},p={mode:"stun",slot:1,x:0,z:1};
 const opts={code,base:book[code],f,p,input:{act:"punch"},moveFor:()=>({category:"quick",staminaCost:10,maximumRange:2}),matchesButton:()=>true,reachLimit:()=>1.5,zoneFor:()=>"head"};
 assert.equal(chooseComboFinish(opts),"rail_cross");
 assert.equal(isComboFinish(code,book[code],"rail_cross",true),true);
 assert.equal(chooseComboFinish({...opts,input:{act:"punch",guard:true}}),undefined);
 assert.equal(chooseComboFinish({...opts,f:{...f,stamina:9}}),undefined);
 assert.equal(chooseComboFinish({...opts,p:{...p,z:3}}),undefined);
 assert.equal(chooseComboFinish({...opts,p:{...p,slot:2}}),undefined);
 const moves=Object.fromEntries(Object.values(book).map(r=>[r.move,{staminaCost:10}]));
 assert.equal(playableComboRoutes({tick:99},f,p,base,moves,()=>false),undefined);
 const result=playableComboRoutes({tick:99},f,p,book,moves,()=>false);
 assert.equal(result.choices.length,2);assert.ok(result.choices.some(c=>c.code==="PPKP"));assert.ok(result.choices.some(c=>c.code==="PPKK"));
 assert.equal(playableComboRoutes({tick:99},{...f,stamina:9},p,book,moves,()=>false),undefined);
});
