import {test} from 'node:test';
import assert from 'node:assert/strict';
import {preload,fittedActor} from '../../tools/grip-continuity.mjs';
import {simulate} from '../../tools/dockyard/episode.js';
import {finish,bakeBase,fitTrack,applyPose} from '../../tools/dockyard/native.js';
import {quarterAt,inspectInterval} from '../../tools/dockyard/interval.js';
import {betweenPoses} from '../../tools/dockyard/support-sweep.mjs';
import {supportQuery} from '../../tools/dockyard/surface.mjs';
import {inspectHandVolume} from '../../tools/dockyard/skin-volume.js';

test('quarter steps preserve the recorded endpoints and clamp the final tick',()=>{
  assert.deepEqual(quarterAt(2,3,1,4),{tick:3,quarter:0});
  assert.deepEqual(quarterAt(3,0,-1,4),{tick:2,quarter:3});
  assert.deepEqual(quarterAt(0,0,-1,4),{tick:0,quarter:0});
  assert.deepEqual(quarterAt(3,0,1,4),{tick:3,quarter:0});
  for(const args of [[0,1,0,1],[3,1,0,4],[4,0,0,4],[1,4,0,4],[2,NaN,0,4],[2,.5,0,4],[1,3,Infinity,4]])
    assert.throws(()=>quarterAt(...args),/Invalid pose interval/);
});

test('the paused hand view matches the fitted sweep and releases its temporary poses',async()=>{
  const ids=['chad','dale'];
  await preload(ids);
  const actors=ids.map(fittedActor);
  try{
    const ep=simulate({ids,seat:1,approach:true}),base=finish(bakeBase(ep,actors));
    const {frames}=finish(fitTrack(ep,base,null));
    const authority=()=>JSON.stringify(ep.frames.map(r=>[r.match,r.commands,r.events]));
    const locals=()=>JSON.stringify(frames.map(r=>r.local));
    const start=authority(),clip=locals(),snapshot=base.cache.save(),fits=actors.map(a=>a.qualification);
    const t=frames.find(f=>f.geometry[1].hands.some(h=>h.name==='carry')).tick;
    const half=inspectInterval(ep,base,frames,t,2);
    assert.deepEqual(base.cache.save(),snapshot);
    actors.forEach((a,i)=>assert.equal(a.qualification,fits[i]));
    assert.deepEqual(half.contacts.map(c=>[c.slot,c.side]),[[1,-1],[1,1]]);
    assert.deepEqual(inspectInterval(ep,base,frames,frames.length-1,0).local,frames.at(-1).local);
    assert.deepEqual(inspectInterval(ep,base,ep.frames,t,0).local,ep.frames[t].local);
    assert.deepEqual(inspectInterval(ep,base,frames,t,2),half);
    const mismatch=frames.slice();
    mismatch[t+1]=frames[t];
    assert.throws(()=>inspectInterval(ep,base,mismatch,t,1),/Unmatched fitted/);
    const broken=frames.slice();
    broken[t]={...frames[t],local:[frames[t].local[0],{...frames[t].local[1],id:'other'}]};
    assert.throws(()=>inspectInterval(ep,base,broken,t,0),/Wrong fitted playback/);
    assert.deepEqual(base.cache.save(),snapshot);
    actors.forEach((a,i)=>assert.equal(a.qualification,fits[i]));
    assert.equal(authority(),start);
    assert.equal(locals(),clip);
    actors.forEach((actor,i)=>{
      const pose=betweenPoses(frames[t].local[i],frames[t+1].local[i],.5);
      assert.deepEqual(half.local[i],pose);
      applyPose(actor,base.rigs[i],pose);
    });
    for(const [k,c] of half.contacts.entries()){
      const {armM,handM}=supportQuery(base.probes,1,k).check();
      assert.equal(c.armM,armM);assert.equal(c.handM,handM);
      assert.equal(c.gap,Math.min(armM,handM));
      assert.equal(c.intersection,c.gap===0);
      assert.equal(c.from.length,3);assert.equal(c.to.length,3);
      const volume=inspectHandVolume(base.probes[0].skin,actors[1].contacts[k].arm);
      assert.deepEqual(c.volume,volume);
      assert.equal(c.state==='clear',!volume.uncertain&&!volume.buried&&c.gap>0);
    }
  }finally{actors.forEach(a=>a.release());}
});
