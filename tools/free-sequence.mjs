// tools/free-sequence.mjs
import assert from 'node:assert/strict';
import {scene,slamTake} from './climb-sequence.mjs';
import {freePolicy,jumps,supports} from '../src/support-map.js';
const options={traversal:freePolicy};

export function climbStart(venue,kind,slot=0,second=null,card=options){
  const s=scene(venue,'table',slot,false,card);
  const stand=(f,name)=>{
    const p=supports(s.m).find(o=>o.kind===name);
    if(f.outside && name==='pallet')Object.assign(f,{x:p.cx-p.rx-.52,z:p.cz,angle:Math.PI/2});
    else Object.assign(f,{x:p.cx,z:p.cz+p.rz+.55,angle:Math.PI});
  };
  stand(s.a,kind);
  if(second)stand(s.b,second);
  else Object.assign(s.b,venue==='turkey_dome'?{x:-1.8,z:-5.25}:{x:2.95,z:-.47});
  s.initial=structuredClone(s.m);
  assert.equal(s.offer()?.kind,kind);
  return s;
}
export function wait(s,n,a={},b={}){
  for(let t=0;t<n;t++)s.play(a,b);
}
export function hop(s,name,guard=false){
  const j=jumps(s.m,s.a).find(q=>q.dest.kind===name);
  assert.ok(j,'Route from '+s.a.climb?.kind+' to '+name);
  s.play({act:'jump',x:j.x,z:j.z},{guard});
  assert.equal(s.a.climb?.kind,name);
  assert.ok(s.a.climb.flight);
  wait(s,s.a.climb.flight.ticks,{},{guard});
}
export function tour(slot=0,ring=false){
  const s=climbStart(ring?'turkey_dome':'yard',ring?'table':'tree',slot);
  s.play({act:'corner'});
  wait(s,15,{z:-1});wait(s,6,{x:1});wait(s,4);
  wait(s,32,{z:-1});
  for(const name of ring?['speakerRight','wall','cage']:['pallet','table','rail']){
    hop(s,name);
    wait(s,9);
  }
  s.play({act:ring?'kick':'punch'});
  wait(s,91);
  return s;
}
export function contest(slot=0,guard=false,card=options){
  const s=climbStart('yard','pallet',slot,'table',card);
  s.play({act:'corner'},{act:'corner'});
  wait(s,35);
  hop(s,'table',guard);
  wait(s,84,{},{guard});
  return s;
}
export function takeover(slot=0){
  const s=climbStart('yard','rail',slot,'wall');
  s.play({act:'corner'},{act:'corner'});
  wait(s,56);
  hop(s,'wall');
  wait(s,31);
  s.play({act:'grapple'});
  wait(s,129);
  return s;
}
export function freeTake(kind,slot){
  const s=kind==='takeover'?takeover(slot):kind==='slam'?slamTake(slot,{2:'slam'},options):
    kind==='check'||kind==='brace'?contest(slot,kind==='brace'):tour(slot,kind==='apron');
  const times=type=>s.m.events.filter(e=>e.type===type).map(e=>e.t);
  const [a,b,c]=times('transfer'),[i,j,k]=times('land-support');
  const [t]=times('climb-fall'),[d]=times('dive-hit'),[impact]=times('throw');
  const ticks=kind==='takeover'?[a-2,(a+t)/2+.5,t-2,t+2,t+15,t+31,d-7,d+2,d+43]:
    kind==='slam'?[impact-25,impact-8.5,impact,impact+5,impact+12,impact+28,impact+54]:
    t?[12,a-3,(a+t)/2+.5,t-1,t,t+10,t+23,t+45,t+80]:
    [16,a-1,(a+i)/2+.5,i+4,(b+j)/2,j+4,(c+k)/2,k+4,d-5,d+2,d+36];
  assert.ok(ticks.every(n=>n>0 && n<=s.frames.length),'No valid '+kind+' impact');
  return {s,ticks};
}
