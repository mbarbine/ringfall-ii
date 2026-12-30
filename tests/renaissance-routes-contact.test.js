import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {scripts,chooseRoutes,discover,drive} from '../tools/renaissance/routes-input.mjs';
import {fit,skinDistance} from '../tools/renaissance/routes-fit.mjs';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {poseCard} from '../src/ensemble.js';
import {sharedStart} from '../tools/renaissance/routes.mjs';

// Revisit the actual three held contact observations at 0e26c60. Keep
// both branches, native inputs, exact contact ticks and original matchups.
const cards=scripts(0);
for(const [id,find,ids,started,touched,limb] of [
  ['head_bop',s=>s.kind==='direct'&&s.inputs[0].act==='punch'&&s.inputs[0].x===0&&
    s.inputs[0].z===1&&!s.inputs[0].guard,['holly_claw','dale'],2,10,'Hand'],
  ['shining_wizard_kick',s=>s.kind==='recipe'&&s.code==='PPPK',['chelsea','wrecking_ball'],125,140,'Shin']
]){
  test(id+' uses its fitted contact landmark on the awarded tick',async t=>{
    const script=cards.find(s=>!s.seat&&find(s));
    assert.deepEqual(script.ids,ids);
    assert.equal(script.seed,17);
    const pick=chooseRoutes([discover(script)]).find(p=>p.move===id);
    assert.equal(pick.tick,started);
    const hit=await fit(script,pick,false),guard=await fit(script,pick,true);
    assert.equal(sharedStart(pick,hit,guard),true);
    for(const [i,r] of [hit,guard].entries()){
      const e=r.row.results[0],g=e.pose.geometry;
      t.diagnostic([id,e.outcome,g.from,g.to,'joint',g.jointGapM,'skin',r.skin?.gapM].join(' '));
      assert.equal(e.tick,touched);
      assert.equal(e.outcome,i?'block':'hit');
      assert.equal(g.from,'right'+limb);
      assert.equal(g.to,i?'leftHand':'head');
      assert.equal(r.skin.tick,touched);
      assert.ok(g.jointGapM<.24);
      assert.ok(r.skin.gapM<.045);
      assert.deepEqual(r.issues,[]);
    }
  });
}

test('blocked Wizard reaches the glove at contact and releases without extending the thigh',async t=>{
  const s=cards.find(s=>s.kind==='recipe'&&s.code==='PPPK'&&s.seat===0);
  const pick=chooseRoutes([discover(s)]).find(p=>p.move==='shining_wizard_kick');
  await preload(s.ids);
  const actors=s.ids.map(fittedActor),[a,b]=actors;
  const distances=[];
  let previous;
  try{
    const r=drive(s,{pick,guard:true,pose(m,j){
      poseCard(actors,m);
      for(const actor of actors)actor.root.updateMatrixWorld(true);
      j.submit(actors);
      if(m.tick<136||m.tick>142)return;
      const leg=a.contacts[1].leg,knee=leg.lower.getWorldPosition(new Vector3());
      assert.ok(Math.abs(knee.distanceTo(leg.upper.getWorldPosition(new Vector3()))-leg.first)<1e-5);
      if(previous)assert.ok(previous.distanceTo(a.weightShift.delta)<=.105001);
      previous=a.weightShift.delta.clone();
      // The front of the kneecap straddles the two weighted segments.
      const at=from=>skinDistance(a,b,{from,to:'leftHand'}).gapM;
      distances.push(Math.min(at('rightShin'),at('rightThigh')));
    }});
    assert.equal(r.replay,r.authority);
    assert.equal(r.row.results[0].tick,140);
    t.diagnostic('Kneecap to guard in mm, ticks 136 to 142 — '+distances.map(d=>Math.round(1000*d)).join(' '));
    assert.equal(distances.length,7);
    assert.ok(distances.slice(0,4).every(d=>d>.015));
    assert.ok(distances[4]<.01);
    assert.ok(distances.at(-1)>.04);
  }finally{for(const a of actors)a.release();}
});

test('a native sprint and Grapple witness the Spear shoulder against the chest',async t=>{
  const script=cards.find(s=>s.kind==='sprint'&&s.seat===0&&s.inputs[0].act==='grapple');
  const [pick]=chooseRoutes([discover(script)]);
  assert.equal(pick.move,'spear');
  const hit=await fit(script,pick,false),guard=await fit(script,pick,true);
  assert.ok(sharedStart(pick,hit,guard));
  for(const r of [hit,guard]){
    const g=r.row.results[0].pose.geometry;
    t.diagnostic([pick.move,r.row.results[0].outcome,g.from,g.to,'joint',g.jointGapM,'skin',r.skin?.gapM].join(' '));
    assert.equal(g.from,'rightUpperArm');
    assert.equal(g.to,'chest');
    assert.ok(g.jointGapM<.266);
    assert.ok(r.skin.gapM<.015);
    assert.deepEqual(r.issues,[]);
  }
});
