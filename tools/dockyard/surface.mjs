// Narrow phase for the selected fitted regions. Refit the same hierarchy
// each tick, then evaluate the finite edges of both triangles. Reuses the
// repository's segment test, independent of the optimizer's 24 hand sites.
import {Box3,Triangle,Vector3} from 'three';
import {inspectHandVolume,volumeFlags} from './skin-volume.js';
import {segmentProbe} from '../segment-triangle-distance.mjs';

const cache=new WeakMap();
function build(items){
  const box=new Box3();
  if(items.length<=4)return {items,box};
  const span=new Box3();
  for(const item of items)span.expandByPoint(item.center);
  const v=span.getSize(new Vector3());
  const axis=v.x>=v.y&&v.x>=v.z?'x':v.y>=v.z?'y':'z';
  items.sort((a,b)=>a.center[axis]-b.center[axis]);
  const half=Math.floor(items.length/2);
  return {box,left:build(items.slice(0,half)),right:build(items.slice(half))};
}

function refit(node,vertex){
  const {box,items,left,right}=node;
  box.makeEmpty();
  if(items){
    for(const {ids,tri,bounds} of items){
      tri.a=vertex(ids[0]);tri.b=vertex(ids[1]);tri.c=vertex(ids[2]);
      bounds.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c);
      box.union(bounds);
    }
  }else box.union(refit(left,vertex)).union(refit(right,vertex));
  return box;
}

function tree(probe,name){
  return indexedTree(probe.region(name));
}

function indexedTree({indices,vertex}){
  let node=cache.get(indices);
  if(!node){
    const items=[];
    for(let k=0;k<indices.length;k+=3){
      // A full skin uses a typed index. Mapping a Vector3 into that
      // storage would coerce it to a scalar during the initial BVH build.
      const ids=[indices[k],indices[k+1],indices[k+2]];
      const tri=new Triangle(...ids.map(vertex));
      items.push({ids,tri,bounds:new Box3(),center:tri.getMidpoint(new Vector3())});
    }
    node=build(items);cache.set(indices,node);
  }
  refit(node,vertex);
  return node;
}

function bound(a,b){
  const x=Math.max(0,a.min.x-b.max.x,b.min.x-a.max.x);
  const y=Math.max(0,a.min.y-b.max.y,b.min.y-a.max.y);
  const z=Math.max(0,a.min.z-b.max.z,b.min.z-a.max.z);
  return x*x+y*y+z*z;
}

export function surfaceDistance(hand,body){
  return searchPair(hand,body,false);
}

// A trial path only asks if two finite surfaces intersect. Skip separated
// bounds in that case and test the remaining edges with the same kernel.
// The small padding only adds comparisons. Only exact zero denotes contact.
function searchPair(hand,body,overlapOnly,facets=false){
  if(overlapOnly&&[hand.box,body.box].some(box=>box.isEmpty()||
     ![...box.min,...box.max].every(Number.isFinite)))throw Error('Invalid contact bounds');
  // Witness arrays are copied before the next edge reuses the probe.
  const probe=segmentProbe();
  let gap=Infinity,witness=null;
  const skip=d2=>overlapOnly?d2>1e-18:d2>=gap*gap;
  function test(a,b,reverse,A,B){
    for(const [p,q] of [[a.a,a.b],[a.b,a.c],[a.c,a.a]]){
      const hit=probe(p,q,b);
      if(hit.distance<gap){
        gap=hit.distance;
        const {first,second,method}=hit;
        witness={from:(reverse?second:first).toArray(),to:(reverse?first:second).toArray(),method};
        if(facets)witness.faces=[A.ids.slice(),B.ids.slice()];
      }
      if(gap===0)return;
    }
  }
  function search(a,b){
    if(skip(bound(a.box,b.box)))return;
    if(a.items&&b.items){
      for(const A of a.items)for(const B of b.items){
        if(skip(bound(A.bounds,B.bounds)))continue;
        test(A.tri,B.tri,false,A,B);
        if(gap===0)return;
        test(B.tri,A.tri,true,A,B);
        if(gap===0)return;
      }
      return;
    }
    const splitA=!a.items&&(b.items||a.box.min.distanceToSquared(a.box.max)>=b.box.min.distanceToSquared(b.box.max));
    const [a1,b1,a2,b2]=splitA?[a.left,b,a.right,b]:[a,b.left,a,b.right];
    if(bound(a1.box,b1.box)<bound(a2.box,b2.box)){search(a1,b1);search(a2,b2);}
    else {search(a2,b2);search(a1,b1);}
  }
  search(hand,body);
  if(overlapOnly)return gap===0;
  if(!Number.isFinite(gap))throw Error('Unresolved surface pair');
  return {...witness,gap,intersection:gap===0};
}

