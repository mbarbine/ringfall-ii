import test from 'node:test';
import assert from 'node:assert/strict';
import {betweenPoses,sweepGrip} from '../../tools/dockyard/support-sweep.mjs';

function pose(x=0,q=[0,0,0,1]){
  const joint={p:[x,0,0],q};
  return {id:'chad',root:joint,pivot:joint,bones:[q],morphs:[{name:'grimace',weights:[x,1-x]}]};
}

test('the subframe audit follows the short arc with the original rig and interpolates facial weights',()=>{
  const a=pose(),b=pose(1,[0,-Math.SQRT1_2,0,-Math.SQRT1_2]);
  const raw=JSON.stringify([a,b]),m=betweenPoses(a,b,.5);
  assert.deepEqual(m.root.p,[.5,0,0]);
  assert.deepEqual(m.pivot.p,m.root.p);
  assert.deepEqual(m.root.q,m.bones[0]);
  assert.ok(Math.abs(m.root.q[1]-Math.sin(Math.PI/8))<1e-12);
  assert.ok(Math.abs(m.root.q[3]-Math.cos(Math.PI/8))<1e-12);
  assert.deepEqual(m.morphs,[{name:'grimace',weights:[.5,.5]}]);
  m.bones[0][0]=99;m.root.p[0]=2;m.morphs[0].weights[1]=12;
  assert.equal(JSON.stringify([a,b]),raw);
});

test('missing, malformed or incompatible local transforms cannot produce a sampled pass',()=>{
  for(const u of [0,1,1.01,NaN,-.2,'0.5'])assert.throws(()=>betweenPoses(pose(),pose(),u));
  for(const b of [{...pose(),id:'dale'},{...pose(),bones:[]},{...pose(),morphs:[]},
    {...pose(),morphs:[{name:'blink',weights:[0,1]}]},pose(0,[0,0,0,0]),pose(0,[0,0,0,NaN]),
    pose(0,[1,1,0]),pose(Infinity)])assert.throws(()=>betweenPoses(pose(),b,.25));
});

const limits={start:4,first:6,last:8,end:9};
const ok={gap:.001,handM:.0002,armM:.004,wristHeld:false,palmHeld:false,added:false,clear:true};

test('quarter ticks inspect both joins, count both hands and separate additions from inherited overlaps',()=>{
  const ticks=[];
  const r=sweepGrip(limits,(t,u)=>{
    const when=t+u;
    ticks.push(when);
    const left=when===3.25?{...ok,handM:0}:when===6.5?{...ok,palmHeld:true}:ok;
    const right=when===7.75?{...ok,gap:.0041,clear:false}:when===9.75?{...ok,armM:0,added:true}:ok;
    return [left,right];
  });
  assert.equal(ticks.length,21);
  assert.equal(ticks.at(0),3.25);assert.equal(ticks.at(-1),9.75);
  assert.equal(r.loaded,12);assert.equal(r.transitions,30);
  assert.equal(r.loadedFailures,2);assert.equal(r.maxGapM,.0041);
  assert.equal(r.addedOverlaps,1);assert.equal(r.transitionOverlaps,2);
  assert.deepEqual(r.occupied.map(p=>[p.tick,p.side,p.added]),[[3.25,-1,false],[9.75,1,true]]);
  assert.deepEqual(r.problems.map(p=>[p.tick,p.side,p.loaded]),[[6.5,-1,true],[7.75,1,true],[9.75,1,false]]);
});

test('a missing hand, incomplete sign or invalid interval stops the observer',()=>{
  for(const values of [[ok],[ok,ok,ok],[ok,{...ok,gap:NaN}],[ok,{...ok,handM:-.1}],
    [ok,{...ok,added:null}],[{...ok,palmHeld:undefined},ok]])
    assert.throws(()=>sweepGrip(limits,()=>values));
  for(const changes of [{first:8},{end:7},{start:0},{start:2.5},{first:3}])
    assert.throws(()=>sweepGrip({...limits,...changes},()=>[ok,ok]));
});
