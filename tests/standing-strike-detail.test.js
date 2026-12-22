// tests/standing-strike-detail.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {routes,strikeTake} from '../tools/standing-strike-review.mjs';
import {standingDetail,handPath,foldHeel,guideKnee} from '../src/standing-strike-detail.js';

const actor={rules:39,planted:true,kickingSide:1};
const attack={mode:'attack',action:'front_kick',duration:34};
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const far={low_kick:'front_kick',vine_sweep_kick:'rattle_calf_kick',crane_high_kick:'rio_roundhouse'};

// Chad vs Dale at 31c255fe. Tick of contact, first ready tick, world-space
// hit and guarded wrist/ankle landmarks in mm. No acceptance by move name.
const reference={
  jab:[8,25,[897,1379,-14],[715,1186,-153]],
  left_hook:[8,25,[897,1692,91],[749,1743,115]],
  right_hook:[8,25,[897,1692,-109],[749,1658,-121]],
  uppercut:[12,29,[832,1692,-60],[738,1659,-128]],
  shovel_hook:[8,25,[897,1379,-12],[713,1186,-148]],
  heavy:[8,25,[897,1379,-12],[713,1186,-148]],
  low_punch:[8,25,[897,1379,-13],[714,1186,-150]],
  high_punch:[8,25,[900,1757,-62],[731,1658,-124]],
  chop:[8,25,[897,1379,-14],[715,1186,-153]],
  slap:[6,23,[901,1377,-17],[715,1186,-153]],
  low_kick:[11,32,[737,489,-217],[579,655,-328]],
  front_kick:[14,34,[908,1387,-4],[715,1187,-154]],
  vine_sweep_kick:[10,31,[730,488,-211],[583,636,-317]],
  crane_high_kick:[9,29,[924,1749,-61],[733,1658,-128]],
  wheel_kick:[11,32,[923,1757,-57],[731,1658,-124]],
  heel_drop_kick:[15,36,[914,1762,-51],[731,1660,-124]],
  inside_reap_kick:[11,32,[667,529,207],[582,646,-325]],
  inside_shin_kick:[11,32,[667,529,207],[582,646,-325]],
  low_shin_kick:[10,31,[734,488,-215],[581,647,-323]],
  crescent_axe_kick:[14,35,[916,1761,-53],[731,1660,-124]],
  rio_roundhouse:[15,36,[1234,1762,-52],[1052,1660,-127]],
};

test('standing detail stays off earlier rules, other actions and occupied hands',()=>{
  for(const change of [{rules:38},{planted:false},{turning:true},{runningStrike:true},{objectPose:{}}]){
    assert.equal(standingDetail({...actor,...change},attack),null);
  }
  for(const change of [{flight:{}},{airFrom:{}},{guard:true},{mode:'mat'},{mode:'stun'},{action:'jumping_knee'}]){
    assert.equal(standingDetail(actor,{...attack,...change}),null);
  }
});

test('a short recovery never edits the contact or final pose and checks withdraw sooner',()=>{
  const profile=standingDetail(actor,attack);
  const heel=(side,age,remaining=20,block=false)=>{
    const offset=new Vector3();
    foldHeel(offset,new Vector3(),profile,attack.action,side,age,remaining,1,block);
    return offset;
  };
  for(const t of [0,1,2,10,11])assert.equal(heel(1,t,11).length(),0);
  assert.ok(heel(1,6,11).length()>.1);
  assert.deepEqual(heel(-1,6),heel(1,6).multiply(new Vector3(-1,1,1)));
  assert.ok(heel(1,6,20,true).z<heel(1,6).z);
  const f={...attack,action:'right_hook',duration:25,confirmed:true,hit:true};
  const hand=standingDetail({...actor,kickingSide:0},f);
  for(const age of [0,7,8,9,10,24]){
    const offset=new Vector3();
    handPath(offset,new Vector3(),hand,{...f,age},8,1,.65,.1,true);
    assert.equal(offset.length(),0);
  }
});

