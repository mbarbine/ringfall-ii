import test from 'node:test';
import assert from 'node:assert/strict';
import {watchGraphics,roomGraphicsReport,captureGraphics} from './browser/room-graphics-observer.mjs';

function page(){
  const listeners=new Map(),view={on:(type,f)=>listeners.set(type,f)};
  const observed=watchGraphics(view);
  listeners.get('console')({text:()=>'GL_OUT_OF_MEMORY private-console'});
  listeners.get('console')({text:()=>'shader error private-detail'});
  listeners.get('pageerror')({message:'THREE.WebGLRenderer: Error creating WebGL context. private-fault'});
  listeners.get('console')({text:()=>'Context Lost.'});
  return {view,observed};
}

test('room evidence contains graphics categories and clock counts only, even on a failed opening',()=>{
  const {observed}=page();
  const room={seat:1,connections:1,latest:{tick:1786,players:['private-name']},samples:779,
    errors:['private-error'],url:'private-invite',transport:[{detail:'private-detail'}]};
  const data={hidden:false,unavailable:true,title:'private-title',
    counts:{webglcontextcreationerror:2,webglcontextlost:0,webglcontextrestored:0,extra:'private-event'}};
  const result=roomGraphicsReport(observed,room,data);
  assert.deepEqual(result,{console:{memory:1,creation:1,loss:1,shader:1},seat:1,connections:1,
    samples:779,lastTick:1786,overlay:'unavailable',creation:2,lost:0,restored:0});
  result.console.memory=0;
  assert.equal(observed.read().memory,1);
  assert.ok(!JSON.stringify(roomGraphicsReport(observed,{...room,seat:'private',samples:'private',
    latest:{tick:'private'}},{counts:{webglcontextlost:'private'}})).includes('private'));
});

test('a closed peer exposes the last room clock without a page read or error message',async()=>{
  const {view,observed}=page();
  view.evaluate=()=>Promise.reject(Error('private-failure'));
  const r=await captureGraphics(view,observed,{seat:0,latest:{tick:461},samples:38});
  assert.equal(r.overlay,'unreadable');
  assert.equal(r.lastTick,461);
  assert.equal(r.creation,null);
  assert.equal(r.console.creation,1);
  assert.ok(!JSON.stringify(r).includes('private'));
});
