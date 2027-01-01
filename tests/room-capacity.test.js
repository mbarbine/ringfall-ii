// tests/room-capacity.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {RingRoom} from '../edge/worker.js';
import {createMatch,nearest,partnerSpot,step} from '../src/simulation.js';
import {contextualChoice} from '../src/context-command.js';
import {packFrame,publicFrame,readFrame,roomSampleProjector} from '../src/broadcast.js';
import {sparseRoomRows} from '../src/room-rows.js';
import {roomFormats} from '../src/room-formats.js';

const ids=['chad','dale','sonny','mondo','steve','nova'];
const trios=()=>createMatch({mode:'tag',ids,seed:13});
const quiet=ids.map(()=>({}));

test('six-player tag admits complete teams and every slot targets the opposing corner',()=>{
  assert.deepEqual(roomFormats.map(r=>r.size),[2,3,4,5,6]);
  for(const invalid of [ids.slice(0,5),[...ids,'gil']])
    assert.throws(()=>createMatch({mode:'tag',ids:invalid}),/Invalid match card/);
  const m=trios();
  assert.deepEqual(m.players.map(p=>p.id),ids);
  for(const f of m.players)assert.notEqual(nearest(m,f).slot%2,f.slot%2);
  step(m,ids.map(()=>({act:'punch',pressId:1})));
  for(const f of m.players){
    assert.equal(f.inputReceipts.at(-1).status,'started');
    assert.equal(f.mode,'attack');
    assert.notEqual(f.target%2,f.slot%2);
  }
});

for(const corner of [0,1])test('third teammate in corner '+corner+' can save, assist and decide the match',()=>{
  const m=trios(),mate=m.players[corner],extra=m.players[corner+4],rival=m.players[1-corner];
  Object.assign(extra,{x:mate.x,z:mate.z+.8});
  Object.assign(rival,{x:mate.x+.6,z:mate.z});
  Object.assign(mate,{mode:'grip',target:rival.slot});
  Object.assign(rival,{mode:'held',target:mate.slot});
  assert.equal(partnerSpot(m,extra)?.mate,mate);
  assert.equal(contextualChoice(m,extra,rival,{act:'action'}).word,'Assist');
  m.pin={defender:mate.slot,attacker:rival.slot,age:20,kicks:0};
  mate.mode='covered';rival.mode='cover';
  assert.equal(contextualChoice(m,extra,rival,{act:'action'}).word,'Save');
  assert.equal(partnerSpot(m,extra)?.kind,'save');
  step(m,quiet.map((c,i)=>i===extra.slot?{act:'action',pressId:1}:c));
  assert.equal(m.pin,null);
  assert.ok(m.events.some(e=>e.type==='pin-save'&&e.slot===extra.slot));
  const decision=trios();
  decision.players[5-corner].hp=10;
  decision.tick=decision.limit-1;
  step(decision,quiet);
  assert.equal(decision.result.method,'Team time decision');
  assert.equal(decision.result.team,corner);
});

test('expanded bookings decline incompatible clients before taking a seat',async()=>{
  const card={ids,mode:'tag',host:'fixture',rules:39,expires:Date.now()+60000};
  const room=new RingRoom({storage:{get:async()=>card}},{});
  for(const query of ['v=4','v=4&maxPlayers=4','v=3&maxPlayers=6']){
    const r=await room.fetch(new Request('https://room/?rules=39&'+query));
    assert.equal(r.status,409);
    assert.equal(room.seats.size,0);
  }
});

test('per-broadcast reuse preserves every viewer projection and each delta boundary byte for byte',()=>{
  const m=trios(),history=new Set();
  for(let tick=0;tick<64;tick++){
    step(m,ids.map((_,i)=>tick%25===0?{act:i%2?'kick':'punch',pressId:tick+1}:{}));
    if(m.tick%4)continue;
    const base={event:0,tick:0,history};
    for(const p of m.players)p.inputFeedback={seq:2,tick,act:'punch',move:'drive',status:'queued',pressId:7};
    for(const from of [base,{event:m.serial,tick:m.tick-4}]){
      const project=roomSampleProjector(m,from);
      for(const viewer of [5,0,3,4,2,1,5]){
        const direct=packFrame(m,from.event,undefined,undefined,from.tick,viewer,from.history);
        assert.equal(JSON.stringify(project(viewer,false)),JSON.stringify(direct));
        assert.equal(JSON.stringify(project(viewer,true)),JSON.stringify(sparseRoomRows(direct)));
      }
    }
    for(const f of m.players)for(const row of [...f.inputReceipts,...f.actionTransitions])history.add(row);
  }
});

