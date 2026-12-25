// tests/exterior-lens-clearance.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {clearLens} from '../src/sightline.js';
import {equipment} from '../src/environment.js';

function fixture({mode='grounded',outside=false,version=39,kind='speakerLeft',x=-.65,z=5,headX=0,headZ=2,headY=.28,bootX=1.6,objects,age=40}={}){
  const floor=outside?-.67:0;
  const p={slot:0,mode,outside,age,x:bootX,z:2};
  const prop={kind,x,z,outside,owner:null,brokenAt:null};
  const m={version,players:[p],objects:objects??[prop]};
  let reads=0;
  const bone=(x,y,z)=>({matrixWorld:{elements:Array(16).fill(0)},updateWorldMatrix(parents,children){
    assert.equal(parents,true);assert.equal(children,false);reads++;
    Object.assign(this.matrixWorld.elements,{12:x,13:y+floor,14:z});
  }});
  const actor={bones:{head:bone(headX,headY,headZ),chest:bone(headX+.4,.32,headZ),pelvis:bone(headX+.8,.24,headZ)}};
  return {m,prop,actor,eye:{x:0,y:2+floor,z:8},focus:{x:0,y:1+floor,z:0},reads:()=>reads};
}
function heightAt(eye,point,prop){
  const x=eye.x-point.x,z=eye.z-point.z;
  const t=((prop.x-point.x)*x+(prop.z-point.z)*z)/(x*x+z*z);
  return point.y+t*(eye.y-point.y);
}
for(const outside of [false,true])for(const mode of ['down','grounded','mat','cover','covered','kickout','peel']){
  test(`${mode} / ${outside?'ringside':'ringless'}: a fixture may hide the head even when the boot ray is clear`,()=>{
    const f=fixture({outside,mode});const before=structuredClone(f.m),floor=outside?-.67:0;
    const legacy={...f.eye};clearLens(f.m,legacy,f.focus);
    const head={x:0,y:.28+floor,z:2},required=equipment.speakerLeft.height+floor+.18;
    assert.ok(heightAt(legacy,head,f.prop)<required,'retain the original occluded ray');
    clearLens(f.m,f.eye,f.focus,[f.actor]);
    assert.ok(heightAt(f.eye,head,f.prop)>=required-1e-12,'fitted head ray must clear the fixture');
    assert.equal(f.eye.x,0);assert.equal(f.eye.z,8);
    assert.ok(f.eye.y-legacy.y<=2.42+1e-12,'existing correction cap');
    assert.deepEqual(f.m,before,'never alter the match or its equipment');
    assert.equal(f.reads(),3);
  });
}
test('same tick seek, new pose and second camera do not reuse a stale landmark',()=>{
  const f=fixture();const eye={...f.eye};
  clearLens(f.m,eye,f.focus,[f.actor]);assert.ok(eye.y>f.eye.y);assert.equal(f.reads(),3);
  const far=fixture({headX:6});const clear={...far.eye};
  clearLens(far.m,clear,far.focus,[far.actor]);assert.deepEqual(clear,far.eye);
  const replay={...f.eye};clearLens(f.m,replay,f.focus,[f.actor]);assert.deepEqual(replay,eye);assert.equal(f.reads(),6);
});
test('multiple fixture tests sample each low landmark once, and preserve the strongest rise',()=>{
  const f=fixture();const lamp={...f.prop,kind:'lampRight',z:5};
  f.m.objects.push(lamp);const original={...f.eye};
  clearLens(f.m,f.eye,f.focus,[f.actor]);
  assert.equal(f.reads(),3);
  const reversed={...original};f.m.objects.reverse();clearLens(f.m,reversed,f.focus,[f.actor]);
  assert.deepEqual(reversed,f.eye);assert.equal(f.reads(),6);
  assert.ok(f.eye.y-original.y<=2.42+1e-12);
});
test('legacy, standing, missing rigs and invalid world coordinates preserve the existing estimate',()=>{
  for(const config of [{version:38},{mode:'ready'},{mode:'attack'},{mode:'thrown'}]){
    const f=fixture(config),expected={...f.eye};clearLens(f.m,expected,f.focus);
    clearLens(f.m,f.eye,f.focus,[f.actor]);assert.deepEqual(f.eye,expected);assert.equal(f.reads(),0);
  }
  const f=fixture(),expected={...f.eye};clearLens(f.m,expected,f.focus);
  clearLens(f.m,f.eye,f.focus,[]);assert.deepEqual(f.eye,expected);
  for(const bone of Object.values(f.actor.bones))bone.updateWorldMatrix=()=>{bone.matrixWorld.elements[12]=NaN;};
  clearLens(f.m,f.eye,f.focus,[f.actor]);assert.deepEqual(f.eye,expected);
});
test('broken, held, flying or nonfixture props and eliminated bodies never sample the rig',()=>{
  for(const changes of [{brokenAt:20},{owner:1},{flight:{}},{kind:'chair'},{kind:'missing'}]){
    const f=fixture();Object.assign(f.prop,changes);const eye={...f.eye};
    clearLens(f.m,f.eye,f.focus,[f.actor]);assert.deepEqual(f.eye,eye);assert.equal(f.reads(),0);
  }
  const f=fixture();f.m.players[0].eliminated=true;const eye={...f.eye};
  clearLens(f.m,f.eye,f.focus,[f.actor]);assert.deepEqual(f.eye,eye);assert.equal(f.reads(),0);
});
test('standing/legacy estimates preserve the air widening and vertical correction',()=>{
  const f=fixture({mode:'thrown',bootX:0});const original={...f.eye};clearLens(f.m,f.eye,f.focus,[f.actor]);
  assert.equal(f.eye.z,original.z+(original.z-f.focus.z)*.095);
  assert.ok(f.eye.y>=original.y+.28);assert.equal(f.reads(),0);
});

test('a near-head obstruction beyond the existing camera budget is capped rather than claiming full clearance',()=>{
  const f=fixture({z:3});const start=f.eye.y;
  clearLens(f.m,f.eye,f.focus,[f.actor]);
  assert.equal(f.eye.y,start+2.42);
  assert.ok(heightAt(f.eye,{x:0,y:.28,z:2},f.prop)<equipment.speakerLeft.height+.18);
});
