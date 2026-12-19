// tests/modern-combo-catalog.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {comboVariants,finishCandidates,chooseComboFinish,isComboFinish} from "../src/modern-combo-catalog.js";
import {moves} from "../src/league.js";
import {recipesFor,contactZone} from "../src/impact.js";
import {matchesButton} from "../src/combat-intent.js";
import {reachLimit} from "../src/exchange.js";
const recipes=recipesFor(39);
const f={slot:0,x:0,z:0,stamina:100,combo:{code:"PK",target:1,until:120}};
const p={slot:1,x:0,z:1.05,mode:"stun"};
const choose=(code,changes={})=>chooseComboFinish({code,base:recipes[code],f,p,
 input:{act:code.at(-1)==="P"?"punch":"kick",x:0,z:0},moveFor:id=>moves[id],
 matchesButton,reachLimit,zoneFor:contactZone,...changes});
test("every learned recipe has multiple real matching-button finishers",()=>{
 assert.equal(Object.keys(comboVariants).length,Object.keys(recipes).length);
 for(const code of Object.keys(recipes)){
  const pool=finishCandidates(code,recipes[code]);
  assert.ok(pool.length>=3);
  for(const id of pool){assert.ok(moves[id],id);assert.ok(matchesButton(id,code.at(-1)==="P"?"punch":"kick"),id);}
  assert.ok(pool.includes(choose(code)));
  assert.equal(isComboFinish(code,recipes[code],pool[1],true),true);
  assert.equal(isComboFinish(code,recipes[code],pool[1],false),pool[1]===recipes[code].move);
  assert.equal(isComboFinish(code,recipes[code],"not-a-move",true),false);
 }
});
test("recent attacks, target, reserve and manual intent change legal choices",()=>{
 const code="PPK",first=choose(code);
 assert.ok(first);assert.notEqual(choose(code,{f:{...f,recentStrikes:[first,first,first]}}),first);
 assert.equal(choose(code,{f:{...f,stamina:0}}),undefined);
 assert.equal(choose(code,{p:{...p,x:8}}),undefined);
 assert.equal(choose(code,{p:{...p,slot:2}}),undefined);
 assert.equal(choose(code,{input:{act:"kick",guard:true}}),undefined);
 assert.equal(choose(code,{input:{act:"kick",run:true}}),undefined);
 assert.equal(choose(code,{input:{act:"kick",x:1,z:0}}),undefined);
 assert.equal(choose(code,{p:{...p,mode:"down"}}),undefined);
});
