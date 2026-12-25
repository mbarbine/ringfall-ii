// tests/contact-world-sampling.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {shadeContact} from '../src/athlete.js';
import {fitHairContacts} from '../src/filaments.js';
class Vec {
 constructor(x=0,y=-50,z=0){this.set(x,y,z);}
 set(x,y,z){Object.assign(this,{x,y,z});return this;}
 copy(p){return this.set(p.x,p.y,p.z);}
 toArray(){return [this.x,this.y,this.z];}
}
function scene(players,options={}){
 let reads=0;
 const nodes=players.map((p,i)=>{
  const list=Array.from({length:7},(_,j)=>({point:new Vec(i*10+j,i+j/10,-i-j),getWorldPosition(out){reads++;return out.copy(this.point);}}));
  const surface=()=>({contact:{value:Array.from({length:7},()=>new Vec())},overlap:{value:false}});
  const hair=()=>Object.fromEntries(['frOwnHip','frOwnChest','frOtherHip','frOtherHead','frRadii'].map(k=>[k,{value:new Vec()}]));
  const actor={surfaces:Array.from({length:options.surfaces??2},surface),bones:{head:list[4],chest:list[5],pelvis:list[6]},
   contacts:[{arm:{tip:list[0]},leg:{tip:list[2]}},{arm:{tip:list[1]},leg:{tip:list[3]}}],root:{position:{y:i*.3}},creation:i%2?{build:'powerhouse'}:null,
   hairMotion:options.long===false?null:{long:true,contacts:hair()}};
  return {actor,list};
 });
 return {actors:nodes.map(n=>n.actor),nodes,m:{version:options.version??39,players},reads:()=>reads};
}
const fighter=(slot,x,options={})=>({slot,x,z:0,outside:false,eliminated:false,...options});
const coords=(s,slot)=>s.nodes[slot].list.map(n=>n.point.toArray());
function verify(s,partners){
 for(const [i,a] of s.actors.entries()){
  const j=partners[i],p=j!=null;
  for(const surface of a.surfaces){
   assert.equal(surface.overlap.value,s.m.version>=31&&p);
   if(surface.overlap.value)assert.deepEqual(surface.contact.value.map(v=>v.toArray()),coords(s,j));
  }
  if(a.hairMotion?.long){
   const c=a.hairMotion.contacts;
   assert.deepEqual(c.frOwnHip.value.toArray(),coords(s,i)[6]);
   assert.deepEqual(c.frOwnChest.value.toArray(),coords(s,i)[5]);
   if(p){assert.deepEqual(c.frOtherHip.value.toArray(),coords(s,j)[6]);assert.deepEqual(c.frOtherHead.value.toArray(),coords(s,j)[4]);}
   assert.deepEqual(c.frRadii.value.toArray(),[i%2?.223:.194,p?.185:0,i*.3]);
  }
 }
}
test('two long-haired multi-material wrestlers share identical fresh joint coordinates',()=>{
 const s=scene([fighter(0,0),fighter(1,1)]);
 const originals=s.actors.map(a=>a.surfaces.map(x=>x.contact.value.slice()));
 shadeContact(s.actors,s.m);verify(s,[1,0]);assert.equal(s.reads(),14);
 for(const [i,a] of s.actors.entries())for(const [j,surface] of a.surfaces.entries()){
  for(const [k,v] of surface.contact.value.entries())assert.equal(v,originals[i][j][k],'retain material uniform identities');
 }
 // Same tick, changed pose and reverse history: cache must be per call.
 for(const n of s.nodes)for(const b of n.list)b.point.x+=100;
 shadeContact(s.actors,s.m);verify(s,[1,0]);assert.equal(s.reads(),28);
 for(const n of s.nodes)for(const b of n.list)b.point.x-=100;
 shadeContact(s.actors,s.m);verify(s,[1,0]);assert.equal(s.reads(),42);
});
test('tag prioritizes the committed legal target over a nearer wrestler; floors and elimination stay respected',()=>{
 const s=scene([fighter(0,0,{target:2}),fighter(1,.4),fighter(2,2),fighter(3,1,{outside:true})]);
 shadeContact(s.actors,s.m);verify(s,[2,0,1,null]);
 assert.ok(s.reads()<=28);
 s.m.players[2].eliminated=true;shadeContact(s.actors,s.m);verify(s,[1,0,null,null]);
});
test('single-material short-haired singles do not need redundant cache lookups',()=>{
 const s=scene([fighter(0,0),fighter(1,1)],{surfaces:1,long:false});
 shadeContact(s.actors,s.m);verify(s,[1,0]);assert.equal(s.reads(),14);
});
test('disabled historical overlap and standalone hair API preserve old behavior',()=>{
 const s=scene([fighter(0,0),fighter(1,1)],{version:30});
 shadeContact(s.actors,s.m);verify(s,[1,0]);assert.equal(s.reads(),6);
 fitHairContacts(s.actors[0],null);
 assert.deepEqual(s.actors[0].hairMotion.contacts.frRadii.value.toArray(),[.194,0,0]);
});
