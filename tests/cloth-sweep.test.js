// tests/cloth-sweep.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {Matrix4} from 'three';
import {sweepShell,sweepPair,volumeRoots} from '../src/cloth-sweep.js';
import {shellContacts} from '../src/cloth-shell.js';

function pair(a,b,{lining=false,seam=false,frame}={}){
  const world=Float32Array.from([...a,...b]);
  const geometry={index:{array:[0,1,2,3,4,5]}};
  const inside=new Uint8Array(6);
  if(lining)inside[3]=1;
  const mesh={world,inside,frame,rest:world.slice(),graph:{rep:[0,1,2,seam?0:3,4,5]}};
  const sweep=sweepShell(mesh,geometry),endpoints=shellContacts(mesh,geometry);
  const start=world.slice();
  assert.equal(sweep(7),0);
  function cross(dt=1){
    world.set(start);
    for(let i=0;i<18;i+=3)world[i+1]*=-1;
    assert.equal(endpoints(),0);
    return sweep(7+dt);
  }
  return {world,sweep,cross};
}
const a=[-.06,-.011,-.06,.06,-.011,-.06,0,-.011,.06];
const b=[-.02,.011,-.02,.02,.011,-.02,0,.011,.02];

test('a cubic can cross twice without reversing its endpoint signs',()=>{
  const roots=[];
  volumeRoots(1,0,-.8125,.1875,x=>roots.push(x));
  assert.equal(roots.length,2);
  assert.ok(Math.abs(roots[0]-.25)<1e-8&&Math.abs(roots[1]-.75)<1e-8);
});
test('a sleeve crossing a larger panel between clean poses stays on the entry side',()=>{
  const {cross,world}=pair(a,b);
  assert.ok(cross()>0);
  const height=i=>world[i+1];
  for(const i of [9,12,15]){
    const x=world[i],z=world[i+2],u=(z+.06)/.12,v=(x+.06-.06*u)/.12;
    assert.ok(height(i)>=(1-u-v)*height(0)+v*height(3)+u*height(6)-1e-6,world.join(','));
  }
  const corrected=world.slice();
  cross();
  assert.deepEqual(world,corrected);
});
test('two crossed strips exchange sides with all vertices outside the opposite panel',()=>{
  const {cross,world}=pair([-.08,-.01,-.006,.08,-.01,-.006,.065,-.01,.006],
    [-.006,.01,-.08,-.006,.01,.08,.006,.01,.065]);
  assert.ok(cross(.5)>0);
  assert.ok(world[1]+world[4]<world[10]+world[13]);
});
test('common translation, sewn neighbours, lining, rewinds and camera cuts carry no impulse',()=>{
  for(const options of [{lining:true},{seam:true}])assert.equal(pair(a,b,options).cross(),0);
  for(const delta of [0,-.5,12])assert.equal(pair(a,b).cross(delta),0);
  const {world,sweep}=pair(a,b);
  for(let k=1;k<18;k+=3)world[k]+=.09;
  assert.equal(sweep(10),0);
});


test('the two cloth panels follow a common half turn without collapsing across the pivot',()=>{
  const frame=new Matrix4();
  const {world,sweep}=pair(a,b,{frame});
  frame.makeRotationX(Math.PI);
  for(let i=0;i<18;i+=3){world[i+1]*=-1;world[i+2]*=-1;}
  const target=world.slice();
  assert.equal(sweep(8),0);
  assert.deepEqual(world,target);
});

test('coplanar cloth edges meet during a sideways pass with clear endpoints',()=>{
  const {world,sweep}=pair([-.014,0,0,-.01,0,.004,-.006,0,0],[.006,0,.003,.014,0,.003,.01,0,-.001]);
  for(let k=0;k<18;k+=3)world[k]*=-1;
  assert.ok(sweep(8)>0);
});

// Both garments start their own vertex and seam numbering at zero.
function outfit(vertices){
  const world=Float32Array.from(vertices);
  const mesh={world,rest:world.slice(),frame:new Matrix4(),inside:new Uint8Array(3),graph:{rep:[0,1,2]}};
  mesh.sweep=sweepShell(mesh,{index:{array:[0,1,2]}});
  mesh.sweep(7);
  return mesh;
}
test('two moving outfits share an impact even when both finish clear in their own frames',()=>{
  const x=outfit(a),y=outfit(b),solve=sweepPair(x,y);
  function draw(time){
    for(const [mesh,vertices,dy] of [[x,a,.044],[y,b,-.044]]){
      mesh.frame.makeTranslation(0,dy,0);
      mesh.world.set(vertices);
      for(let i=1;i<9;i+=3)mesh.world[i]+=dy;
      mesh.sweep(time,true);
    }
    return solve();
  }
  assert.ok(draw(7.5)>0);
  for(const i of [0,3,6]){
    const u=(y.world[i+2]+.06)/.12,v=(y.world[i]+.06-.06*u)/.12;
    const surface=(1-u-v)*x.world[1]+v*x.world[4]+u*x.world[7];
    assert.ok(y.world[i+1]>=surface-1e-6);
    assert.ok(x.world[i+1]<.033&&y.world[i+1]>-.033);
  }
  const first=[x.world.slice(),y.world.slice()];
  assert.ok(draw(7.5)>0);
  assert.deepEqual([x.world,y.world],first);
  assert.equal(draw(6),0);
  assert.equal(draw(15),0);
});

test('different outfits catch edge crossings, ignore common travel and require a shared interval',()=>{
  const x=outfit([-.08,-.01,-.006,.08,-.01,-.006,.065,-.01,.006]);
  const y=outfit([-.006,.01,-.08,-.006,.01,.08,.006,.01,.065]);
  const solve=sweepPair(x,y);
  for(const m of [x,y]){
    for(let k=1;k<9;k+=3)m.world[k]+=.1;
    m.sweep(8);
  }
  assert.equal(solve(),0);
  for(const m of [x,y]){
    for(let k=1;k<9;k+=3)m.world[k]=.2-m.world[k];
    m.sweep(9);
  }
  assert.ok(solve()>0);
  assert.ok(x.world[1]+x.world[4]<y.world[1]+y.world[4]);
  x.sweep(9.5);
  x.sweep(10);y.sweep(10);
  assert.equal(solve(),0);
});
