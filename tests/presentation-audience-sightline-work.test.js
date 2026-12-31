// tests/presentation-audience-sightline-work.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {blocksView} from '../src/audience.js';

// Exact narrow-phase oracle, including foreground protection and height clipping.
function reference(p,eye,targets,radius=.78,height=2.38){
  const x=p.x-eye.x,z=p.z-eye.z;
  const bottom=(p.level??p.y)-eye.y-.08,top=bottom+height+.16;
  if(radius>=.75 && targets.length && bottom<.4 && top>-.4 &&
     x*x+z*z<(radius+1.15)**2 && targets.some(t=>!t.eliminated))return true;
  for(const target of targets){
    if(target.eliminated)continue;
    const dx=target.x-eye.x,dz=target.z-eye.z;
    const dy=(target.y??((target.outside?-.67:0)+.13))-eye.y;
    let lo=0,hi=1;
    if(Math.abs(dy)<1e-6){
      if(bottom>0 || top<0)continue;
    }else{
      lo=Math.max(0,(dy>0?bottom:top)/dy);
      hi=Math.min(1,(dy>0?top:bottom)/dy);
      if(lo>hi)continue;
    }
    const along=(x*dx+z*dz)/(dx*dx+dz*dz||1);
    const t=Math.max(lo,Math.min(hi,along));
    const lateral=x-dx*t,depth=z-dz*t;
    const width=radius+t*.25;
    if(lateral*lateral+depth*depth<width*width)return true;
  }
  return false;
}

test('distant seats do not evaluate any landmark heights',()=>{
  let reads=0;
  const eye={x:0,y:2,z:0};
  const targets=Array.from({length:28},(_,i)=>({x:2+i/14,z:-3+i/14,get y(){reads++;return 1;}}));
  assert.equal(blocksView({x:12,y:0,z:6},eye,targets,.83,2.78),false);
  assert.equal(reads,0);
});

test('foreground fan protection, officials and empty views remain distinct',()=>{
  const eye={x:0,y:1,z:0},p={x:1.4,y:0,z:0},target={x:0,y:1,z:5};
  assert.equal(blocksView(p,eye,[target],.83),true);
  assert.equal(blocksView(p,eye,[target],.39),false);
  assert.equal(blocksView(p,eye,[],.83),false);
  assert.equal(blocksView(p,eye,[{...target,eliminated:true}],.83),false);
});

test('vertical, coincident, grazing and reverse rays preserve exact outcomes',()=>{
  const eye={x:0,y:1,z:0};
  for(const target of [{x:0,y:4,z:0},{x:0,y:1,z:0},{x:5,y:1,z:0},{x:-5,y:-2,z:0},{x:4,z:4,outside:true}]){
    for(const x of [-6,-5,-1.03,-.83,0,.83,1.03,5,6])for(const z of [-2,-.83,0,.83,2])for(const y of [-2,0,1,3])for(const radius of [.39,.83]){
      const p={x,y,z};assert.equal(blocksView(p,eye,[target],radius),reference(p,eye,[target],radius));
    }
  }
});

test('seeded mixed camera and gallery layouts retain every visibility decision',()=>{
  let seed=0x1234abcd;
  const draw=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const spread=(a,b)=>a+(b-a)*draw();
  for(let i=0;i<20000;i++){
    const eye={x:spread(-14,14),y:spread(.1,10),z:spread(-14,14)};
    const p={x:spread(-25,25),y:spread(-1,8),z:spread(-25,25)};
    if(i%3===0)p.level=spread(-1,7);
    const targets=Array.from({length:i%29},(_,j)=>({x:spread(-10,10),z:spread(-10,10),y:j%5===0?undefined:spread(-1,4),outside:j%3===0,eliminated:j%11===0}));
    const radius=[.39,.78,.83][i%3],height=[1.96,2.35,2.78][i%3];
    assert.equal(blocksView(p,eye,targets,radius,height),reference(p,eye,targets,radius,height),`case ${i}`);
  }
});

test('inputs and spectator target ordering are never mutated',()=>{
  const p=Object.freeze({x:4,y:0,z:4}),eye=Object.freeze({x:0,y:2,z:0}),targets=Object.freeze([Object.freeze({x:6,y:1,z:6}),Object.freeze({x:-3,z:8,outside:true})]);
  assert.equal(blocksView(p,eye,targets),reference(p,eye,targets));
});
