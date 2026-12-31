import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRoomPacketOrder,createRoomPressIngress} from '../edge/room-press-ingress.js';
import {openRoute} from '../tools/renaissance/routes-input.mjs';
import {forecast,planPlay,playScripts} from '../tools/renaissance/standing-play-plan.mjs';
import {pressure} from '../tools/renaissance/standing-pressure.mjs';

test('refusal comes from a full authority queue after a native start in both seats',()=>{
  const scripts=playScripts('smoke',0);
  const cards=planPlay().cases.filter(c=>c.host==='harness');
  assert.deepEqual(new Set(cards.map(c=>c.seat)),new Set([0,1]));
  for(const card of cards){
    const s=scripts[card.trial],p=forecast(s,card.beat,true),original=structuredClone(p);
    const refusal=pressure(s,card,p);
    assert.equal(refusal.status,'observed');
    assert.equal(refusal.same,true);
    assert.equal(refusal.observed,refusal.control);
    assert.equal(refusal.refused,true);
    assert.equal(refusal.settled,true);
    assert.equal(refusal.burst.at(-1).receipts[0].reason,'queue-full');
    assert.ok(refusal.burst.every((b,i)=>b.pressId===refusal.edge.pressId+i+1&&b.tick===card.tick+i+1));
    assert.equal(refusal.readChanged,true);
    assert.deepEqual(p,original);
    assert.deepEqual(pressure(s,card,p),refusal);
    assert.throws(()=>pressure(s,card,forecast(s,card.beat,false)),/guarded/);
    assert.throws(()=>pressure(s,card,{...p,arithmetic:'isolated'}),/native/);
    assert.throws(()=>pressure(s,{...card,book:'trial'},p),/native/);
    assert.throws(()=>pressure(s,{...card,beat:card.beat+1},p),/booked/);
    p.states[0]='forged';
    assert.throws(()=>pressure(s,card,p),/opening/);
  }
});

function kickPair(seat,repeat){
  const {m,advance}=openRoute({kind:'direct',seed:1,ids:['holly_claw','dale'],seat});
  const f=m.players[seat],accept=createRoomPacketOrder(m),receive=createRoomPressIngress();
  const room={match:m,receivedAt:[],clock:()=>m.tick,inputs:[],presses:[[],[]]};
  const peer={send:()=>assert.fail('unexpected capture refusal')};
  function tick(id){
    const seq=m.tick+1;
    const edge={x:0,z:0,act:id?'kick':null,...(id?{pressId:id}:{})};
    assert.equal(accept(m,false,seq),true);
    receive(room,seat,peer,seq,edge);
    assert.equal(accept(m,false,seq),false);
    if(id===1&&seq>1)assert.equal(room.presses[seat].length,0);
    const delivered=room.presses[seat].shift()?.command??room.inputs[seat];
    advance(m,{[seat]:delivered,[1-seat]:{guard:true}});
  }
  tick(1);
  while(f.mode!=='ready'&&m.tick<100)tick(repeat?1:null);
  assert.equal(f.mode,'ready');
  assert.equal(f.inputReceipts.length,1);
  tick(2);
  assert.equal(f.actionPressId,2);
  return m;
}
test('repeated room Kick identity cannot change the next selected action or read history',()=>{
  for(const seat of [0,1]){
    const m=kickPair(seat,false);
    assert.deepEqual(kickPair(seat,true),m);
    if(seat===0)assert.equal(m.players[seat].action,'post_front_kick');
  }
});