test('the knee stays in a continuous bend plane as the boot crosses hip height',()=>{
  const profile=standingDetail(actor,attack);
  for(const side of [-1,1]){
    let previous;
    for(let i=-20;i<=20;i++){
      const ray=new Vector3(.4*side,i/20,.6).normalize();
      const pole=ray.clone();
      guideKnee(pole,side,.55,ray,profile);
      assert.ok(Math.abs(pole.dot(ray))<1e-8 && Math.abs(pole.length()-1)<1e-8);
      if(previous)assert.ok(previous.dot(pole)>.98);
      previous=pole;
    }
  }
});

test('local standing routes keep one resolution, planted contact, defense and range selection',async()=>{
  const returns={};
  assert.deepEqual(routes.map(([id])=>id),Object.keys(reference));
  for(const route of routes){
    const [id,button]=route,[wind,ready,clean,guard]=reference[id];
    for(const defense of ['hit','block','short']){
      const take=await strikeTake(route,{defense});
      const label=id+' '+defense,miss=defense==='short';
      const expected=miss?(far[id]??id):id;
      assert.equal(take.action,expected,label);
      assert.equal(take.events.length,1,label);
      const [event]=take.events;
      assert.equal(event.move,expected,label);
      assert.equal(event.outcome,defense,label);
      assert.equal(take.hp===100,miss,label);
      assert.ok(take.ready>take.wind && take.ready<60,label);
      const tip=(button==='kick'?14:8)-(take.side<0?3:0);
      const frames=take.frames;
      const at=t=>frames.find(frame=>frame.i===t).body[tip];
      for(const {body,rival} of frames){
        assert.ok([...body,...rival].every(p=>p.every(Number.isFinite)),label);
      }
      if(miss)continue;
      assert.equal(event.t-take.started,wind,label);
      assert.equal(take.ready,ready,label);
      assert.ok(distance(at(wind),defense==='hit'?clean:guard)<=3,label+' displaced contact');
      if(defense==='hit')returns[id]=at(wind+8);
      for(let i=1;i<frames.length;i++){
        const prev=frames[i-1].body,next=frames[i].body;
        assert.ok(distance(prev[tip],next[tip])<350,label+' tip jump');
        assert.ok(distance(prev[tip-1],next[tip-1])<410,label+' joint flip');
        if(button==='kick')assert.ok(next[tip][1]>=82,label+' boot below deck');
      }
    }
  }
  // Pairs that previously folded through nearly identical points.
  for(const [a,b] of [['heavy','shovel_hook'],['jab','low_punch'],['crane_high_kick','heel_drop_kick'],
    ['inside_reap_kick','inside_shin_kick'],['wheel_kick','crescent_axe_kick']]){
    assert.ok(distance(returns[a],returns[b])>80,a+' and '+b+' have collapsed to the same return');
  }
});

test('the second seat keeps both hooks and the kick return on a light rig with mismatched builds',async()=>{
  const ids=['left_hook','right_hook','uppercut','front_kick','wheel_kick','inside_reap_kick'];
  for(const id of ids){
    const route=routes.find(r=>r[0]===id);
    for(const defense of ['hit','block','short']){
      const take=await strikeTake(route,{seat:1,light:true,pair:['wrecking_ball','chelsea'],defense});
      const label=id+' '+defense;
      assert.deepEqual(take.events.map(e=>[e.attacker,e.move,e.outcome]),[[1,id,defense]],label);
      assert.equal(take.ready,reference[id][1],label);
      assert.equal(take.hp===100,defense==='short',label);
      const tip=(route[1]==='kick'?14:8)-(take.side<0?3:0);
      const at=t=>take.frames.find(f=>f.i===t).body[tip];
      assert.ok(distance(at(take.wind),at(take.ready))>100,label+' missing recovery');
    }
  }
});
