// Exercise the current WebGL path, including renderer metadata and the
// physical backing store. A separate browser case measures real DOM writes.
import assert from 'node:assert/strict';
import test from 'node:test';
import {Arena} from '../src/arena.js';

function surface(t){
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'devicePixelRatio');
  Object.defineProperty(globalThis,'devicePixelRatio',{configurable:true,writable:true,value:1});
  t.after(()=>{
    if(descriptor)Object.defineProperty(globalThis,'devicePixelRatio',descriptor);
    else delete globalThis.devicePixelRatio;
  });
  const writes=[];
  const canvas={clientWidth:1280,clientHeight:800,width:300,height:150};
  let ratio=1,width=300,height=150,resets=0,projections=0;
  const data={
    canvas,quality:'cinema',pixelCap:2,immersiveLook:true,touchDisplay:{matches:false},
    camera:{updateProjectionMatrix:()=>projections++},
    renderer:{
      xr:{isPresenting:false},
      getSize:v=>v.set(width,height),getPixelRatio:()=>ratio,
      setDrawingBufferSize(w,h,dpr){
        writes.push([w,h,dpr]);
        width=w;height=h;ratio=dpr;
        canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr);
      }
    },
    resetFrameMetrics:()=>resets++
  };
  return {data,canvas,writes,resize:()=>Arena.prototype.resize.call(data),stats:()=>[resets,projections]};
}

test('same-size opening, observer and configuration keep the submitted arena buffer',t=>{
  const {data,canvas,writes,resize,stats}=surface(t);
  resize();resize();resize();
  assert.deepEqual(writes,[[1280,800,1.25]]);
  assert.deepEqual([canvas.width,canvas.height],[1600,1000]);
  assert.equal(data.viewHeight,800);
  assert.equal(data.camera.aspect,1.6);
  assert.deepEqual(stats(),[1,3]);
  data.reviewStill=true;data.poseTick=23;
  resize();
  assert.equal(data.poseTick,null);
  assert.equal(writes.length,1);
  globalThis.devicePixelRatio=2;
  data.pixelCap=1;
  resize();
  assert.deepEqual(writes[1],[1280,800,1.5]);
  data.poseTick=48;
  resize();
  assert.equal(data.poseTick,null);
  assert.equal(writes.length,2);
});

test('rotation and a new density never size the old viewport at the new ratio',t=>{
  const {data,canvas,writes,resize,stats}=surface(t);
  resize();
  canvas.clientWidth=721;canvas.clientHeight=1233;
  globalThis.devicePixelRatio=2;
  resize();
  assert.deepEqual(writes,[[1280,800,1.25],[721,1233,2]]);
  assert.deepEqual([canvas.width,canvas.height],[1442,2466]);
  assert.equal(data.camera.aspect,721/1233);
  canvas.width=1;
  resize();
  assert.equal(canvas.width,1442);
  assert.equal(writes.length,3);
  assert.deepEqual(stats(),[3,3]);
});

test('physical equality never conceals a changed logical viewport or a fractional pixel cap',t=>{
  const {data,canvas,writes,resize,stats}=surface(t);
  resize();
  data.immersiveLook=false;
  canvas.clientWidth=1600;canvas.clientHeight=1000;
  resize();
  assert.deepEqual(writes.at(-1),[1600,1000,1]);
  assert.deepEqual(stats(),[1,2]);
  data.pixelCap=.9999;
  resize();resize();
  assert.deepEqual([canvas.width,canvas.height],[1599,999]);
  assert.deepEqual(stats(),[2,4]);
  assert.equal(writes.length,3);
});

test('an absent layout, spatial display and external presentation have their own sizing policy',t=>{
  const {data,canvas,writes,resize,stats}=surface(t);
  canvas.clientHeight=0;resize();
  canvas.clientHeight=720;data.renderer.xr.isPresenting=true;resize();
  let seen;
  data.presentation={resize:a=>{seen=a;}};
  resize();
  assert.equal(seen,data);
  assert.deepEqual(stats(),[0,0]);
  assert.deepEqual(writes,[]);
});
