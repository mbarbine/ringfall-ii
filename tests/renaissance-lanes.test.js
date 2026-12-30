import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step,canCover} from '../src/simulation.js';
import {canContextCover} from '../src/context-command.js';
import {inputCaption} from '../src/input-feedback.js';
import {planPress} from '../src/pin.js';
import {matOption,previewMatEntry,sweptMat} from '../src/mat-exchange.js';
import {clearCover,clearEntry,floorDetour,settleSecondSurface} from '../src/clear-lanes.js';
import {cutsFootprint,fixedBetween,lanePolicy,usesLanes,loosePiece} from '../src/environment.js';
import {objectLiftPriority} from '../src/object-context-calls.js';
import {createReplayRecorder,createReplayCursor,verifyReplayStart,verifyReplayStep,validateReplayTape} from '../src/replay-tape.js';
import {syntheticCard} from '../tools/refinement-sparring.mjs';
import {reference} from '../tools/renaissance/lull.mjs';
import {laneCards,compareLane,summarizeLanes} from '../tools/renaissance/lanes.mjs';

const card=syntheticCard(reference);
function split(seat=0,venue='backstage'){
  const m=createMatch({...card,lanePolicy,venue}),a=m.players[seat],b=m.players[1-seat];
  const rail=m.objects.find(o=>o.kind==='rail');
  Object.assign(a,{x:rail.x,z:rail.z+.68,angle:Math.PI});
  Object.assign(b,{x:rail.x,z:rail.z-.68,angle:0});
  return {m,a,b,rail};
}
const prone=f=>Object.assign(f,{mode:'down',age:38,duration:180,landed:true});
const quiet={0:{},1:{}};
test('clear lanes are explicit local open-floor Singles only',()=>{
  const plain=createMatch(card);
  for(const opts of [{},{lanePolicy:'other'},{lanePolicy:true},{lanePolicy:null}]){
    const m=createMatch({...card,...opts});
    assert.deepEqual(m,plain);
    assert.ok(!Object.hasOwn(m.options,'lanePolicy'));
  }
  for(const opts of [{venue:'dome'},{mode:'online'},{mode:'training'},{mode:'gauntlet'}]){
    const m=createMatch({...card,...opts,lanePolicy});
    assert.equal(usesLanes(m),false);
    assert.equal(Object.hasOwn(m.options,'lanePolicy'),false);
  }
  const {m}=split();
  assert.equal(usesLanes(m),true);
  assert.equal(usesLanes({...m,version:38}),false);
  assert.equal(usesLanes({...m,options:{...m.options,mode:'online'}}),false);
});
test('closed footprint handles parallel, tangent, corner, reversed and zero length segments',()=>{
  const r={x:1,z:1,rx:1,rz:1};
  for(const [a,b,hit] of [
    [[1,-1],[1,4],true],[[-1,2],[2,2],true],[[-1,1],[1,-1],true],
    [[0,0],[0,0],true],[[2,3],[2,3],false],[[-1,0],[0,-1],false],[[-1,3],[-1,-1],false]
  ])for(const [from,to] of [[a,b],[b,a]])
    assert.equal(cutsFootprint({x:from[0],z:from[1]},{x:to[0],z:to[1]},r),hit);
  assert.equal(cutsFootprint({x:-1,z:3},{x:-1,z:-1},r,1),true);
});
test('loose or unavailable scenery releases the lane, intact obstacles preserve it',()=>{
  for(const change of [{brokenAt:0},{flight:{age:1}},{owner:0},{outside:true},{kind:'chair'},{kind:'unknown'}]){
    const {m,a,b,rail}=split();
    assert.ok(fixedBetween(m,a,b));
    Object.assign(rail,change);
    assert.equal(fixedBetween(m,a,b),false);
    assert.equal(floorDetour(m,a,b),null);
  }
});
for(const seat of [0,1]){
  test('seat '+seat+' cannot acquire or strike through an intact rail',()=>{
    for(const act of ['grapple','slam','drag','prop','action','throw']){
      const {m,a,b}=split(seat);
      if(!['grapple','throw'].includes(act))prone(b);
      assert.equal(canContextCover(m,a,b),false);
      const press={act,pressId:8};
      step(m,{[seat]:press,[1-seat]:act==='grapple'?press:{}});
      assert.equal(a.inputFeedback.reason,'obstruction',act);
      assert.equal(a.inputFeedback.pressId,8);
      assert.match(inputCaption(a,m.tick),/Path blocked/);
      if(act==='grapple')assert.equal(b.inputFeedback.reason,'obstruction');
      assert.equal(m.pin,null);
      assert.equal(a.mode,'ready');
      assert.ok(!m.events.some(e=>['grip','press','clutch'].includes(e.type)));
    }
    const {m,a,b}=split(seat);
    const hp=b.hp;
    step(m,{[seat]:{act:'kick',pressId:3},[1-seat]:{}});
    assert.equal(a.mode,'attack');
    for(let t=0;t<45;t++)step(m,quiet);
    assert.equal(b.hp,hp);
  });
  test('seat '+seat+' respects ordinary control and both CPUs choose the same end',()=>{
    for(const venue of ['yard','backstage','underground']){
      const {m,a,b}=split(seat,venue);
      const before=structuredClone(m),u=floorDetour(m,a,b),v=floorDetour(m,b,a);
      assert.deepEqual(m,before);
      assert.deepEqual(Object.keys(u),['x','z']);
      assert.ok(Math.abs(Math.hypot(u.x,u.z)-1)<1e-9);
      assert.ok(u.x*v.x>0);
      const manual=structuredClone(m);
      for(let t=0;t<6;t++)step(manual,{[seat]:{x:-Math.sign(u.x)},[1-seat]:{}});
      assert.ok((manual.players[seat].x-a.x)*u.x<0);
      while(m.tick<150&&!m.events.some(e=>e.type==='grip'||['hit','block'].includes(e.outcome)))step(m);
      assert.ok(m.tick<150);
      assert.equal(fixedBetween(m,a,b),false);
    }
  });
}
test('the controller preserves pending actions, object custody and paired or airborne states',()=>{
  for(const change of [{mode:'attack'},{flight:{}},{outside:true},{wire:{}},{commit:{}},{buffer:{}},{pendingPresses:[{}]}]){
    const {m,a,b}=split();
    assert.equal(floorDetour(m,Object.assign(a,change),b),null);
  }
  const {m,a,b}=split();
  m.objects.find(o=>o.kind==='chair').owner=a.slot;
  assert.equal(floorDetour(m,a,b),null);
});
test('both cover sides are swept, a legal longer side plays through its original duration',()=>{
  const {m,a,b}=split();
  Object.assign(prone(b),{x:4.5,z:-2,angle:0});
  Object.assign(a,{x:b.x+Math.sin(5),z:b.z+Math.cos(5),angle:Math.atan2(-Math.sin(5),-Math.cos(5))});
  const short=planPress(a,b,'backstage',39),clear=clearCover(m,a,b);
  assert.equal(clear.side,-short.side);
  assert.ok(clear.score>short.score);
  assert.equal(clearEntry({...short,duration:Infinity},b,[],a),false);
  assert.ok(canCover(m,a,b));
  step(m,{0:{act:'action',pressId:10},1:{}});
  const actual=m.pin.path;
  // Dispatch normalizes heading after facing the receiver on this tick.
  assert.ok(Math.abs(actual.facing-clear.facing)<1e-12);
  assert.ok(Math.abs(actual.angle-clear.angle)<1e-12);
  assert.deepEqual(actual,{...clear,facing:actual.facing,angle:actual.angle});
  for(let i=1;i<=clear.duration;i++){
    step(m,quiet);
    assert.equal(fixedBetween(m,a,b),false);
    assert.equal(m.pin.entry,i);
  }
  assert.equal(m.pin.age,0);
});
test('mat previews and the receiver head sweep both respect intact scenery',()=>{
  const {m,a,b,rail}=split();
  Object.assign(prone(b),{x:rail.x,z:rail.z+.45,angle:0});
  Object.assign(a,{x:rail.x+.55,z:rail.z+.7});
  assert.equal(matOption(m,a,b),undefined);
  assert.ok(!previewMatEntry(m,a,b,{act:'kick',guard:true}));
  assert.equal(sweptMat(m,b,b,{x:b.x+.13,z:b.z}),false);
  rail.brokenAt=0;
  assert.ok(matOption(m,a,b));
  assert.ok(previewMatEntry(m,a,b,{act:'kick',guard:true}));
  assert.equal(sweptMat(m,b,b,{x:b.x+.13,z:b.z}),true);
});
test('the ordinary local command tape replays from the bell with a versioned lane rule',()=>{
  const options={...card,lanePolicy};
  const m=createMatch(options),recorder=createReplayRecorder(options,m);
  while(!m.result){
    const input=m.tick%39===0?{act:'punch'}:{x:m.tick%120<60?1:-1};
    assert.ok(recorder.record(m.tick,input));
    step(m,{0:input});
  }
  const tape=recorder.finish(m,{id:'open-floor'});
  assert.equal(tape.options.lanePolicy,lanePolicy);
  validateReplayTape(tape,39);
  const replay=createMatch(tape.options),next=createReplayCursor(tape);
  verifyReplayStart(tape,replay);
  assert.throws(()=>verifyReplayStart(tape,createMatch(card)),/opening/);
  while(!replay.result){
    const t=replay.tick;
    step(replay,{0:next(t)});
    assert.equal(verifyReplayStep(tape,replay,t),!!replay.result);
  }
  assert.deepEqual(replay,m);
});

