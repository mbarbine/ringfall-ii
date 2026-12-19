// tests/extended-combo-catalog.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {extensionRecipes,expandedComboBook,comboMayContinue,confirmedComboPrefix,chooseComboFinish,isComboFinish} from "../src/modern-combo-catalog.js";
import {playableComboRoutes} from "../src/combo-routes.js";
const base=Object.fromEntries(Object.keys(extensionRecipes).map(code=>[code.slice(0,-1),{name:"Published",move:"front_kick"}]));
test("all sixteen routes extend published recipes only in the local book",()=>{
 const book=expandedComboBook(base);
 assert.equal(Object.keys(extensionRecipes).length,16);assert.equal(expandedComboBook(base),book);
 for(const [code,recipe] of Object.entries(extensionRecipes)){
  const prefix=code.slice(0,-1),next=code.at(-1);
  assert.ok(!base[code]);assert.equal(book[code],recipe);
  assert.equal(comboMayContinue(base,prefix,next),false);assert.equal(comboMayContinue(book,prefix,next),true);
  assert.equal(comboMayContinue(book,code),false);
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
