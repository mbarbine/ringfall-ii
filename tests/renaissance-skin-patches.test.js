import test from 'node:test';
import assert from 'node:assert/strict';
import {fittedContext} from './helpers/renaissance-surface.mjs';
import {liftPlan,strikePlan} from '../tools/renaissance/context-surfaces.mjs';
import {contextSurface,checkPatches,landingGap} from '../tools/renaissance/context-surface-audit.mjs';

test('a fitted rack load needs both intended hands and a signed landing on the right floor',async()=>{
  for(const seat of [0,1]){
    const {card,p,r,surface}=await fittedContext('dockyard_powerslam',seat);
    assert.equal(surface.kind,'lift');
    assert.equal(surface.status,'observed');
    assert.ok(surface.peakMm>=0&&surface.peakMm<10);
    assert.ok(surface.landingMm>0&&surface.landingMm<65);
    assert.deepEqual(liftPlan(card.id,r.lift.lead),[
      {from:'leftHand',to:['rightThigh']},{from:'rightHand',to:['chest']}]);
    const {landing}=r.contact;
    assert.equal(landingGap(landing,p.at+1,0),null);
    assert.equal(landingGap(landing,p.at,-.67),null);
    for(const change of [
      c=>c.lift=null,c=>c.lift.tick++,c=>c.lift.instance++,c=>c.lift.patches.pop(),
      c=>c.lift.patches.reverse(),c=>c.lift.patches[0][0].to='leftThigh',
      c=>c.lift.patches[0][0].ndc[0][1]=1.1,c=>c.lift.patches[1][0].gapM=.01,
      c=>c.frames[c.lift.tick-p.first].support[0]=101,c=>c.contact.landing.floor=-.67,
      c=>c.contact.landing.samples.reverse(),c=>c.contact.landing.samples.pop(),
      c=>c.contact.landing.samples[0].heightM=0,c=>c.contact.landing.tick--,
      c=>{const s=c.contact.landing.samples[0];s.heightM=s.worldM[1]=-.051;},
      c=>{for(const s of c.contact.landing.samples)s.ndc[0]=2;}
    ]){
      const copy=structuredClone(r);
      change(copy);
      assert.equal(contextSurface(card,p,copy).status,'held',String(change));
    }
  }
});

test('double head bop must have two projected hands on the fitted head patch',async()=>{
  const {card,p,r,surface}=await fittedContext('ground_head_bop');
  assert.equal(surface.status,'observed');
  const {intent,patches}=r.contact.strike;
  const plan=strikePlan(card,p.actual.event,intent);
  assert.equal(plan.length,2);
  assert.equal(checkPatches(plan,patches.slice(0,1),p.at),null);
  assert.equal(checkPatches(plan,[patches[0],patches[0]],p.at),null);
  assert.equal(checkPatches(plan,patches,p.at+1),null);
  for(const change of [
    q=>q.indices[0]=-1,q=>q.vertices[1]=0,q=>q.worldM[0][1]=NaN,
    q=>q.worldM[1][2]+=.08,q=>q.ndc[0][0]=1.2,q=>q.to='chest',
    q=>q.gapM=-1,q=>q.tick++
  ]){
    const copy=structuredClone(patches);
    change(copy[1][0]);
    assert.equal(checkPatches(plan,copy,p.at),null);
  }
  const q=patches[1][0];
  q.worldM[0]=q.worldM[1].slice();
  q.worldM[0][1]+=.1001;
  q.gapM=.1001;
  assert.equal(contextSurface(card,p,r).status,'held','evaluate before rounding to millimetres');
});

test('a clean aerial and a braced headbutt use distinct projected targets',async()=>{
  const a=await fittedContext('aerial',1);
  assert.equal(a.surface.status,'observed');
  assert.deepEqual(a.r.contact.strike.patches[0].map(g=>g.to),['chest','abdomen']);
  a.r.contact.strike.patches[0].pop();
  assert.equal(contextSurface(a.card,a.p,a.r).status,'held');
  const b=await fittedContext('tie_headbutt',0,true);
  assert.equal(b.surface.status,'observed');
  assert.equal(b.r.contact.strike.patches[0][0].from,'head');
  assert.equal(b.r.contact.strike.patches[0][0].to,'leftHand');
  b.r.contact.strike.intent.lead*=-1;
  assert.equal(contextSurface(b.card,b.p,b.r).status,'held');
});

test('a reversal pre-empts the attack and an unmeasured signature remains open',async()=>{
  const a=await fittedContext('dockyard_powerslam',1,true);
  assert.deepEqual(a.surface,{status:'denied',kind:'grip-counter'});
  const b=await fittedContext('signature_atlas');
  assert.deepEqual(b.surface,{status:'held',reason:'unsupported-patch'});
  const aim={lead:1,kicking:false};
  assert.equal(strikePlan(b.card,{outcome:'hit',move:'aerial'},aim),null);
  assert.equal(strikePlan({id:'aerial',kind:'perch'},{outcome:'miss',move:'aerial'},aim),null);
  assert.equal(liftPlan('dockyard_powerslam',0),null);
});