test('the released body can span a broken table and a pallet without a second impact award',()=>{
  const m=createMatch({...card,ids:card.ids.toReversed(),lanePolicy});
  while(m.tick<1351)step(m);
  assert.equal(m.table.brokeAt,1333);
  assert.equal(m.table.landingTick,1352);
  const pallet=x=>x.objects.find(o=>o.kind==='pallet');
  assert.equal(pallet(m).brokenAt,null);
  // Counterfactual matches the recorded lift up to the actual landing.
  const control=structuredClone(m);
  pallet(control).brokenAt=m.tick;
  step(m);step(control);
  const e=m.events.at(-1);
  assert.equal(e.move,'gorilla_press_slam');
  assert.equal(e.secondaryProp,'pallet');
  assert.equal(pallet(m).brokenAt,m.tick);
  assert.equal(m.events.filter(e=>e.t===m.tick).length,1);
  assert.equal(m.serial,control.serial);
  assert.deepEqual(m.players.map(p=>[p.hp,p.poise,p.sell]),control.players.map(p=>[p.hp,p.poise,p.sell]));
  assert.deepEqual(m.marks,control.marks);
  assert.equal(control.events.at(-1).secondaryProp,undefined);
});
test('a tangent, short overlap or unavailable piece cannot react as a second surface',()=>{
  for(const [change,z] of [[{},.49],[{},.99],[{owner:0},.1],[{flight:{}},.1],[{kind:'chair'},.1],[{kind:'lampLeft'},.1]]){
    const {m,a,b,rail}=split();
    Object.assign(rail,change);
    Object.assign(b,{z:rail.z+z,angle:Math.PI});
    const event={t:m.tick,outcome:'hit',attacker:a.slot,defender:b.slot};
    const state=structuredClone(m);
    settleSecondSurface(m,a,b,event,'table');
    assert.equal(event.secondaryProp,undefined);
    assert.deepEqual(m,state);
  }
});
test('development controls are paired by venue, seed and seat with a replayed incident',()=>{
  const cards=laneCards();
  assert.equal(cards.length,74);
  for(let i=0;i<cards.length;i+=2)assert.deepEqual(cards[i],{...cards[i+1],ids:cards[i+1].ids.toReversed()});
  assert.equal(new Set(cards.flatMap(c=>c.ids)).size,23);
  const row=compareLane(cards[0]),r=summarizeLanes([row]);
  assert.equal(row.baseline.stateSha256,'9550ed4419dbbf54e5a076a598efabea6557a416096a452c3aa53793acac17ea');
  assert.equal(r.baseline.quietMax,3148);
  assert.equal(r.baseline.crossingCovers,1);
  assert.equal(r.baseline.crossingGrips,1);
  assert.ok(r.candidate.quietMax<r.baseline.quietMax);
  assert.equal(r.candidate.crossingCovers+r.candidate.crossingGrips,0);
  assert.equal(r.replayed,true);
});

test('the closer legal item stays available when a prone opponent is behind the rail',()=>{
  const {a,b,m,rail}=split();
  prone(b);
  assert.equal(objectLiftPriority(m,a,b),false);
  const chair=m.objects.find(o=>o.kind==='chair');
  Object.assign(chair,{x:rail.x,z:rail.z-.46});
  assert.equal(loosePiece(m,a),null);
  Object.assign(chair,{x:a.x+.48,z:a.z});
  assert.equal(loosePiece(m,a),chair);
  step(m,{0:{act:'prop',pressId:32},1:{}});
  assert.equal(a.mode,'pickup');
  assert.equal(b.mode,'down');
  for(let i=0;i<16;i++)step(m,quiet);
  assert.equal(m.objects.find(o=>o.kind==='chair').owner,0);
  assert.equal(m.pin,null);
});
