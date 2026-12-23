// tests/ringside-picture.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {Color,Vector3} from 'three';
import {blocksView} from '../src/audience.js';
import {observeFrameBudget,frameBudget} from '../src/frame-budget.js';
import {immersivePixelRatio} from '../src/venue-radiance.js';
import {directLights} from '../src/arena-light.js';
import {venues} from '../src/league.js';

test('the ringside fill stays on the fighters as the Cinema shadow box follows them',()=>{
 const rig=()=>({position:new Vector3(),color:new Color()});
 const key={...rig(),target:rig(),shadow:{mapSize:{x:2048},camera:{updateProjectionMatrix(){}}}};
 const arena={key,quality:'cinema',venueId:'dome',rim:rig(),touchDisplay:{matches:false},
   renderer:{shadowMap:{enabled:true}},ambient:{},minimizeMotion:{matches:false}};
 const fill=rig(),players=[{x:6,z:2},{x:7,z:2}];
 const match={version:39,players,tick:1,events:[]};
 for(const quality of ['cinema','auto','performance']){
  arena.quality=quality;
  directLights(arena,match,venues.dome,fill,0,0);
  assert.ok(Math.abs(fill.position.x-6.5-1.72)<1e-6);
  assert.ok(Math.abs(fill.position.z-2-1.88)<1e-6);
 }
});
test('a close spectator clears the foreground without cutting the referee or distant seats',()=>{
 const eye={x:0,y:1.2,z:0},actors=[{x:0,y:1.1,z:6}],fan={x:1.26,y:0,z:1};
 assert.ok(blocksView(fan,eye,actors));
 assert.ok(!blocksView(fan,eye,actors,.39,1.96));
 assert.ok(!blocksView({...fan,x:3},eye,actors));
 assert.ok(!blocksView(fan,eye,[]));
});
test('Cinema keeps its existing detail and Auto preserves pixels and shadows on a slow display',()=>{
 assert.equal(immersivePixelRatio(1280,720,1,2,'cinema',false),1.25);
 assert.equal(immersivePixelRatio(3840,2160,1,2,'cinema',false),1);
 assert.equal(immersivePixelRatio(1280,720,1,2,'cinema',true),1);
 const b=frameBudget();
 const ratio=immersivePixelRatio(1280,720,2,b.cap,'auto',false);
 for(const dt of [...Array(4).fill(.11),...Array(430).fill(.02)]){
  observeFrameBudget(b,dt);
  assert.equal(immersivePixelRatio(1280,720,2,b.cap,'auto',false),ratio);
  assert.equal(b.cap,2);
  assert.equal(b.shadows,true);
 }
});
