// tests/catalog-route-journeys.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,enableOpenRulesExhibition,stepOpenRulesExhibition} from "../src/simulation.js";
import {moveAt} from "../src/league.js";

const routes={
 PKPKK:"hook_kick",PPPKK:"jumping_roundhouse",PPKKK:"rolling_thunder_kick",
 PPPPKK:"roundhouse_high",PKPPP:"stiff_arm"
};
const standing=new Set(["ready","attack","stun","taunt"]);

// Earn every prefix from the original spawn. Only ordinary native commands may
// change match state; no fixture assigns position, reserve, combo, action or pose.
function routeJourney(code,finisher,seat,response){
 const options={rules:39,mode:"singles",format:"standard",venue:"dome",
  ids:seat?["wrecking_ball","chelsea"]:["chelsea","wrecking_ball"],seed:17,difficulty:"normal",
  equipmentPolicy:"hands-full-v1",traversal:"climb-v4",holdCorner:true,kineticPolicy:"timing-v3",
  portableStrikes:"thrust-v1",guardPolicy:"read-v1",groundStrikes:"throw-mat-v1",ringside:"ringside-v1",
  strikeFalls:true,strikeContact:"situational-v2",impactPolicy:"floor-cues-v1"};
 const match=enableOpenRulesExhibition(createMatch(options)),actor=match.players[seat],target=match.players[1-seat];
 const commands=[],contacts=[],starts=[];
 let defending=false,counterSent=false,finisherSerial;
 const gap=()=>Math.hypot(target.x-actor.x,target.z-actor.z);
 function tick(input={}){
  assert.ok(match.tick<1000,"The complete route, recovery and fresh action have a bounded native horizon");
  assert.equal(match.phase,"live");
  let other={};
  if(defending&&response==="block")other={guard:true};
  if(defending&&response==="interrupt"&&!counterSent&&target.mode==="ready"){
   other={act:"punch",pressId:101};counterSent=true;
  }
  const packet={[seat]:input,[1-seat]:other},serial=match.serial;
  commands.push(structuredClone(packet));stepOpenRulesExhibition(match,packet);
  contacts.push(...match.events.filter(event=>event.n>serial&&event.outcome).map(event=>structuredClone(event)));
 }
 function requirePrefix(prefix){
  if(!prefix)return;
  assert.equal(actor.combo?.code,prefix);assert.equal(actor.combo.target,target.slot);
  assert.ok(match.tick<=actor.combo.until,"The actual confirmed same-target prefix must still be live");
 }
 function approach(prefix){
  for(;;){
   requirePrefix(prefix);
   if(actor.mode==="ready"&&standing.has(target.mode)&&gap()>=1.04&&gap()<=1.22){
    tick();requirePrefix(prefix);
    if(standing.has(target.mode)&&gap()>=1.02&&gap()<=1.24)return;
   }
   if(actor.mode==="ready"&&standing.has(target.mode)){
    const distance=gap(),direction=distance<1.04?-1:distance>1.22?1:0;
    tick(direction?{x:direction*(target.x-actor.x)/distance,z:direction*(target.z-actor.z)/distance}:{});
   }else tick();
  }
 }
 function press(letter,pressId){
  const reserve=actor.stamina;tick({act:letter==="P"?"punch":"kick",pressId});
  const receipts=actor.inputReceipts.filter(receipt=>receipt.pressId===pressId);
  assert.equal(receipts.length,1);const receipt=receipts[0];
  assert.equal(receipt.status,"started");assert.equal(receipt.tick,match.tick);
  assert.equal(receipt.target,target.slot);assert.equal(actor.mode,"attack");
  assert.equal(actor.actionPressId,pressId);assert.equal(actor.action,receipt.move);
  assert.equal(actor.actionInstance,receipt.actionInstance);
  assert.ok(Math.abs(reserve-actor.stamina-moveAt(receipt.move,39).staminaCost)<1e-9,"Exactly one native move cost at start");
  starts.push(structuredClone(receipt));return receipt;
 }
 for(let index=0;index<code.length;index++){
  const prefix=code.slice(0,index);approach(prefix);
  if(index===code.length-1){
   defending=true;
   if(response==="interrupt"){
    // The live defender starts its jab four ticks before the final press. This
    // interrupts even the faster clothesline after it starts, before its contact.
    assert.equal(target.mode,"ready");for(let n=0;n<4;n++)tick();requirePrefix(prefix);
   }
   finisherSerial=match.serial;
  }
  const serial=match.serial,start=press(code[index],index+1);
  if(index===code.length-1)assert.equal(start.move,finisher);
  while(actor.mode==="attack"&&!contacts.some(event=>event.n>serial&&event.attacker===seat&&event.move===start.move))tick();
  if(index<code.length-1){
   const outcomes=contacts.filter(event=>event.n>serial&&event.attacker===seat&&event.move===start.move);
   assert.equal(outcomes.length,1);assert.equal(outcomes[0].outcome,"hit");assert.ok(outcomes[0].loss>0);
   assert.equal(actor.combo?.code,code.slice(0,index+1));assert.equal(actor.combo.target,target.slot);
  }
 }
 defending=false;
 while(actor.mode!=="ready"||target.mode!=="ready")tick();
 const finish=contacts.filter(event=>event.n>finisherSerial&&event.attacker===seat&&event.move===finisher);
 const completions=match.events.filter(event=>event.type==="combo"&&event.slot===seat&&event.comboCode===code);
 if(response==="interrupt"){
  assert.ok(counterSent);assert.equal(finish.length,0);assert.equal(completions.length,0);
  const counter=contacts.filter(event=>event.n>finisherSerial&&event.attacker===target.slot);
  assert.equal(counter.length,1);assert.equal(counter[0].move,"jab");assert.equal(counter[0].outcome,"hit");
  assert.ok(counter[0].t>starts.at(-1).tick,"A real hit interrupts the already started finisher");
  assert.equal(actor.combo,null);
 }else{
  assert.equal(finish.length,1);assert.equal(finish[0].outcome,response);assert.ok(finish[0].loss>0);
  assert.equal(completions.length,response==="hit"?1:0);
  if(response==="block")assert.equal(actor.combo,null);
 }
 // The abandoned sequence cannot restart after recovery or inherit a new press.
 while(actor.combo&&match.tick<=actor.combo.until)tick();
 const serial=match.serial,fresh=press("P",code.length+1);
 assert.ok(!Object.values(routes).includes(fresh.move));
 while(actor.mode!=="ready"||target.mode!=="ready")tick();
 const freshOutcomes=contacts.filter(event=>event.n>serial&&event.attacker===seat);
 assert.equal(freshOutcomes.length,1);assert.equal(freshOutcomes[0].move,fresh.move);
 assert.equal(actor.inputReceipts.filter(receipt=>receipt.status==="started").length,code.length+1);
 assert.equal(new Set(starts.map(start=>start.actionInstance)).size,starts.length);
 assert.equal(actor.pendingPresses?.length??0,0);
 const replay=enableOpenRulesExhibition(createMatch(options));
 for(const packet of commands)stepOpenRulesExhibition(replay,packet);
 assert.deepEqual(replay,match,"The complete native command tape, including defense and fresh recovery input, replays exactly");
}

for(const [code,move] of Object.entries(routes))for(const seat of [0,1])for(const outcome of ["hit","block","interrupt"]){
 test(`${code} earns ${move}, ${outcome}, one cost and fresh recovery in seat ${seat}`,()=>routeJourney(code,move,seat,outcome));
}