for(let owner=0;owner<6;owner++)for(let distance of [2,4]){
  const helper=(owner+distance)%6;
  test('team lift from slot '+owner+' credits only assisting slot '+helper,()=>{
    const m=trios(),a=m.players[owner],b=m.players[owner^1],c=m.players[helper];
    Object.assign(a,{x:-.3,z:0,angle:Math.PI/2});
    Object.assign(b,{x:.3,z:0,angle:-Math.PI/2});
    Object.assign(c,{x:0,z:1});
    const press=(i,act)=>step(m,quiet.map((_,j)=>j===i?{act,pressId:1}:{}));
    press(owner,'grapple');
    press(helper,'action');
    assert.equal(c.mode,'assist');
    for(let t=0;t<60;t++)step(m,quiet);
    assert.equal(b.mode,"down");
    assert.equal(b.duration,168);
    while(m.tick<220)step(m,quiet);
    assert.equal(m.events.filter(e=>e.type==='team-finish').length,1);
    assert.ok(b.hp<100);
    assert.equal(c.hits,1);
    assert.equal(m.players[(owner+6-distance)%6].hits,0);
    for(const f of [a,b,c])assert.equal(f.mode,'ready');
  });
}

function occupiedRoom({size,mode},storage={}){
  const room=new RingRoom({waitUntil(){},storage:{
    async delete(){},async deleteAlarm(){},...storage
  }},{});
  room.card={ids:ids.slice(0,size),mode,rules:39};
  const peers=room.card.ids.map((_,slot)=>{
    const peer={messages:[],send(s){this.messages.push(JSON.parse(s));},close(){this.closed=true;}};
    room.clients.set(slot,peer);
    room.seats.set(slot,String(slot));
    room.compact.add(slot);
    room.recovery.add(slot);
    room.sparse.add(slot);
    return peer;
  });
  return {room,peers};
}

for(const format of roomFormats)for(let i=0;i<format.size;i++)
  test(format.size+' seats: leaving slot '+i+' settles every remaining viewer exactly once',()=>{
    const {room,peers}=occupiedRoom(format);
    room.match=createMatch({...room.card,seed:11});
    const initial=peers.map((_,slot)=>publicFrame(room.match,slot));
    room.leave(i,peers[i],false);
    room.leave(i,peers[i],true);
    assert.equal(room.closed,true);
    assert.equal(room.missing.size,0);
    for(const [slot,p] of peers.entries()){
      if(slot===i)continue;
      assert.equal(p.closed,true);
      assert.equal(p.messages.length,1);
      const frame=readFrame(initial[slot],p.messages[0].frame);
      assert.equal(frame.viewer,slot);
      assert.equal(frame.phase,'result');
      if(format.mode==='royale'){
        assert.equal(frame.result.method,'No contest');
        assert.equal(frame.result.winner,null);
      }else{
        assert.equal(frame.result.method,'Forfeit');
        assert.equal(frame.result.winner,i^1);
        if(format.mode==='tag')assert.equal(frame.result.team,1-i%2);
      }
    }
  });

test('a departure while storing the start never boots a five-seat trios match or rearms its alarm',async()=>{
  const saving=Promise.withResolvers(),writes=[];
  const {room,peers}=occupiedRoom(roomFormats.at(-1),{
    put(){writes.push('save');return saving.promise;},
    async setAlarm(){writes.push('schedule');},
    async deleteAlarm(){writes.push('cancel');}
  });
  const starting=room.start();
  assert.deepEqual(writes,['save']);
  room.leave(5,peers[5],true);
  saving.resolve();
  await starting;
  assert.equal(room.closed,true);
  assert.equal(room.tickTimer,null);
  assert.ok(!room.match);
  assert.deepEqual(writes,['save','cancel']);
  for(const p of peers.slice(0,5)){
    assert.equal(p.closed,true);
    assert.deepEqual(p.messages,[]);
  }
});
