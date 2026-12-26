// tests/prone-sweep-ownership.test.js
// Exercise actual roll scheduling and its swept floor support contract. The
// actors are staged; the full match, fitted rig and rendered motion are separate.
import test from 'node:test';
import assert from 'node:assert/strict';
import {bookDiveRoll,canDiveRoll,diveRollStep,rollTicks} from '../src/crawl.js';
import {matTargets,sweptMat} from '../src/mat-exchange.js';
import {consumeImmediatePress,commandFor} from '../src/command-queue.js';
import {venues} from '../src/league.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const legal=(v,actor,point)=>actor.outside
  ? Math.abs(point.x)<=v.x+2.59&&Math.abs(point.z)<=v.z+2.59&&(Math.abs(point.x)>v.x+.26||Math.abs(point.z)>v.z+.26)
  : Math.abs(point.x)<v.x-.23&&Math.abs(point.z)<v.z-.23;
function fixture(venue,seat,id='chad',move='aerial_kick'){
 const f={slot:seat,id,rules:39,mode:'down',outside:false,angle:0,x:0,z:0,age:32,duration:120,landed:true,hp:80,stamina:100};
 const p={slot:1-seat,id:'dale',mode:'attack',action:move,airFrom:{miss:false},target:seat,age:1,hit:false,outside:false,x:1,z:0};
 const m={version:39,tick:70,options:{venue,mode:'singles',equipmentPolicy:'hands-full-v1'},players:seat?[p,f]:[f,p],table:{broken:true},objects:[]};
 return {m,f,p,v:venues[venue]};
}
const admit=(q,raw)=>consumeImmediatePress(q.f,raw,q.m.tick,()=>bookDiveRoll(q.m,q.f,q.p,raw),'started','dive-roll',{move:'roll'});
for(const venue of ['dome','turkey_dome','yard','backstage','underground'])for(const seat of [0,1])
for(const angle of [0,Math.PI/4,Math.PI/2,3*Math.PI/4])for(const side of [-1,1])
for(const id of ['chad','atlas','chelsea'])test(`${venue} seat ${seat} ${id} angle ${angle} side ${side}: actual roll advances once with unchanged cost and clearance`,()=>{
 const q=fixture(venue,seat,id),{f,p,m,v}=q;f.angle=angle;
 const raw={act:'dodge',pressId:1,x:side*Math.cos(angle),z:-side*Math.sin(angle)};
 const prior={x:f.x,z:f.z,age:f.age,duration:f.duration,hp:f.hp};
 assert.equal(canDiveRoll(m,f,p),true);assert.equal(admit(q,raw),true);
 const roll={...f.crawl.roll};assert.equal(roll.side,side);close(Math.hypot(roll.dx,roll.dz),1.52);assert.equal(f.stamina,91);
 const start=m.tick;let previous=0;
 for(let i=0;i<rollTicks;i++){
  m.tick=start+i;diveRollStep(m,f);
  const distance=Math.hypot(f.x-prior.x,f.z-prior.z);assert.ok(distance>=previous);previous=distance;
  assert.ok(legal(v,f,f));assert.ok(legal(v,f,matTargets(f).head));
  assert.equal(f.hp,prior.hp);assert.equal(f.duration,prior.duration);assert.equal(f.age,prior.age);
  assert.equal(admit(q,raw),false);assert.equal(f.stamina,91);
 }
 close(f.x,prior.x+roll.dx);close(f.z,prior.z+roll.dz);assert.equal(f.crawl,undefined);
 assert.deepEqual(f.inputReceipts.map(r=>[r.pressId,r.status,r.reason]),[[1,'started','dive-roll']]);
 assert.equal(commandFor(f,raw,m.tick+1,39,p).act,null);assert.equal(f.stamina,91);
});
// At an exterior corner the legal region is nonconvex. Both endpoints may
// be outside the apron while the path between them cuts through the ring.
for(const venue of ['dome','turkey_dome'])for(const seat of [0,1])for(const sx of [-1,1])for(const sz of [-1,1])for(const id of ['chad','atlas','chelsea']){
 test(`${venue} seat ${seat} ${id} corner ${sx}/${sz}: reject a roll that crosses the apron between legal endpoints`,()=>{
  const q=fixture(venue,seat,id),{f,p,m,v}=q;
  f.outside=p.outside=true;f.angle=Math.atan2(-sx,-sz);
  f.x=sx*(v.x+.26-.80);f.z=sz*(v.z+.26+.03);p.x=f.x+.1;p.z=f.z;
  const side=-sx*sz,raw={act:'dodge',pressId:7,x:side*Math.cos(f.angle),z:-side*Math.sin(f.angle)};
  const end={...f,x:f.x+1.52*raw.x,z:f.z+1.52*raw.z};
  assert.ok(legal(v,f,f));assert.ok(legal(v,f,end));assert.ok(legal(v,f,matTargets(f).head));assert.ok(legal(v,f,matTargets(end).head));
  const middle={x:(f.x+end.x)/2,z:(f.z+end.z)/2};assert.equal(legal(v,f,middle),false);
  assert.equal(canDiveRoll(m,f,p),true);
  const before=structuredClone(f);assert.equal(admit(q,raw),false);assert.deepEqual(f,before,'unsafe sweep cannot spend stamina or claim the press');
  const next=commandFor(f,raw,m.tick,39,p);assert.equal(next.pressId,7);assert.equal(next.act,'dodge','ordinary refusal/recovery path still owns the edge');
  // The explicitly chosen opposite direction stays on the exterior surface.
  const alternative={...raw,pressId:8,x:-raw.x,z:-raw.z};
  const otherEnd={...f,x:f.x+1.52*alternative.x,z:f.z+1.52*alternative.z};
  assert.ok(legal(v,f,otherEnd));assert.ok(legal(v,f,matTargets(otherEnd).head),'alternate head must stay within exterior bounds');
  for(let i=0;i<=100;i++){
    const t=i/100,point={...f,x:f.x+(otherEnd.x-f.x)*t,z:f.z+(otherEnd.z-f.z)*t};
    assert.ok(legal(v,f,point));assert.ok(legal(v,f,matTargets(point).head));
  }
  assert.equal(admit(q,alternative),true);assert.equal(f.stamina,91);assert.equal(f.crawl.roll.side,-side);
 });
}
for(const venue of ['dome','turkey_dome'])for(const seat of [0,1])for(const sx of [-1,1])for(const sz of [-1,1]){
 test(`${venue} ${sx}/${sz}: a legal straight exterior sweep and corrective egress are retained`,()=>{
  const {f,m,v}=fixture(venue,seat);f.outside=true;f.angle=Math.atan2(-sx,0);f.x=sx*(v.x+.26+.2);f.z=sz*(v.z+.26-.8);
  const to={x:f.x,z:f.z+sz*.4};assert.equal(sweptMat(m,f,f,to),true);
  const bad={...f,x:sx*(v.x+.26-.1)};assert.equal(legal(v,f,bad),false);
  assert.equal(sweptMat(m,f,bad,{x:f.x,z:f.z}),true,'an existing out-of-bounds point must still be able to move out');
 });
 test(`${venue} ${sx}/${sz}: bounds=false preserves explicit unbounded sweep semantics`,()=>{
  const {f,m,v}=fixture(venue,seat);f.outside=true;f.angle=Math.atan2(-sx,-sz);
  f.x=sx*(v.x+.26-.8);f.z=sz*(v.z+.26+.2);
  const end={x:sx*(v.x+.26+.3),z:sz*(v.z+.26-.8)};
  assert.equal(sweptMat(m,f,f,end,false),true);
 });
}
for(const seat of [0,1])for(const reason of ['too-late','low-stamina','wrong-target','already-hit','wake','table','edge'])test(`seat ${seat}: ${reason} refuses actual dive roll without charging or claiming`,()=>{
 const q=fixture('dome',seat),{f,p,m,v}=q;
 if(reason==='too-late')p.age=80;
 if(reason==='low-stamina')f.stamina=8;
 if(reason==='wrong-target')p.target=p.slot;
 if(reason==='already-hit')p.hit=true;
 if(reason==='wake')f.wake={};
 if(reason==='table'){f.outside=p.outside=true;f.x=v.x+.8;f.angle=Math.PI/2;m.table={broken:false,x:f.x-.5,z:f.z};}
 if(reason==='edge')f.x=v.x-.6;
 const raw={act:'dodge',pressId:1,x:1,z:0};const before=structuredClone(f);
 assert.equal(admit(q,raw),false);assert.deepEqual(f,before);
});
// The boots can stay on a legal side while the projected head alone cuts
// the interior rectangle. Test both endpoints and the full head trajectory.
for(const venue of ['dome','turkey_dome'])for(const seat of [0,1])for(const sx of [-1,1])for(const sz of [-1,1])for(const id of ['chad','atlas','chelsea'])test(`${venue} ${id} ${sx}/${sz}: reject head-only apron crossing`,()=>{
 const {m,f,v}=fixture(venue,seat,id);f.outside=true;f.angle=Math.atan2(sx,sz);
 const offset=matTargets(f).head;
 const head={x:sx*(v.x+.26-.8),z:sz*(v.z+.26+.03)};
 f.x=head.x-offset.x;f.z=head.z-offset.z;
 const end={...f,x:f.x+sx*1.075,z:f.z-sz*1.075};
 for(const point of [f,end,matTargets(f).head,matTargets(end).head])assert.ok(legal(v,f,point));
 const middle={...f,x:(f.x+end.x)/2,z:(f.z+end.z)/2};
 assert.ok(legal(v,f,middle));assert.equal(legal(v,f,matTargets(middle).head),false);
 for(let i=0;i<=100;i++)assert.ok(legal(v,f,{x:f.x+(end.x-f.x)*i/100,z:f.z+(end.z-f.z)*i/100}));
 assert.equal(sweptMat(m,f,f,end),false);
 assert.equal(sweptMat(m,f,f,end,false),true);
 m.version=38;assert.equal(sweptMat(m,f,f,end),true,'legacy epoch retains its original endpoint policy');
});
for(const venue of ['dome','turkey_dome'])for(const seat of [0,1])for(const sx of [-1,1])for(const sz of [-1,1])test(`${venue} ${sx}/${sz}: a corner tangent is blocked but a clear near-miss is preserved`,()=>{
 const {m,f,v}=fixture(venue,seat);f.outside=true;f.angle=Math.atan2(-sx,-sz);
 f.x=sx*(v.x+.26-.5);f.z=sz*(v.z+.26+.5);
 const tangent={x:sx*(v.x+.26+.5),z:sz*(v.z+.26-.5)};
 assert.ok(legal(v,f,f));assert.ok(legal(v,f,tangent));
 assert.equal(sweptMat(m,f,f,tangent),false);
 const clear={x:sx*(v.x+.26+.55),z:sz*(v.z+.26-.45)};
 for(let i=0;i<=100;i++)assert.ok(legal(v,f,{x:f.x+(clear.x-f.x)*i/100,z:f.z+(clear.z-f.z)*i/100}));
 assert.equal(sweptMat(m,f,f,clear),true);
});
for(const venue of ['dome','turkey_dome','yard','backstage','underground'])for(const seat of [0,1])test(`${venue} seat ${seat}: ownership-neutral has no actual roll effect, fresh press works`,()=>{
 const q=fixture(venue,seat),{f,m,p}=q,raw={act:'dodge',pressId:1,x:1,z:0};
 const before=structuredClone(f);assert.equal(admit(q,{...raw,neutral:true}),false);assert.deepEqual(f,before);
 assert.deepEqual(commandFor(f,{...raw,neutral:true},m.tick,39,p),{x:0,z:0,guard:false,run:false,act:null,neutral:true});
 m.tick++;assert.equal(admit(q,raw),true);assert.equal(f.stamina,91);assert.equal(f.crawl.t,m.tick);
});

