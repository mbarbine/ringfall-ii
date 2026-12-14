// tests/room-input.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {RingRoom} from "../edge/worker.js";
import {createMatch} from "../src/simulation.js";

test("room packets preserve press order and press-time modifiers through a timer batch",async()=>{
  const native={Response:globalThis.Response,WebSocketPair:globalThis.WebSocketPair,
    setInterval:globalThis.setInterval,now:Date.now};
  let now=1700000000000,timer;
  class Socket {
    listeners={};sent=[];
    accept(){} send(value){this.sent.push(value);}
    addEventListener(type,fn){this.listeners[type]=fn;}
    receive(value){this.listeners.message({data:JSON.stringify(value)});}
  }
  globalThis.WebSocketPair=class {constructor(){this[0]=new Socket();this[1]=new Socket();}};
  globalThis.Response=class {
    constructor(body,options){Object.assign(this,options);}
    static json(...args){return native.Response.json(...args);}
  };
  globalThis.setInterval=fn=>{timer=fn;return null;};
  Date.now=()=>now;
  try {
    const initial=createMatch(),card={rules:initial.version,ids:initial.options.ids,host:"fixture",expires:now+60000};
    let saved;
    const ctx={waitUntil:()=>{},storage:{get:async()=>saved??card,setAlarm:async()=>{},
      put:async(key,value)=>{assert.equal(key,"card");saved=structuredClone(value);}}};
    const room=new RingRoom(ctx,{});
    await room.fetch(new Request("https://room/?host=fixture&v=3"));
    room.start();
    assert.ok(saved.started);
    const restarted=new RingRoom(ctx,{});
    for(const params of ["host=fixture","resume=orphan","v=3"]) {
      const result=await restarted.fetch(new Request("https://room/?"+params));
      assert.equal(result.status,410);
      assert.match((await result.json()).error,/interrupted/);
    }
    const peer=room.clients.get(0),f=room.match.players[0];
    peer.receive({seq:1,act:"punch",x:-1,guard:true});
    peer.receive({seq:2,x:1,guard:false});
    assert.deepEqual(room.presses[0][0].command,{act:"punch",x:-1,z:0,guard:true,run:false});
    now+=17;timer();
    assert.equal(f.action,"slap","later movement must not rewrite the guarded left-hand press");
    room.start();
    peer.receive({seq:3,act:"punch"});peer.receive({seq:4,act:"kick"});
    assert.deepEqual(room.presses[0].map(e=>e.command.act),["punch","kick"]);
    now+=34;timer();
    assert.equal(room.match.players[0].action,"jab");
    assert.equal(room.match.players[0].pendingPresses[0].command.act,"kick");
    for(let i=5;i<11;i++)peer.receive({seq:i,act:"grapple"});
    assert.equal(room.presses[0].length,4);
    const rejected=peer.sent.map(value=>JSON.parse(value)).filter(value=>value.type==="input");
    assert.deepEqual(rejected.map(value=>[value.seq,value.reason]),[[9,"queue-full"],[10,"queue-full"]]);
    peer.receive({seq:11,neutral:true});
    assert.equal(room.presses[0].length,0);
    assert.equal(room.match.players[0].pendingPresses.length,0);
    assert.deepEqual(room.inputs[0],{});
    peer.receive({seq:12,run:true,guard:true,x:1});
    now+=590;timer();
    assert.equal(room.inputs[0].guard,true);
    now+=20;timer();
    assert.deepEqual(room.inputs[0],{act:null});
    peer.receive({seq:13,act:"kick"});
    room.leave(0,peer,true);
    assert.ok(room.presses.every(q=>q.length===0));
    assert.ok(room.match.players.every(p=>!p.buffer && p.pendingPresses.length===0));
  } finally {
    Object.assign(globalThis,{Response:native.Response,setInterval:native.setInterval});
    if(native.WebSocketPair)globalThis.WebSocketPair=native.WebSocketPair;else delete globalThis.WebSocketPair;
    Date.now=native.now;
  }
});
