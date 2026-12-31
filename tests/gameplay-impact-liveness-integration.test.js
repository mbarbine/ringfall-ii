// tests/gameplay-impact-liveness-integration.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactPaintGate} from '../src/combat-clock.js';
import {createCombatLiveness} from '../src/combat-liveness.js';

function fixture(){
 const match={version:39,phase:'live',tick:301};
 const pending={game:match,tick:301,at:0};
 let clock=0;
 const liveness=createCombatLiveness({now:()=>clock});
 liveness.matchActivity(match,true,0);
 liveness.sample('frame',0);
 liveness.sample('render',0,300);
 return {match,pending,liveness,setClock:value=>{clock=value;}};
}

test('late current draw preserves contact and separates service gap from invalid stage evidence',()=>{
 const {match,pending,liveness,setClock}=fixture();
 liveness.sample('frame',5000);
 // A timestamp before the admitted frame must not explain its five-second gap.
 setClock(0);liveness.measureStage('simulation',()=>setClock(5000));
 const gate=impactPaintGate(pending,match,false,5000,false,true,true);
 const report=liveness.report(5000);
 assert.deepEqual([gate,report.channels.frame.maxGapMs,report.stages.simulation.samples],['wait',5000,0]);
 liveness.sample('render',5000,match.tick);
 assert.equal(liveness.report(5000).channels.render.lastTick,301);
});

test('timer expiry and subsequent tick progress prevent stale contact resurrection',()=>{
 const {match,pending,liveness}=fixture();
 assert.equal(impactPaintGate(pending,match,false,110,false,true),'clear');
 match.tick++;
 liveness.sample('authority',110,match.tick);
 assert.equal(impactPaintGate(pending,match,false,5000,false,true,true),'clear');
 assert.equal(liveness.report(5000).channels.authority.lastTick,302);
});
