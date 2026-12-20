// tests/room-epoch.test.js
// An issued invitation keeps a known authority; an unversioned card cannot guess one.
import test from "node:test";
import assert from "node:assert/strict";
import worker,{RingRoom} from "../edge/worker.js";
import {roomRules} from "../edge/room.js";
import {currentRules} from "../src/league.js";
import {createMatch} from "../src/simulation.js";
import {readFrame} from "../src/broadcast.js";

test("outdated clients receive a reload response before booking new rooms or ranked bouts",async()=>{
  for(const epoch of [null,"30","31","32","33","34","35","36","37","38"])for(const endpoint of ["rooms","ladder"]) {
    const headers={origin:"https://game","content-type":"application/json"};
    if(epoch)headers["x-ringfall-rules"]=epoch;
    const response=await worker.fetch(new Request("https://game/api/"+endpoint,{
      method:"POST",headers,body:JSON.stringify(endpoint==="rooms"?
        {venue:"dome",ids:["chad","dale"]}:{action:"join",id:"chad",token:crypto.randomUUID()})
    }),{});
    assert.equal(response.status,409);
    const body=await response.json();
    assert.equal(body.code,"rules-upgrade");assert.equal(body.rules,currentRules);
    assert.match(body.error,/Reload/);
  }
});

function fixture(card) {
  const data=new Map(card?[["card",structuredClone(card)]]:[]);
  const room=new RingRoom({storage:{get:async key=>data.get(key),
    put:async(key,value)=>data.set(key,structuredClone(value)),setAlarm:async()=>{}}},{});
  return {data,room};
}

async function sockets(run) {
  const native={Response:globalThis.Response,WebSocketPair:globalThis.WebSocketPair,setInterval:globalThis.setInterval};
  class Socket {
    listeners={};sent=[];
    accept(){} send(value){this.sent.push(JSON.parse(value));}
    addEventListener(name,fn){this.listeners[name]=fn;}
    receive(value){this.listeners.message({data:JSON.stringify(value)});}
  }
  globalThis.WebSocketPair=class {constructor(){this[0]=new Socket();this[1]=new Socket();}};
  globalThis.Response=class {
    constructor(body,options){Object.assign(this,options);this.body=body;}
    static json(...args){return native.Response.json(...args);}
  };
  let timer,now=0;
  globalThis.setInterval=fn=>{timer=fn;return null;};
  try {await run({clock:()=>now,advance:ms=>{now+=ms;timer();}});}
  finally {
    globalThis.Response=native.Response;globalThis.setInterval=native.setInterval;
    if(native.WebSocketPair)globalThis.WebSocketPair=native.WebSocketPair;else delete globalThis.WebSocketPair;
  }
}

test("new bookings stamp39 while published30–38 invitations retain their authority and compact codec",async()=>{
  await sockets(async({clock,advance})=>{
    assert.equal(currentRules,39);
    for(const rules of [30,31,32,33,34,35,36,37,38,currentRules]) {
      const legacy=rules<currentRules;
      const booking={ids:["chad","dale"],host:"host",venue:"dome",rules,expires:Date.now()+60000};
      const {room,data}=fixture(legacy?booking:null);
      room.clock=clock;
      if(!legacy) {
        const setup=await room.fetch(new Request("https://room/setup",{method:"POST",body:JSON.stringify(booking)}));
        assert.equal(setup.status,200);
        assert.equal(data.get("card").rules,39);
        for(const query of ["v=3","v=4",...[30,31,32,33,34,35,36,37,38].map(epoch=>"v=4&rules="+epoch)]) {
          const refused=await room.fetch(new Request("https://room/?host=host&"+query));
          assert.equal(refused.status,409);
          assert.equal((await refused.json()).code,"rules-upgrade");
          assert.equal(room.seats.size,0);
        }
      }
      const protocol=legacy?"v=3":"v=4&rules="+currentRules;
      assert.equal((await room.fetch(new Request("https://room/?host=host&"+protocol))).status,101);
      assert.equal(data.get("card").rules,rules);
      // The current browser can join either published epoch with its archived codec.
      assert.equal((await room.fetch(new Request("https://room/?v=4&rules="+currentRules))).status,101);
      assert.equal(room.match.version,rules);
      const peer=room.clients.get(0),initial=structuredClone(room.match);
      peer.receive({seq:1,pressId:1,act:"punch"});
      advance(70);
      const packet=peer.sent.findLast(message=>message.type==="sample").frame;
      assert.equal(packet.p[0].length,rules===38?78:rules>=33 && legacy?72:rules===32?70:legacy?67:91);
      const decoded=readFrame(initial,packet);
      if(legacy) {
        assert.equal(decoded.players[0].actionStart,room.match.players[0].actionStart);
        assert.equal(decoded.players[0].actionInstance,undefined);
        assert.equal(room.match.players[0].inputReceipts,undefined);
        if(rules>=32) {
          assert.equal(packet.p[0][68],room.match.players[0].vx);
          assert.equal(packet.p[0][69],room.match.players[0].vz);
        }
      } else {
        assert.equal(decoded.players[0].actionInstance,room.match.players[0].actionInstance);
        assert.ok(decoded.players[0].inputReceipts.some(row=>row.pressId===1 && row.status==="started"));
      }
    }
  });
});

