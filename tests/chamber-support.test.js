// tests/chamber-support.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {equipmentPolicy} from '../src/held-combat.js';
import {meshPolicy} from '../src/support-map.js';
import {poseCard} from '../src/ensemble.js';
import {clearChamber} from '../src/carry-clearance.js';
import {fittedActor} from '../tools/grip-continuity.mjs';
import {setupGuardTake,guardCases} from '../tools/guard-take.mjs';

test('a raised knee clears the hip without moving the fitted ankle or flipping the bend',()=>{
  for(const seat of [0,1])for(const defense of ['cover','open']){
    const row=[...guardCases[6]];
    row[1]=defense;
    const {m,a,b,advance,impact}=setupGuardTake(row,{seat,options:{equipmentPolicy,traversal:meshPolicy}});
    const rigs=m.players.map(f=>fittedActor(f.id)),source=rigs[seat];
    // Check the solved skeleton independently of the two garment meshes.
    for(const rig of rigs)rig.ringwear=null;
    let last,frames=0;
    try{
      while(m.tick<=impact+8){
        poseCard(rigs,m);
        const c=source.contacts.find(c=>c.side===source.kickingSide);
        if(c){
          const point=bone=>bone.getWorldPosition(new Vector3());
          const boot=point(c.leg.tip),knee=point(c.leg.lower);
          clearChamber(source);
          assert.ok(boot.distanceTo(point(c.leg.tip))<1e-5,'ankle drift');
          if(last)assert.ok(knee.distanceTo(last)<.41,'discontinuous bend at '+(m.tick-impact));
          if(m.tick===impact){
            const target=point(rigs[b.slot].bones[defense==='open'?'head':c.side>0?'leftHand':'rightHand']);
            assert.ok(boot.distanceTo(target)<.18,'lost target');
          }
          last=knee;
          frames++;
        }
        advance({guard:defense==='cover'});
      }
      assert.ok(frames>=10);
    }finally{rigs.forEach(r=>r.release());}
  }
});
