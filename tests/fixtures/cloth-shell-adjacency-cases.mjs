// tests/fixtures/cloth-shell-adjacency-cases.mjs
// Keep the original solver reference reproducible without embedding its code.
import {createHash} from 'node:crypto';

const crossing=[[-.042,0,-.04],[.041,0,-.04],[0,0,.04],
  [0,-.024,-.067],[0,.022,-.067],[0,.012,.071]];
const baseFaces=[[0,1,2],[3,4,5]];
const digest=array=>createHash('sha256').update(Buffer.from(array.buffer,array.byteOffset,array.byteLength)).digest('hex');

function make(solver,{points=crossing,faces=baseFaces,representatives,lining=[],restPoints}={}){
  const world=Float32Array.from(points.flat()),rest=Float32Array.from((restPoints??points).flat());
  if(!restPoints)for(const vertex of [3,4,5])rest[vertex*3]+=.8;
  const inside=new Uint8Array(points.length);
  for(const vertex of lining)inside[vertex]=1;
  const graph={rep:Uint32Array.from(representatives??points.map((_,i)=>i))};
  return {world,resolve:solver({world,rest,inside,graph},{index:{array:Uint32Array.from(faces.flat())}})};
}
function snapshot({world,resolve},passes=3,refit){
  const retries=[];
  const contacts=resolve(passes,refit?(...args)=>{
    retries.push({args,worldSha256:digest(world)});refit(world,...args);
  }:undefined);
  return {contacts,retries,worldSha256:digest(world)};
}

export const shellAdjacencyCases=[
  {name:'shared-fan-rewind',run(solver){
    const points=[...crossing,[-.042,0,.04],[-.06,0,-.02]];
    const state=make(solver,{points,faces:[[0,1,2],[0,2,6],[0,6,7],[3,4,5]]});
    const start=state.world.slice(),records=[snapshot(state,12),snapshot(state,2)];
    state.world.set(start);records.push(snapshot(state,12));
    return records;
  }},
  {name:'raw-distinct-sewn-representative',run(solver){
    const state=make(solver,{representatives:[0,1,2,0,4,5]});
    return [snapshot(state,10),snapshot(state,2)];
  }},
  {name:'lining-repeated-indices-empty-exterior',run(solver){
    const points=[...crossing,[.002,0,.003]],faces=[...baseFaces,[0,0,1],[0,2,6]];
    return [[],[6],[0,3]].map(lining=>{
      const state=make(solver,{points,faces,lining});
      return {lining,records:[snapshot(state,10),snapshot(state,2)]};
    });
  }},
  {name:'64-and-65-incidence-fallback',run(solver){
    return [64,65].map(count=>{
      const points=[[0,0,0]],faces=[];
      // A square fan avoids platform trigonometry in the exact-byte fixture.
      for(let i=0;i<count;i++){
        const phase=4*i/count,side=Math.floor(phase),t=phase-side;
        points.push(side===0?[.045,0,-.045+.09*t]:side===1?[.045-.09*t,0,.045]:
          side===2?[-.045,0,.045-.09*t]:[-.045+.09*t,0,-.045]);
      }
      for(let i=0;i<count;i++)faces.push([0,i+1,(i+1)%count+1]);
      const first=points.length;
      points.push(...crossing.slice(3));faces.push([first,first+1,first+2]);
      const restPoints=points.map(point=>point.slice());
      for(let i=first;i<points.length;i++)restPoints[i][0]+=.8;
      const state=make(solver,{points,faces,restPoints});
      return {incidences:count,records:[snapshot(state,3),snapshot(state,2)]};
    });
  }},
  {name:'retry-and-rollback',run(solver){
    const state=make(solver);
    return [snapshot(state,1,world=>{
      for(let i=10;i<world.length;i+=3)world[i]+=.0245;
    }),snapshot(state,1)];
  }},
];
