// tests/ringside-grip.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3} from 'three';
import {route} from '../tools/ringside-routes.mjs';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {sections} from '../src/ringside-kit.js';
import {chairPalm} from '../src/object-pose.js';
import {poseCard} from '../src/ensemble.js';
import {drawEquipment} from '../src/environment-render.js';

test('every loose section docks on two palms and stops short of the receiver centre',async()=>{
  const ids=['chad','dale'];
  await preload(ids);
  const set={group:new Group(),models:{},scars:{setMatrixAt(){},instanceMatrix:{}},fragments:{instanceMatrix:{count:0}}};
  let grips=0,contacts=0;
  const point=new Vector3();
  try{
    for(const [kind,spec] of Object.entries(sections)){
      for(const verb of ['thrust','overhead','sweep','hurl']){
        const actors=ids.map(fittedActor);
        let samples=0;
        try{
          route(kind,verb,0,{observe(m,a,b,o){
            if(m.tick>48)return;
            poseCard(actors,m);
            if(o.owner!==a.slot || a.mode!=='attack')return;
            drawEquipment(set,m,actors);
            const model=set.models[kind];
            model.updateWorldMatrix(true,false);
            for(const side of [-1,1]){
              assert.ok(chairPalm(actors[0],side,point));
              model.worldToLocal(point);
              assert.ok(Math.abs(point.x)<.21 && Math.abs(point.x)>.065,kind+' palm '+point.x);
              assert.ok(Math.hypot(point.y-spec.profile.grip,point.z+spec.rz)<.005,kind+' handle');
              grips++;
            }
            samples++;
            if(!m.events.some(e=>e.t===m.tick && e.type==='gear-hit'))return;
            const vertices=model.geometry.attributes.position;
            let gap=Infinity;
            for(let i=0;i<vertices.count;i++){
              point.fromBufferAttribute(vertices,i).applyMatrix4(model.matrixWorld);
              gap=Math.min(gap,(b.x-point.x)*Math.sin(a.angle)+(b.z-point.z)*Math.cos(a.angle));
            }
            assert.ok(gap>=.07 && gap<=.36,kind+' '+verb+' gap '+gap);
            contacts++;
          }});
          assert.ok(samples>=9,kind+' '+verb);
        }finally{actors.forEach(a=>a.release())}
      }
    }
    assert.equal(contacts,21);
    assert.ok(grips>1000);
  }finally{
    for(const model of Object.values(set.models)){
      model.geometry.dispose();
      model.material.dispose();
    }
  }
});