// Exercise the actual held-object predicate, not a fabricated hands-full flag.
import {lockedOut} from '../src/held-combat.js';
for(const seat of [0,1])for(const kind of ['chair','bin'])for(const act of ['punch','kick','throw','headbutt','prop','action','grapple','jump','dodge','corner','slam','drag','kung','smack','fly'])test(`${kind} seat ${seat}: ${act} obeys current hand ownership and fresh-edge policy`,()=>{
 const {m,f,p}=fixture('dome',seat);f.mode='ready';p.mode='ready';
 m.objects=[{kind,owner:seat,brokenAt:null}];const raw={act,pressId:1,x:0,z:0};
 const allowed=['punch','kick','throw','headbutt','prop','action'].includes(act);
 assert.equal(!!lockedOut(m,f,act),!allowed);
 if(!allowed){
  assert.equal(consumeImmediatePress(f,raw,m.tick,()=>!!lockedOut(m,f,act),'rejected','hands-full'),true);
  assert.equal(consumeImmediatePress(f,raw,m.tick+1,()=>!!lockedOut(m,f,act),'rejected','hands-full'),false);
  assert.deepEqual(f.inputReceipts.map(r=>[r.pressId,r.status,r.reason]),[[1,'rejected','hands-full']]);
  assert.equal(f.stamina,100);
  m.objects[0].owner=null;
  assert.equal(!!lockedOut(m,f,act),false);
  assert.equal(commandFor(f,raw,m.tick+2,39,p).act,null,'release must not replay an already refused edge');
  const next=commandFor(f,{...raw,pressId:2},m.tick+3,39,p);assert.equal(next.act,act);assert.equal(next.pressId,2);
 }else{
  const next=commandFor(f,raw,m.tick,39,p);assert.equal(next.act,act);assert.equal(next.pressId,1);
 }
 m.objects[0].owner=seat;m.objects[0].brokenAt=m.tick;assert.equal(!!lockedOut(m,f,act),false);
 m.objects[0].brokenAt=null;m.objects[0].owner=1-seat;assert.equal(!!lockedOut(m,f,act),false);
});