test("an ambiguous legacy invitation is not assigned from its TTL or the joining client's version",async()=>{
  for(const ranked of [false,true])for(const query of ["v=3","v=4&rules="+currentRules]) {
    const booking={ids:["chad","dale"],host:"host",venue:"dome",expires:Date.now()+(ranked?30000:900000),
      ...(ranked?{ranked:"legacy-room",passes:["host","peer"]}:{})};
    const {room,data}=fixture(booking);
    const response=await room.fetch(new Request("https://room/?host=host&"+query));
    assert.equal(response.status,409);
    const body=await response.json();
    assert.equal(body.code,"room-version-unknown");
    assert.match(body.error,/Create a new room/);
    assert.deepEqual(data.get("card"),booking,"no guessed epoch or new expiry is persisted");
    assert.equal(room.match,undefined);
    assert.equal(room.seats.size,0);
  }
});

test("a still-live legacy authority can identify its own unversioned card without restarting",async()=>{
  await sockets(async()=>{
    for(const rules of [30,31,32,33,34,35,36,37,38]) {
      const booking={ids:["chad","dale"],host:"host",venue:"dome",started:true,expires:Date.now()+60000};
      const {room,data}=fixture(booking);
      const live=room.match=createMatch({rules,ids:booking.ids,seed:17,mode:"online"});
      const response=await room.fetch(new Request("https://room/?host=host&v=4&rules="+currentRules));
      assert.equal(response.status,101);
      assert.equal(data.get("card").rules,rules);
      assert.equal(room.match,live);
      assert.equal(room.match.tick,0);
      assert.equal(room.clients.get(0).sent.some(packet=>packet.type==="start"),false);
    }
  });
});

test("public31–38 retain ten headbutt or eligible direct edges, no modern receipts, and their original lease",async()=>{
  await sockets(async({clock})=>{
    for(const rules of [31,32,33,34,35,36,37,38]) {
      const {room}=fixture({ids:["chad","dale"],host:"host",rules,venue:"dome",expires:Date.now()+60000});
      room.clock=clock;
      await room.fetch(new Request("https://room/?host=host&v=3"));
      await room.fetch(new Request("https://room/?v=3"));
      const peer=room.clients.get(0),f=room.match.players[0];
      const actions=rules===31?["headbutt"]:["headbutt","kung","smack","slam","drag",...(rules>=34?["fly"]:[])];
      for(let seq=1;seq<=11;seq++)peer.receive({seq,pressId:seq,act:actions[(seq-1)%actions.length],guard:true});
      assert.equal(room.presses[0].length,10);
      assert.deepEqual(room.presses[0].map(press=>press.command.act),Array.from({length:10},(_,n)=>actions[n%actions.length]));
      assert.ok(room.presses[0].every(press=>press.command.guard && press.command.pressId==null));
      assert.deepEqual(peer.sent.filter(packet=>packet.type==="input").map(packet=>[packet.seq,packet.reason]),[[11,"queue-full"]]);
      assert.equal(f.inputReceipts,undefined);
      room.expireInputs(clock()+599);
      assert.equal(room.presses[0].length,10);
      f.groundPress={act:"kick"};f.rideInputs=[{act:"punch"}];
      f.weaveReply={act:"headbutt"};f.tieQueue={act:"grapple"};
      f.tieFinish={act:"slam"};f.afterThrow={act:"punch"};
      f.haul={start:0,x:1,z:0};
      f.mode="mat";f.matPlay={id:"mount",queued:{act:"kick"}};
      room.expireInputs(clock()+600);
      assert.equal(room.presses[0].length,0);
      assert.equal(f.groundPress,undefined);assert.equal(f.rideInputs,undefined);
      assert.equal(f.weaveReply,undefined);assert.equal(f.tieQueue,undefined);
      assert.equal(f.tieFinish,undefined);assert.equal(f.afterThrow,undefined);
      assert.equal(f.haul,undefined);
      assert.equal(f.matPlay.queued,null);
      assert.equal(f.inputReceipts,undefined);
    }
  });
});

test("persisted or live authority identity must be supported and cannot conflict",()=>{
  for(const rules of [null,undefined,"31",31.5,0,currentRules+1])assert.equal(roomRules({rules},null),null);
  assert.equal(roomRules({rules:30},{version:31}),null);
  assert.equal(roomRules({rules:31},{version:30}),null);
  assert.equal(roomRules({rules:31},null),31);
  assert.equal(roomRules({}, {version:31}),31);
});
