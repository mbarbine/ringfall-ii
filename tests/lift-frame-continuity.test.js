// tests/lift-frame-continuity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,PerspectiveCamera} from 'three';
import {liftFrame,clearance} from '../src/framing.js';
function actor(x,y,foot){
 const bones={};
 for(const [name,height] of Object.entries({head:y+.8,pelvis:y,leftHand:y+.4,rightHand:y+.3,leftFoot:foot,rightFoot:foot}))
  bones[name]={getWorldPosition:p=>p.set(x,height,0)};
 return {bones};
}
for(const aspect of [16/9,9/16,1])test('Continuous hoist across belt height '+aspect,()=>{
 let previous;
 for(const dy of [-.01,-.001,0,.001,.01]){
  const pair=[actor(-.4,1,.04),actor(.4,1.7,1.7+dy)];
  const eye=new Vector3(),target=new Vector3();
  liftFrame(...pair,target,eye,aspect,0,.5,true);
  const camera=new PerspectiveCamera(36,aspect,.01,100);
  camera.position.copy(eye);camera.lookAt(target);
  clearance(camera,pair,1/60,0,false,.65);
  camera.updateMatrixWorld(true);
  if(previous)assert.ok(camera.position.distanceTo(previous)<.04);
  previous=camera.position.clone();
  for(const a of pair)for(const bone of Object.values(a.bones)){
   const p=bone.getWorldPosition(new Vector3()).project(camera);
   assert.ok(Math.abs(p.x)<.89&&p.y<.65&&p.y>-.79);
  }
 }
});
