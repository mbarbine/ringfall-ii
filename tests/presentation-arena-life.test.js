// tests/presentation-arena-life.test.js
// All responses are presentation-only, derived from current visible authority.
import test from 'node:test';
import assert from 'node:assert/strict';
import {drawFrontRow} from '../src/front-row.js';
import {refereeBeat,refereeCall} from '../src/referee-beats.js';
import {ringsideLanes,approachResponse,officialConcern,concernStrength,sustainedAtmosphere,
  crowdSection,offerCrowdReaction,selectCrowdReactions,crowdReactionBudget,playCrowdReaction} from '../src/crowd-life.js';
import {studio} from '../src/ultra.js';

const fighter=(slot,x,z,extra={})=>({slot,x,z,mode:'ready',outside:false,age:50,duration:180,...extra});
const scene=(players=[fighter(0,-.6,0,{guard:true}),fighter(1,.6,0)],extra={})=>({version:39,tick:130,phase:'live',options:{mode:'singles',seed:739},players,events:[],...extra});
const fan=(x,z)=>({group:{position:{x,y:0,z},rotation:{},scale:{}},base:0,angle:0,sign:{}});
const positionOf=f=>({x:f.group.position.x,z:f.group.position.z,retreat:f.retreat});
const render=(set,m,reduced=false)=>{drawFrontRow(set,m,0,reduced);return set.fans.map(positionOf);};

