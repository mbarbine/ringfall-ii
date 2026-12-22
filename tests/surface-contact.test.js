// tests/surface-contact.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {surfaceContact} from '../src/surface-contact.js';
import {meshPolicy} from '../src/support-map.js';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';

test('posed body and tabletop contact reach each layer and clear on break and rewind',async()=>{
  await preload(['gil']);
  const actors=[fittedActor('gil'),fittedActor('gil')];
  const m={version:39,options:{venue:'turkey_dome',traversal:meshPolicy},
    players:[{},{}],table:{x:0,z:0}};
  try{
    actors.forEach(a=>a.root.updateMatrixWorld(true));
    surfaceContact(actors,m);
    const fields=[];
    for(const a of actors){
      let field;
      a.root.traverse(o=>{
        if(!o.isSkinnedMesh)return;
        const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:''};
        o.material.onBeforeCompile(shader);
        assert.equal(shader.vertexShader.split('uniform vec4 frShell').length,2);
        if(field)assert.equal(field.frSites,shader.uniforms.frSites);
        field=shader.uniforms;
      });
      assert.equal(field.frSites.value,40);
      assert.equal(field.frBoxes.value,1);
      fields.push(field);
    }
    assert.notEqual(fields[0].frShell,fields[1].frShell);
    m.table.broken=true;
    actors[1].root.position.x=4;
    surfaceContact(actors,m);
    assert.equal(fields[0].frBoxes.value,0);
    assert.equal(fields[0].frSites.value,0);
    m.version=38;
    surfaceContact(actors,m);
    assert.equal(fields[0].frFloor.value,-10);
  }finally{actors.forEach(a=>a.release());}
});

test('surface history advances once per draw time and resets on cuts, rewinds and reduced motion',()=>{
  const actors=['chad','dale'].map(fittedActor);
  const m={version:39,options:{venue:'yard',traversal:meshPolicy},players:[{},{}],tick:1};
  try{
    actors[0].root.position.z=-5.9;
    actors[1].root.position.z=-5;
    const draw=(tick,reduced=false)=>{
      actors.forEach(a=>a.root.updateMatrixWorld(true));
      m.tick=tick;
      surfaceContact(actors,m,reduced);
    };
    draw(1);
    const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:''};
    actors[0].ringwear.cloth.material.onBeforeCompile(shader);
    const u=shader.uniforms;
    assert.ok(u.frSolid.value.some(s=>s.w===31));
    assert.equal(u.frMoving.value,false);
    actors[1].root.position.x=.21;
    draw(3);
    assert.ok(u.frMoving.value&&u.frPair.value);
    const first=u.frOld.value[0].clone();
    draw(3);
    assert.deepEqual(u.frOld.value[0],first);
    assert.ok(Math.abs(first.x-u.frShell.value[0].x)>.2);
    for(const tick of [2,10]){draw(tick);assert.equal(u.frMoving.value,false);}
    draw(11,true);
    draw(12);
    assert.equal(u.frMoving.value,false);
  }finally{actors.forEach(a=>a.release());}
});