// The local optimizer needs to track the same two material points as it
// perturbs a pose. Keep these face indices out of ordinary contact reports.
export function gripWitnesses(probes,i,k,name){
  const a=probes[i],b=probes[1-i];
  a.update();
  b.update();
  const full=indexedTree(b.skin);
  return {
    aim:searchPair(tree(a,k?'rightHand':'leftHand'),tree(b,name),false,true),
    hand:searchPair(indexedTree(a.armSkin(k,false)),full,false,true),
    arm:searchPair(indexedTree(a.armSkin(k,true)),full,false,true)
  };
}

export function handQuery(probes,i,k,name){
  probes[1-i].update();
  const opponent=tree(probes[1-i],name);
  return ()=>{
    probes[i].update();
    return surfaceDistance(tree(probes[i],k?'rightHand':'leftHand'),opponent);
  };
}

// Only the holder moves while this query is alive. Measure the selected
// patch separately from accidental interference anywhere else on the rival.
export function supportQuery(probes,i,k){
  const a=probes[i],b=probes[1-i];
  b.update();
  const full=indexedTree(b.skin),target=tree(b,'carry');
  function witnesses(){
    a.update();
    return {hand:surfaceDistance(indexedTree(a.armSkin(k,false)),full),
      arm:surfaceDistance(indexedTree(a.armSkin(k,true)),full)};
  }
  return {
    witnesses,
    crossings(){
      a.update();
      return {handHit:searchPair(indexedTree(a.armSkin(k,false)),full,true),
        armHit:searchPair(indexedTree(a.armSkin(k,true)),full,true)};
    },
    gap(){
      a.update();
      return surfaceDistance(tree(a,k?'rightHand':'leftHand'),target).gap;
    },
    check(){
      const {hand,arm}=witnesses();
      return {handM:hand.gap,armM:arm.gap};
    }
  };
}

export function narrowPhase(probes,geometry){
  probes.forEach(p=>p.update());
  return geometry.flatMap((g,i)=>g.hands.map(({name,side})=>{
    const hit=surfaceDistance(tree(probes[i],side===-1?'leftHand':'rightHand'),tree(probes[1-i],name));
    return {slot:i,name,side,...hit};
  }));
}

function fittedContacts(actors,probes,geometry){
  // narrowPhase refits both probes on the same evaluated pose first.
  return narrowPhase(probes,geometry).map(hit=>{
    const {slot,side}=hit,arm=actors[slot].contacts[Number(side>0)].arm;
    return {...hit,volume:inspectHandVolume(probes[1-slot].skin,arm)};
  });
}

export function* checkSurfaces(ep,base,track,applyPose){
  const {actors,probes,cache,rigs}=base,summary={},frames=[];
  for(const [t,row] of ep.frames.entries()){
    const frame=track.frames[t];
    if(!frame.geometry.some(g=>g.hands.length)){frames.push([]);continue;}
    cache.restore(row.snapshot);
    const originals=row.surfaces??=fittedContacts(actors,probes,row.geometry);
    actors.forEach((a,i)=>applyPose(a,rigs[i],frame.local[i]));
    const fitted=fittedContacts(actors,probes,frame.geometry);
    if(fitted.length!==originals.length)throw Error('Bearing windows differ');
    frames.push(fitted.map((hit,j)=>{
      const {slot,name,side}=hit,old=originals[j];
      if(slot!==old.slot||name!==old.name||side!==old.side)throw Error('Grip mapping differs');
      const r=summary[name]??={pairs:0,beforeMaxM:0,afterMaxM:0,beforeIntersections:0,
        afterIntersections:0,newIntersectionTicks:[],worstTick:t};
      r.pairs++;
      if(old.intersection)r.beforeIntersections++;
      if(hit.intersection)r.afterIntersections++;
      if(hit.intersection&&!old.intersection)r.newIntersectionTicks.push(t);
      r.beforeMaxM=Math.max(old.gap,r.beforeMaxM);
      if(hit.gap>r.afterMaxM){r.worstTick=t;r.afterMaxM=hit.gap;}
      return {slot,name,side,old,hit};
    }));
    yield (t+1)/track.frames.length;
  }
  const pairs=frames.flat();
  for(const [name,s] of Object.entries(summary)){
    const subset=pairs.filter(r=>r.name===name);
    s.volume={before:volumeFlags(subset.map(r=>r.old)),after:volumeFlags(subset.map(r=>r.hit))};
  }
  return {frames,summary,basis:'Finite triangle gap on regional subsets. Wrist and palm winding on complete indexed skin. Distances to the nearest surface do not measure force.'};
}
