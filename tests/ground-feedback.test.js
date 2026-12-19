// tests/ground-feedback.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {groundMoves,groundEventFeedback} from "../src/ground-move-catalog.js";
import {impactProfile} from "../src/combat-expression.js";
import {impactSamples} from "../src/gpu-impact-samples.js";
import {impactPulse} from "../src/impact-haptics.js";
test("four recorded attacks have distinct audio, particle and haptic signatures",()=>{
 const signatures=new Set(),origin={x:0,y:.45,z:0};
 for(const [move,def] of Object.entries(groundMoves)){
  const event={n:1,t:30,mat:true,move,type:def.event,impulse:def.impulse,zone:"body",outcome:"hit"};
  const fx=groundEventFeedback(event),sound=impactProfile(event),pulse=impactPulse(event);
  assert.equal(sound.crack,fx.crack);assert.equal(sound.low,fx.low);assert.equal(pulse.kind,"ground-"+move);
  assert.equal(pulse.parameters.duration,fx.haptic[0]);
  const packet={event,origin,floor:0},rows=impactSamples(packet,32);
  assert.equal(rows.length,fx.particles);
  assert.ok(rows.every(row=>row.y>=.008&&Number.isFinite(row.size)));
  assert.equal(impactSamples(packet,32,true,true).length,0);
  signatures.add(JSON.stringify([sound.crack,sound.low,rows.length,pulse.parameters.duration]));
  for(const outcome of ["block","evade","miss"]){
   const failed={...event,outcome};assert.equal(groundEventFeedback(failed),null);
   if(outcome==="block")assert.equal(impactPulse(failed).kind,"guard");
   else{assert.equal(impactPulse(failed),null);assert.equal(impactSamples({...packet,event:failed},32).length,0);}
  }
 }
 assert.equal(signatures.size,4);
 assert.equal(groundEventFeedback({mat:false,move:"standing_stomp",outcome:"hit"}),null);
});
