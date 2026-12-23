// tests/ground-roll-ankle.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {Highlight} from '../src/broadcast.js';
import {poseCard} from '../src/ensemble.js';
import {rollPhase} from '../src/ground-roll.js';
import {createMatch,step} from '../src/simulation.js';

for(const id of ['chad','atlas','chelsea'])for(const direction of [1,-1]){
  test(`${id} steered recovery ${direction} retains each fitted ankle support floor`,async t=>{
    const ids=['dale',id],film=new Highlight();
    const m=createMatch({ids,closeStart:true,format:'brawl',seed:739}),f=m.players[1];
    step(m,[{act:'slam',pressId:1},{}]);
    while(m.tick<220 && f.mode!=='down')step(m,[{},{}]);
    assert.equal(f.mode,'down');
    while(f.mode==='down' && m.tick<380){
      step(m,[{},f.age===47?{act:'action',z:direction}:f.age>=32?{z:direction}:{}]);
      film.record(m);
    }
    assert.equal(f.mode,'ready');
    await preload(ids);
    const actors=ids.map(fittedActor),actor=actors[1];
    actor.lightRig=id==='chelsea';
    const result={id,direction,samples:0,minClearance:Infinity,firstFailure:null};
    try{
      for(const frame of film.history){
        const player=frame.players[1],phase=rollPhase(player,frame.tick);
        if(!phase || phase.evade)continue;
        const before=JSON.stringify(frame);
        poseCard(actors,frame);
        assert.equal(JSON.stringify(frame),before,'support fitting must not change the match');
        for(const c of actor.contacts){
          const ankleY=c.leg.tip.getWorldPosition(new Vector3()).y;
          const fittedFloor=actor.root.position.y+c.ankle.y;
          const clearance=ankleY-fittedFloor;
          result.samples++;
          result.minClearance=Math.min(result.minClearance,clearance);
          if(clearance < -1e-5 && !result.firstFailure){
            result.firstFailure={tick:frame.tick,age:player.age,side:c.side,
              joint:c.side<0?'leftFoot':'rightFoot',ankleY,fittedFloor,clearance};
          }
        }
      }
      t.diagnostic(JSON.stringify(result));
      assert.ok(result.samples>0,'the actual steered wake must reach its roll phase');
      // A final roll pass must retain the actor-specific floor already used by matSupport.
      assert.ok(result.minClearance>=-1e-5,JSON.stringify(result));
    }finally{actors.forEach(actor=>actor.release());}
  });
}
