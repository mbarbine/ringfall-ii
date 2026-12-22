// tools/rig-geometry.mjs
// Share the authoritative setup, every simulation tick and every contact bound
// between the full rendering test and the resumable bone-only measurement.
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {moves} from '../src/league.js';
import {contactZone} from '../src/impact.js';
import {poseCard} from '../src/ensemble.js';
import {equipmentPolicy} from '../src/held-combat.js';
import {createMatch,step} from '../src/simulation.js';

const position=bone=>bone.getWorldPosition(new Vector3());
export function geometryStrikes(close){
  return Object.values(moves).filter(m=>['quick','heavy'].includes(m.category) && m.id!=='spear' &&
    (!close || /high_kick|superkick|wheel_kick|heel_drop|crescent|axe|roundhouse|hook_kick/.test(m.id)));
}

export function measurePair(ids,actors,strikes,ranges,draw=poseCard,traversal){
  const [actor,opponent]=actors,distances=[];
  for(const move of strikes)for(const range of ranges){
    // Match creation deliberately ignores traversal on cards without the
    // equipment rules. Audit the same policy that the browser selects.
    const m=createMatch(traversal?{ids,traversal,equipmentPolicy}:{ids}),[a,b]=m.players;
    if(traversal)assert.equal(m.options.traversal,traversal);
    a.x=-range/2;b.x=range/2;
    for(let i=0;i<10;i++){
      step(m,[{},{}]);
      draw(actors,m);
    }
    const id=move.id,kick=move.animationKey==='kick' && id!=='rebound';
    Object.assign(a,{mode:'attack',angle:Math.PI/2,age:0,duration:90,action:id,target:1,
      strikeKey:kick?'K':'P',chain:1,kicks:1});
    while(!a.hit && m.tick<50){
      step(m,[{},{}]);
      draw(actors,m);
    }
    const context=ids.join(' vs ')+' '+id+' at '+range;
    if(!a.hit){
      assert.ok(range>1.1 && b.hp===100,context);
      continue;
    }
    const limb=actor.contacts[actor.strikeSide<0?0:1];
    const chain=kick?limb.leg:limb.arm;
    const tip=id==='headbutt'?actor.bones.head:/knee|wizard/.test(id)?chain.lower:chain.tip;
    const target=opponent.bones[({head:'head',leg:id.startsWith('inside_')?'rightShin':'leftShin',body:'chest'})[contactZone(id)]];
    const gap=position(tip).distanceTo(position(target));
    assert.ok(gap<(id==='headbutt'?.255:.225),context+' gap '+gap);
    if(id==='headbutt')assert.ok(gap>.18,context+' head separation '+gap);
    assert.ok(position(chain.upper).distanceTo(position(chain.tip))<=chain.first+chain.second+.001,context);
    distances.push(gap);
  }
  return distances;
}

// Only the final render-only garment deformation is omitted. Keep the
// original GLB, fitted skeleton, skin, stance, full-detail IK and state.
export function poseGeometry(actors,m){
  poseCard(actors,m);
  for(const actor of actors)actor.root.updateWorldMatrix(true,true);
}
