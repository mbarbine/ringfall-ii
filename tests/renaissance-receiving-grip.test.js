import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from 'three';
import {roster} from '../src/league.js';
import {poseCard} from '../src/ensemble.js';
import {openExchange} from '../tools/dockyard/episode.js';
import {fittedActor,preload} from '../tools/grip-continuity.mjs';
import {gripSequence} from '../tools/grip-sequence.mjs';

const cases=[['chad','dale'],['chelsea','wrecking_ball'],['wrecking_ball','chad'],['dale','chelsea'],
  ['vex','britt'],['vex','nova'],['thomas','steve']];
const full=process.env.FRWF_RECEIVER_ROSTER==='1';
function* pairs(){
  if(!full){yield* cases;return;}
  const ids=roster.map(f=>f.id);
  for(let d=1;2*d<=ids.length;d++){
    const count=2*d===ids.length?d:ids.length;
    for(let i=0;i<count;i++)yield [ids[i],ids[(i+d)%ids.length]];
  }
}

const point=bone=>bone.getWorldPosition(new Vector3());
function sample(receiver){
  return receiver.contacts.map(({arm})=>{
    const wrist=point(arm.tip),elbow=point(arm.lower),shoulder=point(arm.upper);
    assert.ok(Math.abs(wrist.distanceTo(elbow)-arm.second)<1e-5);
    assert.ok(Math.abs(shoulder.distanceTo(elbow)-arm.first)<1e-5);
    return {wrist,elbow,upper:arm.upper.quaternion.clone(),lower:arm.lower.quaternion.clone(),
      hand:arm.tip.getWorldQuaternion(new Quaternion())};
  });
}

function compare(before,after){
  return after.map(({wrist,elbow,upper,lower,hand},i)=>({
    wrist:wrist.distanceTo(before[i].wrist),elbow:elbow.distanceTo(before[i].elbow),
    joint:Math.max(upper.angleTo(before[i].upper),lower.angleTo(before[i].lower)),
    hand:hand.angleTo(before[i].hand)
  }));
}

function run(ids,seat,{light=false,skip=0,repeat=false}={}){
  const exchange=openExchange({ids,seat}),actors=ids.map(fittedActor),receiver=actors[1-seat];
  const observations=[];
  let before,held,gap=0,started=false;
  try{
    for(const a of actors){a.lightRig=light;a.qualification={};}
    for(let t=0;t<=70;t++,exchange.advance()){
      const {match}=exchange.row,p=match.players[1-seat];
      if(p.mode==='thrown' && gap++<skip)continue;
      const copy=structuredClone(match);
      poseCard(actors,copy,false,light);
      if(p.mode==='held'){
        held=match.tick;
        before=sample(receiver);
      }
      if(p.mode!=='thrown')continue;
      assert.equal(p.action,'dockyard_powerslam');
      assert.deepEqual(copy,match);
      const expected=match.tick-held<=4 && p.age<=4;
      if(!started)assert.equal(!!receiver.transition.receiveGrip,expected);
      const after=sample(receiver);
      if(repeat){
        const saved=receiver.transition.receiveGrip;
        poseCard(actors,structuredClone(match),false,light);
        assert.equal(receiver.transition.receiveGrip,saved);
        for(const row of compare(after,sample(receiver))){
          assert.ok(row.wrist<1e-6 && row.elbow<1e-6 && row.hand<1e-5 && row.joint<1e-5,
            'same-tick correction accumulated '+JSON.stringify(row));
        }
      }
      observations.push(...compare(before,after).map(r=>({...r,first:!started,age:p.age})));
      before=after;
      started=true;
      if(p.age>=6)break;
    }
    assert.equal(observations.at(-1)?.age,6);
    return observations;
  }finally{actors.forEach(a=>a.release());}
}

function bounds(rows){
  return Object.fromEntries(['wrist','elbow','joint','hand'].map(key=>{
    const v=rows.map(r=>r[key]*1000).sort((a,b)=>a-b);
    return [key,[v[Math.ceil(.95*v.length)-1],v.at(-1)].map(n=>+n.toFixed(3))];
  }));
}

test('both receiving arms continue from the actual held pose through the first six ticks of a Slam',async t=>{
  const selected=[...pairs()],all=[];
  await preload([...new Set(selected.flat())]);
  if(full)assert.equal(selected.length*2,roster.length*(roster.length-1));
  for(const ids of selected)for(const seat of [0,1]){
    const rows=run(ids,seat);
    for(const r of rows){
      const context=ids.join('/')+' seat '+seat+' '+JSON.stringify(r);
      if(r.first)assert.ok(r.wrist<.032 && r.elbow<.055 && r.joint<.18 && r.hand<.18,context);
      if(!r.age)assert.ok(r.wrist>0 && r.elbow>0,context);
      assert.ok(r.wrist<.15 && r.elbow<.225 && r.joint<1 && r.hand<1,context);
    }
    all.push(...rows);
  }
  const first=all.filter(r=>r.first);
  t.diagnostic(JSON.stringify({exchanges:selected.length*2,units:['mm','mrad'],order:['p95','peak'],
    opening:{count:first.length,...bounds(first)},handoff:{count:all.length,...bounds(all)},
    overOneRadian:all.filter(r=>Math.max(r.joint,r.hand)>1).length}));
});

test('a sparse or repeated lift samples the original grip once and skips a stale hold',async()=>{
  const ids=cases[0];
  await preload(ids);
  for(const seat of [0,1]){
    const rows=run(ids,seat,{repeat:true,skip:2});
    assert.ok(rows[0].age===3-seat);
    run(ids,seat,{skip:4});
    const light=run(ids,seat,{light:true});
    assert.deepEqual(run(ids,seat,{light:true,repeat:true}),light);
    assert.ok(light.filter(r=>r.first).every(r=>r.wrist<.032 && r.elbow<.055));
  }
});

test('the front catch follows Throw and an inside combination, never a rear, low or carried release',async()=>{
  const ids=cases[0];
  await preload(ids);
  for(const [name,front] of [['Throw',true],['Punch → knee → Slam',true],['Switch → Slam',false],
      ['Guard + Action',false],['Lift → Slam',false]]){
    const actors=ids.map(fittedActor);
    let seen=false,held;
    try{
      gripSequence(name,{ids,until:80,observe(i,match,f,p){
        if(seen)return;
        poseCard(actors,match,false,false);
        if(p.mode==='held')held=sample(actors[1]);
        if(p.mode!=='thrown')return;
        assert.equal(!!actors[1].transition.receiveGrip,front,name);
        if(front)for(const r of compare(held,sample(actors[1])))assert.ok(r.wrist<.04,name);
        seen=true;
      }});
      assert.ok(seen,name);
    }finally{actors.forEach(a=>a.release());}
  }
});
