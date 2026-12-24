// tests/room-client.test.js
// Keep transport ordering independent of lobby, match and presentation callbacks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {joinRoom} from '../src/rooms.js';

function transportFixture(t) {
  const originals={WebSocket:globalThis.WebSocket,location:globalThis.location,
    setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
  const sockets=[],timers=new Map();
  let timerId=0;
  class Socket {
    readyState=0;sent=[];
    constructor(url){this.url=new URL(url);sockets.push(this);}
    send(data){assert.equal(this.readyState,1);this.sent.push(JSON.parse(data));}
    open(){this.readyState=1;}
    receive(message){this.onmessage?.({data:JSON.stringify(message)});}
    close(code=1000){this.readyState=3;this.onclose?.({code});}
  }
  globalThis.WebSocket=Socket;
  globalThis.location=new URL('https://room-fixture.invalid/');
  globalThis.setTimeout=(callback,delay)=>{timers.set(++timerId,{callback,delay});return timerId;};
  globalThis.clearTimeout=id=>timers.delete(id);
  t.after(()=>{
    for(const [key,value] of Object.entries(originals)) {
      if(value===undefined)delete globalThis[key];else globalThis[key]=value;
    }
  });
  return {sockets,timers};
}

test('lobby releases, first attacks and rematches keep one socket command sequence',t=>{
  const {sockets}=transportFixture(t),messages=[];
  const room=joinRoom({code:'fixture',host:'fixture-host',onLost:()=>assert.fail('Unexpected disconnect'),
    onMessage:message=>{
      messages.push(message.type);
      if(message.type==='start')room.sendInput({act:'punch',pressId:1});
    }});
  const socket=sockets[0];socket.open();
  // A late lobby release can arrive after the authority creates the match.
  assert.equal(room.sendInput({neutral:true,seq:400}),true);
  socket.receive({type:'seat',slot:0,ticket:'fixture-ticket'});
  socket.receive({type:'start',match:{phase:'live'}});
  socket.receive({type:'start',match:{phase:'live'}});
  room.sendInput({x:1,guard:true});
  assert.deepEqual(socket.sent.map(packet=>packet.seq),[1,2,3,4]);
  assert.deepEqual(socket.sent.slice(1,3).map(packet=>[packet.act,packet.pressId]),
    [['punch',1],['punch',1]],'Match-local physical IDs are independent of transport order');
  assert.deepEqual(messages,['seat','start','start']);
  room.send(JSON.stringify({type:'rematch'}));
  assert.deepEqual(socket.sent.at(-1),{type:'rematch'});
  room.close();
  assert.equal(room.sendInput({act:'kick',pressId:2}),false);
});

test('only a replacement physical socket resets its command sequence',t=>{
  const {sockets,timers}=transportFixture(t),lost=[],messages=[];
  const room=joinRoom({code:'fixture',onMessage:message=>messages.push(message.type),
    onLost:retrying=>lost.push(retrying)});
  const old=sockets[0];
  assert.equal(room.sendInput({act:'punch',pressId:1}),false);
  old.open();old.receive({type:'seat',slot:0,ticket:'fixture-ticket'});
  old.receive({type:'start',match:{phase:'live'}});
  room.sendInput({neutral:true});room.sendInput({act:'punch',pressId:1});
  old.close(4001);
  assert.equal(room.sendInput({act:'kick',pressId:2}),false);
  assert.deepEqual(lost,[true]);
  assert.equal(timers.size,1);
  const [id,retry]=timers.entries().next().value;
  assert.equal(retry.delay,750);timers.delete(id);retry.callback();
  const fresh=sockets[1];
  assert.equal(fresh.url.searchParams.get('resume'),'fixture-ticket');
  assert.equal(room.sendInput({act:'kick',pressId:2}),false);
  const before=messages.length;
  old.receive({type:'start',match:{phase:'live'}});
  assert.equal(messages.length,before,'The old socket cannot restart the client');
  fresh.open();fresh.receive({type:'seat',slot:0,ticket:'rotated-fixture-ticket'});
  fresh.receive({type:'start',resumed:true,match:{phase:'live'}});
  room.sendInput({act:'kick',pressId:1});room.sendInput({x:-1});
  assert.deepEqual(old.sent.map(packet=>packet.seq),[1,2]);
  assert.deepEqual(fresh.sent.map(packet=>packet.seq),[1,2]);
  assert.equal(fresh.sent[0].pressId,1);
  room.close();assert.equal(timers.size,0);
});

test('independent room connections cannot reset or consume each other command numbers',t=>{
  const {sockets}=transportFixture(t);
  const options={code:'fixture',onMessage:()=>{},onLost:()=>{}};
  const host=joinRoom({...options,host:'fixture-host'}),guest=joinRoom(options);
  sockets.forEach(socket=>socket.open());
  host.sendInput({neutral:true});
  host.sendInput({act:'punch',pressId:1});guest.sendInput({act:'kick',pressId:1});
  sockets[1].receive({type:'start',match:{phase:'live'}});
  host.sendInput({x:1});
  assert.deepEqual(sockets[0].sent.map(packet=>packet.seq),[1,2,3]);
  assert.deepEqual(sockets[1].sent.map(packet=>packet.seq),[1]);
  host.close();guest.close();
});
