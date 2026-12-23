// tests/open-rules-combo-extensions.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,enableOpenRulesExhibition,step,stepOpenRulesExhibition} from "../src/simulation.js";
import {recipesFor,recipesForMatch} from "../src/impact.js";
import {extensionRecipes,expandedComboBook,comboMayContinue} from "../src/modern-combo-catalog.js";
import {matchesButton} from "../src/combat-intent.js";
import {moveAt} from "../src/league.js";
test("every extension has a compatible strike and a published or explicit local parent",()=>{
 const ordinary=recipesFor(39),local=expandedComboBook(ordinary);
 for(const [code,recipe] of Object.entries(extensionRecipes)){
  const move=moveAt(recipe.move,39);assert.ok(move,recipe.move);
  assert.ok(["quick","heavy"].includes(move.category),recipe.move);
  assert.equal(matchesButton(recipe.move,code.endsWith("K")?"kick":"punch"),true,recipe.move);
  const prefix=code.slice(0,-1);
  if(code==="PPKKK"){
   assert.equal(prefix,"PPKK");assert.equal(ordinary.PPKK,undefined);
   assert.equal(local.PPKK,extensionRecipes.PPKK);assert.equal(local.PPKK.move,"step_kick");
   assert.ok(ordinary.PPK);assert.equal(comboMayContinue(local,"PPK","K"),true);
   assert.equal(comboMayContinue(local,"PPKK","K"),true);
   assert.equal(comboMayContinue(local,"PPKK","P"),false);
   assert.equal(comboMayContinue(local,"PPKKK"),false);
  }else assert.ok(ordinary[prefix],code+" must retain its ordinary published parent");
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

// These ordinary command timings come from the preserved fresh-match route witness.
// No placement, combo, action, health or reserve is assigned to reach either finisher.
for(const seat of [0,1])test("fresh commands earn PPKK before PPKKK in seat "+seat,()=>{
 const options={rules:39,mode:"singles",format:"standard",venue:"dome",
  ids:seat?["wrecking_ball","chelsea"]:["chelsea","wrecking_ball"],seed:17,difficulty:"normal",
  equipmentPolicy:"hands-full-v1",traversal:"climb-v4",holdCorner:true,kineticPolicy:"timing-v3",
  portableStrikes:"thrust-v1",guardPolicy:"read-v1",groundStrikes:"throw-mat-v1",ringside:"ringside-v1",
  strikeFalls:true,strikeContact:"situational-v2",impactPolicy:"floor-cues-v1"};
 const m=enableOpenRulesExhibition(createMatch(options)),a=m.players[seat],p=m.players[1-seat];
 const code="PPKKK",pressTicks=[41,68,95,139,173],moves=["jab","rail_cross","front_kick","step_kick","rolling_thunder_kick"];
 const commands=[],states=[],starts=[],contacts=[];
 for(let tick=1;tick<=209;tick++){
  assert.equal(m.phase,"live");
  const index=pressTicks.indexOf(tick);
  let input={};
  if(tick<=39||tick>=130&&tick<=137){
   const gap=Math.hypot(p.x-a.x,p.z-a.z);
   assert.ok(gap>0);input={x:(p.x-a.x)/gap,z:(p.z-a.z)/gap};
  }else if(index!==-1){
   assert.equal(a.mode,"ready","Each next button follows actual full recovery");
   if(index){
    assert.equal(a.combo?.code,code.slice(0,index));assert.equal(a.combo.target,p.slot);
    assert.ok(m.tick<=a.combo.until,"The earned same-target prefix must still be live");
   }
   input={act:code[index]==="P"?"punch":"kick",pressId:index+1};
  }
  const serial=m.serial,packet={[seat]:input,[1-seat]:{}};
  commands.push(structuredClone(packet));stepOpenRulesExhibition(m,packet);
  if(index!==-1){
   const receipts=a.inputReceipts.filter(receipt=>receipt.pressId===index+1);
   assert.equal(receipts.length,1);const receipt=receipts[0];
   assert.equal(receipt.status,"started");assert.equal(receipt.tick,tick);
   assert.equal(receipt.move,moves[index]);assert.equal(receipt.target,p.slot);
   assert.equal(a.action,moves[index]);assert.equal(a.actionPressId,index+1);
   assert.equal(a.actionInstance,receipt.actionInstance);starts.push(structuredClone(receipt));
  }
  for(const event of m.events.filter(event=>event.n>serial&&event.outcome)){
   const index=contacts.length,start=starts[index];
   assert.ok(start,"An outcome must belong to a fresh started press");
   assert.equal(event.attacker,seat);assert.equal(event.defender,p.slot);
   assert.equal(event.move,moves[index]);assert.ok(event.t>=start.tick);
   assert.equal(a.actionPressId,start.pressId);assert.equal(a.actionInstance,start.actionInstance);
   assert.equal(event.outcome,"hit");assert.ok(event.loss>0);
   assert.equal(a.combo?.code,code.slice(0,index+1));assert.equal(a.combo.target,p.slot);
   contacts.push(structuredClone(event));
  }
  states.push(structuredClone(m));
 }
 assert.equal(starts.length,5);assert.equal(contacts.length,5);
 assert.equal(new Set(starts.map(receipt=>receipt.actionInstance)).size,5);
 assert.deepEqual(m.events.filter(event=>event.type==="combo"&&event.slot===seat).map(event=>[event.comboCode,event.move]),
  [["PPK","front_kick"],["PPKK","step_kick"],["PPKKK","rolling_thunder_kick"]]);
 assert.equal(a.mode,"ready");assert.equal(p.mode,"ready");
 const replay=enableOpenRulesExhibition(createMatch(options));
 commands.forEach((packet,index)=>{
  stepOpenRulesExhibition(replay,packet);assert.deepEqual(replay,states[index],"same-engine native command rerun at "+(index+1));
 });
});
