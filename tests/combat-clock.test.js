// tests/combat-clock.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {responsiveCombat,impactPaintGate,combatCredit,impactCredit,movingStrikePaint} from "../src/combat-clock.js";
import {normalizeTuning,migrateCombatTuning,localRate} from "../src/ultra.js";
const match={version:39,phase:"live",tick:301,options:{mode:"singles"},players:[{mode:"attack",strikeKey:"P"}]};
test("default combat is full speed even during punches and slams",()=>{
 const defaults=normalizeTuning();
 assert.equal(defaults.hands,1);assert.equal(defaults.slam,0);assert.equal(defaults.hold,0);
 assert.equal(responsiveCombat(match,false,false,defaults),true);
 assert.equal(localRate(match,1,.31,1,defaults),1);
 assert.equal(localRate(match,.75,.31,1,defaults),.75);
 const migrated=migrateCombatTuning({hands:.87,slam:1,hold:1,bleed:2});
 assert.equal(migrated.hands,1);assert.equal(migrated.slam,0);assert.equal(migrated.hold,0);assert.equal(migrated.bleed,2);
 const film=migrateCombatTuning({speed:.9,hands:.8,slam:1.1,hold:1.15});
 assert.equal(film.hands,.8);assert.equal(film.hold,1.15);assert.equal(responsiveCombat(match,false,false,film),false);
 assert.ok(localRate(match,1,.31,1,film)<.5);
 assert.equal(responsiveCombat(match,true,false,defaults),false);assert.equal(responsiveCombat(match,false,true,defaults),false);
});
test("an unpainted impact is bounded and responsive credit is not discarded",()=>{
 const pending={game:match,tick:301,at:1000};
 assert.equal(impactPaintGate(pending,match,false,1109,false,true),"wait");
 assert.equal(impactPaintGate(pending,match,false,1110,false,true),"clear");
 assert.equal(impactPaintGate(pending,match,false,1110,true,false),"clear");
 assert.equal(impactPaintGate(pending,match,false,1110,false,false),"wait");
 assert.equal(impactPaintGate(pending,{...match},false,1000,false,true),"clear");
 assert.equal(impactPaintGate(pending,match,true,1000,false,true),"clear");
 assert.equal(impactCredit(.09,true),.09);assert.equal(impactCredit(.09,false),.95/60);
 assert.equal(combatCredit(.09,1000,1),.16);
 assert.equal(combatCredit(.09,1000,1,true),1/60);
 assert.equal(combatCredit(NaN,NaN,1),0);
});
test("a new local strike survives catch-up without latching an already-visible frame",()=>{
 const card={...match,players:[{mode:"attack",strikeKey:"K",age:1}]};
 const dt=1/60;
 for(const [painting,credit] of [[false,0],[true,2*dt]]) {
   const pose=movingStrikePaint(card,false,false,1200,painting,credit,dt);
   assert.equal(pose.resetInterpolation,true);
   assert.equal(impactPaintGate(pose.hold,card,false,1220,false,true,true),"wait");
   assert.equal(impactPaintGate(pose.hold,{...card},false,1220,false,true,true),"clear");
 }
 assert.deepEqual(movingStrikePaint(card,false,false,1200,true,0,dt),{resetInterpolation:true,hold:null});
 assert.equal(movingStrikePaint(card,false,true,1200,false,dt,dt),null);
 assert.equal(movingStrikePaint(card,true,false,1200,false,dt,dt),null);
});
