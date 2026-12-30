import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry,Object3D,Vector3} from 'three';
import {skinPoint,inspectHandVolume,volumeFlags} from '../../tools/dockyard/skin-volume.js';
import {takeHolds} from '../../src/motion-lab-matching.js';

function cube(){
  const box=new BoxGeometry(2,2,2),positions=box.getAttribute('position');
  const points=Array.from({length:positions.count},(_,i)=>new Vector3().fromBufferAttribute(positions,i));
  const indices=Array.from(box.index.array);
  box.dispose();
  return {indices,vertex:i=>points[i]};
}

test('winding separates a contained marker from an equally distant external one in either orientation',()=>{
  const mesh=cube();
  for(let i=0;i<2;i++){
    const inside=skinPoint(mesh,new Vector3(.75,0,0));
    const outside=skinPoint(mesh,new Vector3(1.25,0,0));
    assert.equal(inside.state,'inside');assert.equal(outside.state,'outside');
    assert.equal(inside.distanceM,.25);
    assert.equal(outside.distanceM,.25);
    assert.ok(Math.abs(Math.abs(inside.winding)-1)<1e-10);
    assert.deepEqual(inside.nearest,[1,0,0]);
    assert.deepEqual(outside.nearest,[1,0,0]);
    mesh.indices.reverse();
  }
});

test('the boundary and missing panels cannot be reported as clear hand contact',()=>{
  const mesh=cube();
  for(const p of [new Vector3(0,1,0),new Vector3(1,1,1),new Vector3(-1.00001,0,0)])
    assert.equal(skinPoint(mesh,p).state,'boundary');
  mesh.indices.splice(0,6);
  assert.equal(skinPoint(mesh,new Vector3()).state,'uncertain');
  assert.throws(()=>skinPoint(mesh,new Vector3(NaN,0,0)),/Non-finite/);
  mesh.indices.splice(0,1);
  assert.throws(()=>skinPoint(mesh,new Vector3()),/indexed/);
  assert.throws(()=>skinPoint({indices:[0,0,0],vertex:mesh.vertex},new Vector3()),/Inconclusive/);
});

test('a wrist outside the skin cannot hide a buried palm with a nonzero regional gap',()=>{
  const tip=new Object3D(),finger=new Object3D();
  tip.position.x=1.02;finger.name='leftMiddle1';finger.position.x=-.1;tip.add(finger);
  const v=inspectHandVolume(cube(),{tip});
  assert.equal(v.wrist.state,'outside');assert.equal(v.palm.state,'inside');
  assert.ok(Math.abs(v.deepestM-.038)<1e-9);
  const hit={intersection:false,volume:v};
  assert.deepEqual(volumeFlags([hit,{...hit,intersection:true}]),
    {samples:2,buried:2,uncertain:0,missed:1,peakM:v.deepestM});
  assert.throws(()=>volumeFlags([{}]),/Missing/);
});

test('a local synthetic calibration never waives unresolved performer contacts',()=>{
  const carry={afterMaxM:.002,newIntersectionTicks:[],volume:{after:{buried:1,uncertain:0}}};
  const track={surfaces:{summary:{carry}},comparison:{holds:[]},
    metrics:{guideActorTicks:24,support:{penetrationM:0}}};
  const take={header:{source:'engine-simulation'},summary:{confidence:.98,paired:120},ep:{both:119}};
  assert.deepEqual(takeHolds(take,track),[]);
  take.header.source='authorized-video';
  assert.deepEqual(takeHolds(take,track),['unresolved hand contact']);
  carry.volume.after={buried:0,uncertain:1};
  assert.deepEqual(takeHolds(take,track),['unresolved hand contact']);
  carry.volume.after.uncertain=0;
  assert.deepEqual(takeHolds(take,track),[]);
  delete carry.volume;
  assert.deepEqual(takeHolds(take,track),['unresolved hand contact']);
});
