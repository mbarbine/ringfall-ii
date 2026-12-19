// tests/open-rules-combo-extensions.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,enableOpenRulesExhibition,step,stepOpenRulesExhibition} from "../src/simulation.js";
import {recipesFor,recipesForMatch} from "../src/impact.js";
import {extensionRecipes} from "../src/modern-combo-catalog.js";
import {matchesButton} from "../src/combat-intent.js";
import {moveAt} from "../src/league.js";
test("every extension has a compatible current strike contract and published prefix",()=>{
 for(const [code,recipe] of Object.entries(extensionRecipes)){
  const move=moveAt(recipe.move,39);assert.ok(move,recipe.move);
  assert.ok(["quick","heavy"].includes(move.category),recipe.move);
  assert.equal(matchesButton(recipe.move,code.endsWith("K")?"kick":"punch"),true,recipe.move);
  assert.ok(recipesFor(39)[code.slice(0,-1)]);
 }
});
test("local step selects an extension from a confirmed prefix without changing the ordinary recipe book",()=>{
 for(const seat of [0,1]){
  const fixture=local=>{
   const m=createMatch({rules:39,mode:"singles",ids:["chad","dale"],venue:"dome",closeStart:true,intentPolicy:"classic"});
   if(local)enableOpenRulesExhibition(m);
   const a=m.players[seat],p=m.players[1-seat];
   Object.assign(a,{mode:"ready",x:0,z:0,angle:0,stamina:100,combo:{code:"PPK",target:p.slot,until:96}});
   Object.assign(p,{mode:"ready",x:0,z:.95,angle:Math.PI,stamina:100});
   (local?stepOpenRulesExhibition:step)(m,{[seat]:{act:"punch",pressId:1},[1-seat]:{}});
   return {m,a};
  };
  const local=fixture(true);assert.equal(local.a.action,extensionRecipes.PPKP.move);
  assert.equal(recipesForMatch(local.m),recipesFor(39));
  assert.equal(recipesForMatch(local.m,true).PPKP,extensionRecipes.PPKP);
  const ordinary=fixture(false);assert.equal(recipesForMatch(ordinary.m),recipesFor(39));
 }
});
