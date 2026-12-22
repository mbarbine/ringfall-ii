// tests/board-footing.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3,Quaternion} from 'three';
import {boardHeight,splitTop,tableSize} from '../src/table.js';
import {physicsTake} from '../tools/physics-sequence.mjs';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {poseCard} from '../src/ensemble.js';

test('resting support follows both turned tabletop halves and leaves the opening clear',()=>{
  const group=new Group(),model=new Group();
  model.position.set(1.3,-.67,-2);
  const table={x:1.3,z:-2,broken:true};
  const fold=splitTop(model,group);
  fold(true,1.2);
  assert.equal(boardHeight(table,table.x,table.z,1.2),0);
  for(const side of [-1,1]){
    const leaf=group.children[side<0?1:2];
    for(const dx of [-.78,0,.78])for(const dz of [-.32,0,.32]){
      const point=leaf.localToWorld(new Vector3(dx,tableSize.height,dz));
      assert.ok(Math.abs(point.y-model.position.y-boardHeight(table,point.x,point.z,1.2))<1e-6);
      assert.equal(boardHeight(table,point.x,point.z,.18),0);
      assert.equal(boardHeight({...table,broken:false},point.x,point.z,1.2),0);
    }
    const outside=leaf.localToWorld(new Vector3(.45,tableSize.height,.46));
    assert.equal(boardHeight(table,outside.x,outside.z,1.2),0);
  }
});

for(const slot of [0,1])test('the recovering defender plants on the broken top without extending the shin · '+slot,async()=>{
  const {s}=physicsTake('collapse',slot),ids=s.m.options.ids;
  await preload(ids);
  const actors=ids.map(fittedActor);
  const at=b=>b.getWorldPosition(new Vector3());
  try{
    const t=s.m.table.brokeAt;
    for(const reduced of [false,true]){
      for(const age of [63,65,69,76,81]){
        const m=s.frames[t+age-1],before=structuredClone(m);
        poseCard(actors,m,true,reduced);
        const {leg,ankle,footRest}=actors[1-slot].contacts[1];
        const pt=at(leg.tip),q=leg.tip.getWorldQuaternion(new Quaternion()).multiply(footRest.clone().invert());
        assert.equal(boardHeight(m.table,pt.x,pt.z,age/60),.085);
        for(const z of [-.055,.04,.156]){
          const sole=new Vector3(0,-ankle.y,z).applyQuaternion(q).add(pt);
          const height=boardHeight(m.table,sole.x,sole.z,age/60);
          assert.ok(sole.y>=height-.003,[age,reduced,sole.y,height].join('/'));
        }
        assert.ok(Math.abs(at(leg.lower).distanceTo(pt)-leg.second)<.001);
        assert.ok(Math.abs(at(leg.upper).distanceTo(at(leg.lower))-leg.first)<.001);
        assert.deepEqual(m,before);
      }
    }
  }finally{actors.forEach(a=>a.release());}
});
