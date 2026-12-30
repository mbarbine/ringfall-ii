// Two unmodified openings from the local responsiveness run on e47cfa6.
// Preserve their physical press order. No fighter positions, timers, AI
// choices, receipt states or outcomes are assigned by the test.
import test from "node:test";
import assert from "node:assert/strict";
import {meshPolicy} from "../src/climb.js";
import {ringsidePolicy} from "../src/ringside-kit.js";
import {equipmentPolicy} from "../src/held-combat.js";
import {kineticPolicy} from "../src/kinetic-recovery.js";
import {guardPolicy} from "../src/guard-response.js";
import {portableStrikePolicy} from "../src/environment-moves.js";
import {gripPolicy} from "../src/grip-policy.js";
import {surfaceImpactPolicy} from "../src/surface-impact.js";
import {floorStrikePolicy} from "../src/strike-context.js";
import {groundStrikePolicy} from "../src/ground-strikes.js";
import {adrenalineDefaults} from "../src/adrenaline.js";
import {createMatch,step} from "../src/simulation.js";
import {createLocalCombatLearning} from "../src/combat-learning.js";
import {poseCard} from "../src/ensemble.js";
import {createCombatTrace} from "../src/combat-trace.js";
import {createVisualActionAudit} from "../src/visual-action-audit.js";
import {contestedStrikePaint,impactPaintDeadline,impactPaintGate,movingStrikePaint} from "../src/combat-clock.js";
import {interruptedStrike} from "../src/input-feedback.js";
import {fittedActor} from "../tools/grip-continuity.mjs";

function fresh(seed){
  const options={mode:'singles',rules:39,seed,ids:["chad","dale"],designs:[null,null],format:"standard",difficulty:"normal",venue:"dome",
    equipmentPolicy,traversal:meshPolicy,holdCorner:true,kineticPolicy,portableStrikes:portableStrikePolicy,
    guardPolicy,groundStrikes:groundStrikePolicy,ringside:ringsidePolicy,strikeFalls:true,strikeContact:floorStrikePolicy,
    impactPolicy:surfaceImpactPolicy,spacing:"footwork-v3",directRoutes:"ring-v2",gripPolicy,adrenaline:{...adrenalineDefaults}};
  return createMatch(createLocalCombatLearning().prepare(options));
}
const cards=[
  [4012913734,24,[0,50,84,411,444],"vine_sweep_kick","yard_thrust_kick","down"],
  [3583458401,76,[0,46,79,102,134,180,575,1021,1057],"crane_high_kick","low_punch","stun"]
];
for(const [seed,base,ticks,move,interrupt,mode] of cards)test(move+' earns exactly one pose before '+interrupt,()=>{
  const m=fresh(seed),ref=fresh(seed),slot=0,start=ticks.at(-1)+1,end=start+1;
  const trace=createCombatTrace(),audit=createVisualActionAudit(),rigs=m.options.ids.map(fittedActor);
  const at=()=>m.tick*1000/60;
  const f=m.players[slot];
  try{
    while(m.tick<end+1){
      const ix=ticks.indexOf(m.tick);
      const key=ix>=0?{act:ix%2?'punch':'kick',pressId:base+ix}:{};
      if(ix>=0)for(const status of ['captured','dispatched'])
        trace.capture({...key,at:at(),status},'keyboard',slot,m.tick,at(),f.mode);
      step(m,{0:{...key}});step(ref,{0:{...key}});
      audit.receipts(f);trace.authority(m,slot,at());
      if(m.tick<start-1)continue;
      if(m.tick===start){
        assert.equal(f.mode,'attack');assert.equal(f.action,move);assert.equal(f.age,0);
        assert.equal(movingStrikePaint(m,false,false,at(),false,0,1/60),null);
        const claim=contestedStrikePaint(m,false,false,at(),false,0,1/60);
        assert(claim.resetInterpolation);
        assert.equal(impactPaintGate(claim.hold,m,false,at()+impactPaintDeadline-1,false,true),'wait');
        assert.equal(impactPaintGate(claim.hold,m,false,at()+impactPaintDeadline,false,true),'clear');
        assert.equal(impactPaintGate(claim.hold,m,false,at()+200,false,true,true),'wait');
        assert.equal(contestedStrikePaint(m,false,false,at(),true,0,1/60).hold,null);
        assert.equal(contestedStrikePaint(m,false,false,at(),true,2/60,1/60).hold.tick,start);
        for(const [replay,room] of [[true,false],[false,true]])
          assert.equal(contestedStrikePaint(m,replay,room,at(),false,0,1/60),null);
        assert.equal(contestedStrikePaint(m,false,false,at(),false,0,1/60,1),null);
        assert.equal(contestedStrikePaint({...m,version:38},false,false,at(),false,0,1/60),null);
      }
      poseCard(rigs,m);
      trace.frame(m,rigs,audit.frame(f,rigs[slot],at()),at());
      if(m.tick===end){
        assert.equal(f.mode,mode);
        assert.equal(interruptedStrike(m,f),mode==='down'?'Kick interrupted':'Kick interrupted · Guard, then counter');
        assert.equal(interruptedStrike({...m,events:[]},f),'');
        assert.equal(contestedStrikePaint(m,false,false,at(),true,2/60,1/60),null);
      }
    }
    const row=trace.report().rows.at(-1);
    assert.equal(row.presentation.tick,start);assert.equal(row.presentation.frames,1);
    assert.equal(row.presentation.motionM,0);assert.equal(row.results.length,0);
    assert.equal(row.end.tick,end);assert.equal(row.end.mode,mode);
    assert.equal(row.end.interruption.move,interrupt);assert.equal(row.end.interruption.tick,end);
    assert.equal(trace.report().invalid,0);assert.equal(audit.report().invalid,0);
    assert.deepEqual(m,ref);
  }finally{for(const rig of rigs)rig.release();}
});
