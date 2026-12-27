// tests/presentation-living-arena.test.js
// Visible, sustained drama must not fabricate an action or outcome.
import test from 'node:test';
import assert from 'node:assert/strict';
import {crowdAttention,fanResponse,crowdHeat} from '../src/crowd.js';
import {crowdIdentity,applyFanEmotion} from '../src/crowd-personality.js';
const wrestler=(slot,x,z,extra={})=>({slot,x,z,mode:'ready',outside:false,...extra});
const scene=(players=[wrestler(0,-.5,0,{guard:true}),wrestler(1,.5,0)],extra={})=>({version:39,tick:130,phase:'live',options:{seed:739,mode:'singles'},players,events:[],...extra});
const seat=(favorite,x=0,z=2)=>({x,z,row:0,fan:{...crowdIdentity(739,21,2,{x,z}),favorite}});
const read=(m,favorite,x,z)=>fanResponse(crowdAttention(m),seat(favorite,x,z),1.3);
const noContact=r=>{assert.equal(r.kind,'watch');assert.equal(r.event,null);assert.equal(r.cue,null);assert.equal(r.celebrate,0);};
const pose=()=>({left:0,right:0,leftForward:.1,rightForward:.1,leftElbow:.2,rightElbow:.2,leftYaw:0,rightYaw:0,lean:0,crouch:0,rock:0});

test('close guarded standoff keeps the crowd leaning in without a hit',()=>{
  const m=scene(),before=structuredClone(m),frame=crowdAttention(m),r=read(m,0);
  assert.equal(frame.tension.kind,'standoff');assert.ok(frame.anticipation>.2);assert.equal(r.mood,'anticipate');assert.ok(r.strength>0);noContact(r);
  assert.equal(crowdHeat(m.events,m.tick),0);assert.deepEqual(m,before);
});
test('a nearby downed wrestler draws concern from their own supporters, not premature applause',()=>{
  const m=scene([wrestler(0,-.5,0,{mode:'down'}),wrestler(1,.5,0)]),a=read(m,0),b=read(m,1);
  assert.equal(a.mood,'worry');assert.equal(b.mood,'anticipate');assert.ok(a.strength>b.strength);noContact(a);noContact(b);
  assert.ok(applyFanEmotion(pose(),a).lean<applyFanEmotion(pose(),b).lean);
  assert.ok(read(m,0,0,2).strength>read(m,0,0,20).strength);
});
for(const [key,hold,kind] of [['pin',{attacker:0,defender:1,age:90},'cover'],['lock',{owner:0,defender:1,age:90},'hold'],['standCount',{attacker:0,defender:1,age:90},'standing-count']]){
  test('sustained '+kind+' focuses the endangered fighter without inventing a count',()=>{
    const m=scene([wrestler(0,1,1,{mode:'held'}),wrestler(1,2,1,{mode:'down'})],{[key]:hold});
    const f=crowdAttention(m),r=read(m,1);assert.equal(f.tension.kind,kind);assert.equal(f.x,2);assert.equal(f.z,1);assert.ok(f.anticipation>=.65);assert.equal(r.mood,'worry');noContact(r);
  });
}
test('separated, eliminated, and same-team wrestlers do not create false tension',()=>{
  for(const m of [scene([wrestler(0,0,0),wrestler(1,8,0)]),scene([wrestler(0,0,0),wrestler(1,.5,0,{outside:true})]),scene([wrestler(0,0,0),wrestler(1,.5,0,{eliminated:true})]),scene([wrestler(0,0,0),wrestler(1,8,0),wrestler(2,.5,0),wrestler(3,8,8)],{options:{mode:'tag'}})]){
    const r=read(m,0);assert.equal(crowdAttention(m).tension??null,null);assert.equal(r.mood,'watch');assert.equal(r.strength,0);
  }
});
test('real impact cues retain priority over a sustained situation',()=>{
  const m=scene([wrestler(0,-.5,0,{mode:'down'}),wrestler(1,.5,0)],{events:[{type:'throw',t:110,n:1,slot:1,target:0,x:0,z:0,outcome:'hit'}]});
  const r=read(m,1);assert.equal(r.kind,'impact');assert.equal(r.event,1);assert.equal(r.mood,'applaud');assert.ok(r.strength>0);
});
test('an actual winner retains priority and intermissions/draws do not invent drama',()=>{
  const won=scene(undefined,{phase:'result',result:{winner:0,tick:100}});assert.equal(read(won,0).mood,'celebrate');
  for(const m of [scene(undefined,{intermission:{}}),scene(undefined,{phase:'result',result:{winner:null,tick:130}})]){
    assert.equal(crowdAttention(m).tension??null,null);assert.equal(read(m,0).mood,'watch');
  }
});
test('a future recorded outcome does not suppress the current standoff',()=>{
  const a=scene(),b={...a,result:{winner:0,tick:200},events:[{type:'signature',t:180,n:1,slot:0,target:1}]};
  assert.deepEqual(crowdAttention(a),crowdAttention(b));assert.deepEqual(read(a,1),read(b,1));
});
test('seeking and reusing scratch never leaks an old state, and archived rules stay unchanged',()=>{
  const m=scene(),scratch={},r={};const first=structuredClone(fanResponse(crowdAttention(m,scratch),seat(0),1.3,r));
  crowdAttention(scene([wrestler(0,0,0),wrestler(1,8,0)]),scratch);assert.equal(scratch.tension??null,null);
  assert.deepEqual(fanResponse(crowdAttention(m,scratch),seat(0),1.3,r),first);
  const archive=crowdAttention({...m,version:38},scratch);assert.equal(Object.hasOwn(archive,'tension'),false);assert.equal(fanResponse(archive,seat(0),1.3,r).mood,'watch');
  assert.deepEqual(applyFanEmotion(pose(),first,1,true),pose());
});