test('visible closing ringside movement makes only the threatened front row back away',()=>{
  const m=scene([fighter(0,0,0,{outside:true,vx:5,vz:0}),fighter(1,-5,0,{outside:true})]);
  const before=structuredClone(m),set={fans:[fan(1.8,0),fan(-1.8,0),fan(14,0)]};
  const result=render(set,m);assert.ok(result[0].retreat>.25);assert.ok(result[0].x>1.8);
  assert.deepEqual(result.slice(1),[{x:-1.8,z:0,retreat:0},{x:14,z:0,retreat:0}]);
  assert.ok(result[0].x<=1.8+.64*.55+1e-9);assert.deepEqual(m,before);assert.deepEqual(m.events,[]);
});
test('front row returns to its assigned seats when movement stops; seeks and reduction do not accumulate',()=>{
  const m=scene([fighter(0,0,0,{outside:true,vx:5,vz:0}),fighter(1,-5,0,{outside:true})]),set={fans:[fan(1.8,0)]};
  const a=render(set,m);assert.ok(a[0].retreat>0);
  for(let i=0;i<6;i++)assert.deepEqual(render(set,m),a);
  const rest={...m,players:m.players.map(f=>({...f,vx:0,vz:0}))},neutral=[{x:1.8,z:0,retreat:0}];
  assert.deepEqual(render(set,rest),neutral);assert.deepEqual(render(set,m),a);
  assert.deepEqual(render(set,m,true),neutral);assert.deepEqual(render(set,m),a);
  const saved=studio.crowd;try{studio.crowd=0;assert.deepEqual(render(set,m),neutral);}finally{studio.crowd=saved;}
});
test('no anticipation from inside, finished, invalid or eliminated bodies',()=>{
  for(const m of [scene([fighter(0,0,0,{vx:5}),fighter(1,1,1)]),
    scene([fighter(0,0,0,{outside:true,vx:5,eliminated:true}),fighter(1,1,1)]),
    scene([fighter(0,0,0,{outside:true,vx:Infinity}),fighter(1,1,1)]),
    scene([fighter(0,0,0,{outside:true,vx:5}),fighter(1,1,1)],{phase:'result'}),
    scene([fighter(0,0,0,{outside:true,vx:5}),fighter(1,1,1)],{version:38})]){
    assert.deepEqual(ringsideLanes(m),[]);assert.equal(approachResponse({x:1.8,z:0},ringsideLanes(m)).strength,0);
  }
});
test('official checks the actual trapped participant instead of an unrelated downed wrestler',()=>{
  const m=scene([fighter(0,-2,0,{mode:'down'}),fighter(1,0,0),fighter(2,.8,0,{mode:'held'})],{lock:{owner:1,defender:2,age:72}});
  const before=structuredClone(m),b=refereeBeat(m,false,false);assert.equal(b.watch.slot,2);assert.equal(b.call,'check');assert.ok(b.check>.8);assert.equal(b.event,null);assert.equal(b.signal,0);
  assert.equal(refereeBeat(m,true,false).watch.slot,2);assert.equal(refereeBeat(m,true,false).check,.48);assert.deepEqual(m,before);
});
test('standing count owns attention without synthesizing a count or touching authority',()=>{
  const m=scene(undefined,{standCount:{attacker:0,defender:1,age:60}}),b=refereeBeat(m,false,false);
  assert.equal(b.watch.slot,1);assert.ok(b.check>.8);assert.equal(b.event,null);assert.equal(b.signal,0);assert.deepEqual(m.events,[]);
  assert.equal(officialConcern({...m,phase:'result'}),null);assert.equal(concernStrength(null,false),0);
});
test('a recorded near fall survives an early seek through a long future history',()=>{
  const observed=[{n:1,t:50,type:'count',slot:0,target:1,label:'2'},{n:2,t:100,type:'near-fall',slot:1,target:0}];
  const future=Array.from({length:40000},(_,i)=>({n:3+i,t:200+i,type:'punch',outcome:'hit',slot:0,target:1}));
  let reads=0;const events=new Proxy([...observed,...future],{get(o,k,r){if(typeof k==='string'&&/^\d+$/.test(k))reads++;return Reflect.get(o,k,r);}});
  const a=refereeCall(scene(undefined,{events:observed})),b=refereeCall(scene(undefined,{events}));assert.equal(a.label,'Two count');assert.deepEqual(b,a);
  assert.ok(reads<160);assert.deepEqual(refereeBeat(scene(undefined,{events}),false,false),refereeBeat(scene(undefined,{events:observed}),false,false));
});
test('blocked nested contact and administrative pair recovery never cause a referee flinch or ruling',()=>{
  const blocked={type:'dive-hit',n:1,t:122,slot:0,target:1,contact:{outcome:'block'}};
  const repair={type:'submission',n:2,t:123,slot:0,target:1,pairRecovery:true};
  const m=scene(undefined,{events:[blocked,repair]}),b=refereeBeat(m,false,false);assert.equal(b.recoil,0);assert.equal(b.signal,0);assert.equal(b.call,'watch');assert.equal(refereeCall(m),null);
});
test('sustained atmosphere follows actual close tension and respects reduced motion and end of match',()=>{
  const m=scene([fighter(0,1,2,{guard:true}),fighter(1,2,2)]),before=structuredClone(m),a=sustainedAtmosphere(m);
  assert.equal(a.kind,'standoff');assert.equal(a.x,1.5);assert.equal(a.z,2);assert.ok(a.amount>.2&&a.amount<=1);assert.deepEqual(m,before);
  assert.equal(sustainedAtmosphere(m,true),null);assert.equal(sustainedAtmosphere({...m,phase:'result'}),null);
  assert.equal(sustainedAtmosphere(scene([fighter(0,-6,0),fighter(1,6,0)])),null);
  assert.equal(sustainedAtmosphere({...m,version:38}),null);
  const hold=scene([fighter(0,0,0),fighter(1,2,1)],{lock:{owner:0,defender:1,age:170}}),b=sustainedAtmosphere(hold);
  assert.equal(b.kind,'hold');assert.ok(b.amount>a.amount);assert.equal(b.x,2);assert.equal(b.z,1);
});
function audioFixture(){
  const voices=[],pans=[],frequencies=[],levels=[];
  const node=()=>({connect(out){return out;}});
  const ctx={createBufferSource:()=>({...node(),playbackRate:{}}),createBiquadFilter:()=>({...node(),frequency:{setValueAtTime:(value,at)=>frequencies.push({value,at})}})};
  const primitives={position:(ctx,pan)=>{pans.push(pan);return node();},envelope:(ctx,out,at,level,length,attack)=>{levels.push({level,at,length,attack});return out;},playSource:(ctx,clip,at,end,offset)=>voices.push({clip,at,end,offset})};
  return {ctx,primitives,bus:{crowd:{duration:3},crowdBudget:crowdReactionBudget()},voices,pans,frequencies,levels};
}
const profile=[.048,.69,1,2400];
const reaction=(x,at=10,intensity=1,n=1)=>({event:{x,n},at,intensity,...crowdSection({x})});
test('section selection is spatial, bounded and deterministic, not event-serial parity',()=>{
  assert.equal(crowdSection({n:1,x:-3}).section,0);assert.equal(crowdSection({n:2,x:-3}).pan,crowdSection({n:1,x:-3}).pan);
  assert.equal(crowdSection({surfaceImpact:{x:4},x:-4}).section,2);assert.equal(crowdSection({contact:{x:-4}}).section,0);assert.equal(crowdSection({n:77}).pan,0);
  const rows=[];for(const [x,intensity,n] of [[-4,.6,1],[-3,.4,2],[4,.9,3],[0,.2,4]])offerCrowdReaction(rows,{x,n},10,intensity);
  assert.deepEqual(selectCrowdReactions(rows).map(r=>r.event.n),[1,3]);assert.equal(rows.length,3);
});
test('two independent crowd sections play through the existing mix and retain their own pan',()=>{
  const f=audioFixture();for(const r of [reaction(-4),reaction(4)])assert.equal(playCrowdReaction(f.ctx,f.bus,r,profile,f.primitives),true);
  assert.equal(f.voices.length,2);assert.ok(f.pans[0]<0&&f.pans[1]>0);
  for(const v of f.voices){assert.ok(v.at>=10&&v.end>v.at);assert.ok(v.offset+(v.end-v.at)*v.clip.playbackRate.value<=3+1e-9);}
  assert.ok(f.levels.every(v=>v.level>0&&v.level<=.57));
});
test('audio section cooldown and overlap budget reject repeated or excessive voices without dropping the other side',()=>{
  const f=audioFixture(),play=r=>playCrowdReaction(f.ctx,f.bus,r,profile,f.primitives);
  assert.equal(play(reaction(-4,10)),true);assert.equal(play(reaction(-4,10.1)),false);assert.equal(play(reaction(4,10.1)),true);
  assert.equal(play(reaction(0,10.2)),true);assert.equal(play(reaction(-4,10.4)),false);assert.equal(f.voices.length,3);
  assert.equal(play(reaction(4,12)),true);assert.equal(play(reaction(4,11)),false);
});
test('missing or too short crowd samples never enqueue a late voice or consume the section budget',()=>{
  const f=audioFixture(),r=reaction(4);f.bus.crowd=null;assert.equal(playCrowdReaction(f.ctx,f.bus,r,profile,f.primitives),false);
  f.bus.crowd={duration:.05};assert.equal(playCrowdReaction(f.ctx,f.bus,r,profile,f.primitives),false);assert.equal(f.voices.length,0);
  f.bus.crowd={duration:3};assert.equal(playCrowdReaction(f.ctx,f.bus,r,profile,f.primitives),true);
});
