import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {roster} from '../src/league.js';
import {poseCard} from '../src/ensemble.js';
import {openExchange} from '../tools/dockyard/episode.js';
import {fittedActor,preload} from '../tools/grip-continuity.mjs';

function* pairs(){
  if(process.env.FRWF_SLEEVE_ROSTER!=='1'){
    yield* [['chad','dale'],['chelsea','wrecking_ball'],['wrecking_ball','chad'],['dale','chelsea']];
    return;
  }
  const ids=roster.map(f=>f.id);
  for(let d=1;2*d<=ids.length;d++){
    const end=2*d===ids.length?d:ids.length;
    for(let j=0;j<end;j++)yield [ids[j],ids[(j+d)%ids.length]];
  }
}

// Drive the real grab and buffered Slam on a fresh pair. Inspect the sleeve
// wrist and axial roll separately. A stationary wrist can hide a flipped arm.
function observe(ids,seat,light=false){
  const actors=ids.map(fittedActor),exchange=openExchange({ids,seat});
  const owner=actors[seat],rows=[];
  let previous,side;
  try{
    for(const a of actors){a.qualification={};a.lightRig=light;}
    for(let t=0;t<=65;t++){
      const {match}=exchange.row,f=match.players[seat];
      const game=structuredClone(match);
      poseCard(actors,game,false,light);
      const contact=owner.qualification.gripPatches?.find(p=>p.name==='sleeve');
      const next=owner.contacts.map(({arm})=>({
        upper:arm.upper.quaternion.clone(),lower:arm.lower.quaternion.clone(),
        hand:arm.tip.getWorldQuaternion(new Quaternion()),
        wrist:arm.tip.getWorldPosition(new Vector3())
      }));
      if(contact||side!==undefined){
        if(contact){
          side??=contact.side;
          assert.equal(side,contact.side);
          assert.equal(f.mode,'grip');
        }else assert.equal(f.mode,'throw');
        const k=Number(side>0),p=previous[k],q=next[k];
        rows.push({phase:!contact?'release':f.age>=10?'loaded':'entry',
          joint:Math.max(q.upper.angleTo(p.upper),q.lower.angleTo(p.lower)),
          hand:q.hand.angleTo(p.hand),wrist:q.wrist.distanceTo(p.wrist),goal:contact?.residual});
        if(!contact)break;
      }
      previous=next;
      exchange.advance();
    }
    assert.equal(rows.at(-1)?.phase,'release');
    return rows;
  }finally{actors.forEach(a=>a.release());}
}

function distribution(samples,key,scale){
  const values=samples.map(s=>s[key]*scale).sort((a,b)=>a-b);
  assert.ok(values.length&&values.every(Number.isFinite));
  return [values[Math.ceil(values.length*.95)-1],values.at(-1)].map(n=>+n.toFixed(3));
}

test('a loaded tie keeps the sleeve aligned as the grip settles and the lift takes over',async t=>{
  const selected=[...pairs()],rows=[];
  await preload([...new Set(selected.flat())]);
  if(process.env.FRWF_SLEEVE_ROSTER==='1')assert.equal(2*selected.length,roster.length*(roster.length-1));
  for(const ids of selected)for(const seat of [0,1]){
    const samples=observe(ids,seat),loaded=samples.filter(x=>x.phase==='loaded');
    const label=ids.join('/')+' initiating seat '+seat;
    assert.ok(loaded.length>=10,label);
    for(const p of loaded){
      assert.ok(p.joint<.32&&p.hand<.32,label+' abrupt roll');
      assert.ok(p.wrist<.06&&p.goal<.001,label+' sleeve target');
    }
    assert.ok(samples.at(-1).wrist<.012,label+' handoff');
    rows.push(...samples);
  }
  for(const phase of ['entry','loaded','release']){
    const samples=rows.filter(r=>r.phase===phase);
    t.diagnostic(JSON.stringify({phase,exchanges:selected.length*2,samples:samples.length,
      order:['p95','max'],jointMrad:distribution(samples,'joint',1000),handMrad:distribution(samples,'hand',1000),
      wristMm:distribution(samples,'wrist',1000),goalMm:phase==='release'?null:distribution(samples,'goal',1000),
      overOneRadian:samples.filter(s=>Math.max(s.joint,s.hand)>1).length}));
  }
});

test('reduced motion on a light rig repeats the critical sleeve transition',async()=>{
  const ids=['wrecking_ball','chad'];
  await preload(ids);
  const rows=observe(ids,1,true);
  assert.deepEqual(observe(ids,1,true),rows);
  const loaded=rows.filter(r=>r.phase==='loaded');
  assert.ok(loaded.length>=10&&loaded.every(r=>r.joint<.32&&r.hand<.32));
});
