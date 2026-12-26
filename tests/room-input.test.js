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
    const initial=createMatch(),card={ids:initial.options.ids,host:"fixture",rules:24,expires:now+60000};
    const data=new Map([["card",card]]);
    const room=new RingRoom({storage:{get:async k=>data.get(k),put:async(k,v)=>data.set(k,structuredClone(v)),setAlarm:async()=>{}}},{});
    room.clock=()=>now;
    await room.fetch(new Request("https://room/?host=fixture&v=3"));
    await room.start();
    assert.equal(data.get("card").started,true,"Start marker is durable before the bell");
    const peer=room.clients.get(0),f=room.match.players[0];
    peer.receive({seq:1,act:"punch",x:-1,guard:true});
    peer.receive({seq:2,x:1,guard:false});
    assert.deepEqual(room.presses[0][0].command,{act:"punch",x:-1,z:0,guard:true,run:false});
    now+=17;timer();
    assert.equal(f.action,"slap","later movement must not rewrite the guarded left-hand press");
    await room.start();
    peer.receive({seq:3,act:"punch"});peer.receive({seq:4,act:"kick"});
    assert.deepEqual(room.presses[0].map(e=>e.command.act),["punch","kick"]);
    now+=34;timer();
    assert.equal(room.match.players[0].action,"jab");
    assert.equal(room.match.players[0].pendingPresses[0].command.act,"kick");
    for(let i=5;i<11;i++)peer.receive({seq:i,act:"grapple"});
    assert.equal(room.presses[0].length,4);
    const rejected=peer.sent.map(value=>JSON.parse(value)).filter(value=>value.type==="input");
    assert.deepEqual(rejected.map(value=>[value.seq,value.reason]),[[9,"queue-full"],[10,"queue-full"]]);
    await room.start();
    peer.receive({seq:11,x:1,run:true,guard:true,act:"punch",at:Number.MAX_SAFE_INTEGER});
    const received=room.receivedAt[0];
    now+=900;
    peer.receive({seq:11,x:1,run:true,guard:true});
    assert.equal(room.receivedAt[0],received,"Replayed packet seq cannot extend a held lease");
    room.expireInputs(now);
    assert.equal(room.inputs[0].guard,true);
    now+=100;
    timer();
    assert.deepEqual(room.inputs[0],{x:0,z:0,guard:false,run:false,act:null});
    assert.equal(room.presses[0].length,0,"Stalled rendering cannot release old button edges later");
    peer.receive({seq:12,x:1,run:true,act:"kick"});
    peer.receive({seq:13,neutral:true});
    assert.equal(room.inputs[0].run,false);
    assert.equal(room.presses[0].length,0,"Explicit focus loss cancels queued edges immediately");
    // Exercise the transport policy independently of the simulation's rules
    // fixtures: changing protocol version here does not run a fabricated bout.
    room.match.version=39;
    for(let i=1;i<=12;i++)peer.receive({seq:20+i,pressId:100+i,act:"punch"});
    assert.equal(room.presses[0].length,10);
    const authority=room.match.players[0];
    authority.pendingPresses=[{command:{act:"kick",pressId:90}}];
    authority.buffer={act:"grapple",pressId:91};
    room.clearControls(0,"lease-expired");
    const terminal=authority.inputReceipts.filter(r=>["rejected","canceled"].includes(r.status));
    assert.deepEqual(terminal.map(r=>r.pressId).sort((a,b)=>a-b),[90,91,101,102,103,104,105,106,107,108,109,110,111,112]);
    assert.equal(terminal.find(r=>r.pressId===111).reason,"capture-full");
    assert.equal(terminal.find(r=>r.pressId===101).reason,"lease-expired");
    room.clearControls(0,"lease-expired");
    assert.equal(authority.inputReceipts.length,terminal.length,"Each canceled press has one terminal receipt");
    room.leave(0,peer,true);
    assert.ok(room.presses.every(q=>q.length===0));
    assert.ok(room.match.players.every(p=>!p.buffer && p.pendingPresses.length===0));
  } finally {
    Object.assign(globalThis,{Response:native.Response,setInterval:native.setInterval});
    if(native.WebSocketPair)globalThis.WebSocketPair=native.WebSocketPair;else delete globalThis.WebSocketPair;
    Date.now=native.now;
  }
});

test("a restarted active room cannot silently reassign seats or fabricate a ranked result",async()=>{
  const initial=createMatch(),roomId=crypto.randomUUID();
  const data=new Map([["card",{ids:initial.options.ids,rules:25,host:"fixture",ranked:roomId,
    started:true,expires:Date.now()+60000,absoluteExpires:Date.now()+60000}]]);
  const tasks=[],submitted=[];
  const room=new RingRoom({waitUntil:task=>tasks.push(task),storage:{
    get:async k=>data.get(k),put:async(k,v)=>data.set(k,v),delete:async keys=>{
      for(const key of Array.isArray(keys)?keys:[keys])data.delete(key);
    },deleteAlarm:async()=>{},setAlarm:async()=>{}}},{LADDER:{idFromName:id=>id,get:()=>({
      fetch:async(url,options)=>{submitted.push(JSON.parse(options.body));return Response.json({abandoned:true});}})}});
  const response=await room.fetch(new Request("https://room/?host=fixture&v=3"));
  assert.equal(response.status,410);
  assert.equal((await response.json()).code,"room-interrupted");
  await Promise.all(tasks);
  assert.deepEqual(submitted,[{room:roomId,winner:null,abandoned:true}]);
  assert.equal(room.match,undefined);
  assert.equal(room.seats.size,0);
  assert.equal(data.has("card"),false);
});

test("restart recovery preserves a finished decision awaiting ladder delivery",async()=>{
  const decision={room:crypto.randomUUID(),winner:1,abandoned:false};
  const data=new Map([["decision",decision]]),tasks=[],sent=[];
  const room=new RingRoom({waitUntil:task=>tasks.push(task),storage:{
    get:async key=>data.get(key),put:async(k,v)=>data.set(k,v),
    delete:async keys=>keys.forEach(k=>data.delete(k)),deleteAlarm:async()=>{},setAlarm:async()=>{}}},
    {LADDER:{idFromName:id=>id,get:()=>({fetch:async(_url,options)=>{
      sent.push(JSON.parse(options.body));return Response.json({ratings:[988,1012]});}})}});
  room.card={ranked:decision.room};
  room.finish();
  await Promise.all(tasks);
  assert.deepEqual(sent,[decision]);
  assert.equal(data.has("decision"),false);
});

test("a resumed seat admits fresh press IDs while neutral, heartbeat and lease expiry keep the current identity",async()=>{
  const native={Response:globalThis.Response,WebSocketPair:globalThis.WebSocketPair,
    setInterval:globalThis.setInterval,now:Date.now};
  let now=1700000000000,timer;
  class Socket {
    listeners={};sent=[];
    accept(){} send(value){this.sent.push(JSON.parse(value));}
    addEventListener(type,fn){this.listeners[type]=fn;}
    receive(value){this.listeners.message({data:JSON.stringify(value)});}
    disconnect(){this.listeners.close({code:4001});}
  }
  globalThis.WebSocketPair=class {constructor(){this[0]=new Socket();this[1]=new Socket();}};
  globalThis.Response=class {
    constructor(body,options){Object.assign(this,options);}
    static json(...args){return native.Response.json(...args);}
  };
  globalThis.setInterval=fn=>{timer=fn;return null;};
  Date.now=()=>now;
  try {
    const card={ids:["chad","dale"],venue:"dome",host:"fixture",rules:39,expires:now+60000};
    const data=new Map([["card",card]]);
    const room=new RingRoom({storage:{get:async k=>data.get(k),put:async(k,v)=>data.set(k,structuredClone(v)),setAlarm:async()=>{}}},{});
    room.clock=()=>now;
    await room.fetch(new Request("https://room/?host=fixture&v=4&rules=39"));
    await room.fetch(new Request("https://room/?v=4&rules=39"));
    assert.equal(room.match.version,39);
    const oldPeer=room.clients.get(0),opponent=room.clients.get(1),f=room.match.players[0];
    const advance=()=>{now+=17;timer();};
    oldPeer.receive({seq:1,pressId:50,act:"punch"});
    opponent.receive({seq:1,pressId:80,act:"kick"});
    advance();
    assert.equal(f.lastInputPressId,50);
    assert.equal(f.inputReceipts.find(r=>r.pressId===50)?.status,"started");
    const history=structuredClone(f.inputReceipts),receiptSeq=f.inputReceiptSeq;
    oldPeer.receive({seq:2});
    oldPeer.receive({seq:3,neutral:true});
    assert.equal(f.lastInputPressId,50);
    assert.deepEqual(f.inputReceipts,history,"Ordinary focus changes cannot reset press deduplication");
    oldPeer.receive({seq:4,x:1,run:true});
    now+=1000;room.expireInputs(now);
    assert.equal(f.lastInputPressId,50);
    assert.equal(f.inputReceiptSeq,receiptSeq);
    assert.deepEqual(f.inputReceipts,history,"A held-state timeout retains the same owner's history");
    assert.equal((await room.fetch(new Request("https://room/?host=fixture&v=4&rules=39"))).status,409);
    assert.deepEqual(f.inputReceipts,history,"A refused admission cannot clear accepted history");

    oldPeer.receive({seq:5,pressId:51,act:"kick"});advance();
    oldPeer.receive({seq:6,pressId:52,act:"grapple"});
    assert.equal(room.presses[0].at(-1).command.pressId,52);
    const ticket=room.seats.get(0);
    oldPeer.disconnect();
    assert.ok(room.missing.has(0));
    assert.equal(f.inputReceipts.find(r=>r.pressId===52)?.status,"canceled");
    assert.ok(room.presses.every(q=>q.length===0));
    assert.ok(room.match.players.every(p=>!p.pendingPresses.length && !p.buffer));
    const canceledSeq=f.inputReceiptSeq,action=f.actionInstance;
    const otherHistory=structuredClone(room.match.players[1].inputReceipts);
    assert.equal((await room.fetch(new Request("https://room/?v=4&rules=39&resume=invalid"))).status,403);
    assert.equal(f.lastInputPressId,51);

    await room.fetch(new Request("https://room/?v=4&rules=39&resume="+ticket));
    const fresh=room.clients.get(0);
    assert.notEqual(fresh,oldPeer);
    assert.notEqual(room.seats.get(0),ticket);
    assert.equal(f.lastInputPressId,undefined);
    assert.equal(f.pressSerial,0);
    assert.deepEqual(f.inputReceipts,[]);
    assert.equal(f.inputFeedback,null);
    assert.equal(f.inputReceiptSeq,canceledSeq,"Observers retain a monotonically increasing receipt sequence");
    assert.equal(f.actionInstance,action,"Rejoining cannot restart the active animation");
    assert.equal(room.match.players[1].lastInputPressId,80);
    assert.deepEqual(room.match.players[1].inputReceipts,otherHistory,"Only the newly admitted seat resets");
    assert.equal(fresh.sent.find(packet=>packet.type==="start").resumed,true);

    oldPeer.receive({seq:9999,pressId:9999,act:"punch"});
    assert.equal(room.presses[0].length,0,"The disconnected socket cannot submit into the new namespace");
    fresh.receive({seq:1,pressId:1,act:"kick"});
    for(let i=0;i<90 && !f.inputReceipts.some(r=>r.pressId===1 && r.status==="started");i++)advance();
    const accepted=f.inputReceipts.find(r=>r.pressId===1 && r.status==="started");
    assert.ok(accepted,"A fresh browser's first press starts through the real authority");
    assert.ok(accepted.seq>canceledSeq);
    assert.equal(f.lastInputPressId,1);
    const seen=f.inputReceiptSeq;
    fresh.receive({seq:2,pressId:1,act:"kick"});advance();
    assert.equal(f.inputReceiptSeq,seen,"Replaying the fresh owner's physical press is still deduplicated");
    assert.equal(f.inputReceipts.filter(r=>r.pressId===1 && r.status==="started").length,1);
  } finally {
    Object.assign(globalThis,{Response:native.Response,setInterval:native.setInterval});
    if(native.WebSocketPair)globalThis.WebSocketPair=native.WebSocketPair;else delete globalThis.WebSocketPair;
    Date.now=native.now;
  }
});

test("guest admission and guest resume preserve the host's independent v4 attack identity",async()=>{
  const native={Response:globalThis.Response,WebSocketPair:globalThis.WebSocketPair,
    setInterval:globalThis.setInterval,now:Date.now};
  let now=1700000000000,timer;
  class Socket {
    listeners={};sent=[];
    accept(){} send(value){this.sent.push(JSON.parse(value));}
    addEventListener(type,fn){this.listeners[type]=fn;}
    receive(value){this.listeners.message({data:JSON.stringify(value)});}
    disconnect(){this.listeners.close({code:4001});}
  }
  globalThis.WebSocketPair=class {constructor(){this[0]=new Socket();this[1]=new Socket();}};
  globalThis.Response=class {
    constructor(body,options){Object.assign(this,options);}
    static json(...args){return native.Response.json(...args);}
  };
  globalThis.setInterval=fn=>{timer=fn;return null;};
  Date.now=()=>now;
  try {
    const card={ids:["chad","dale"],venue:"dome",host:"fixture",rules:39,expires:now+60000};
    const data=new Map([["card",card]]);
    const room=new RingRoom({storage:{get:async k=>data.get(k),put:async(k,v)=>data.set(k,structuredClone(v)),setAlarm:async()=>{}}},{});
    room.clock=()=>now;
    await room.fetch(new Request("https://room/?host=fixture&v=4&rules=39"));
    const host=room.clients.get(0);
    host.receive({seq:400,neutral:true});
    assert.equal(room.match,undefined,"Lobby focus release cannot create or advance a bout");

    await room.fetch(new Request("https://room/?v=4&rules=39"));
    const guest=room.clients.get(1),hostFighter=room.match.players[0],guestFighter=room.match.players[1];
    const advance=()=>{now+=17;timer();};
    for(const [peer,slot] of [[host,0],[guest,1]]){
      assert.equal(peer.sent.find(packet=>packet.type==="seat").slot,slot);
      assert.equal(peer.sent.find(packet=>packet.type==="start").match.viewer,slot);
    }
    host.receive({seq:1,pressId:1,act:"punch"});
    guest.receive({seq:1,pressId:1,act:"kick"});
    advance();
    assert.equal(hostFighter.inputReceipts.find(row=>row.pressId===1)?.status,"started",
      "The host's first attack after admission survives its lobby transport sequence");
    assert.equal(guestFighter.inputReceipts.find(row=>row.pressId===1)?.status,"started");
    assert.equal(hostFighter.inputReceipts[0].act,"punch");
    assert.equal(guestFighter.inputReceipts[0].act,"kick",
      "Two devices may independently assign the same physical press ID");

    const hostHistory=structuredClone(hostFighter.inputReceipts),ticket=room.seats.get(1);
    guest.disconnect();
    assert.ok(room.missing.has(1));
    assert.equal(room.clients.get(0),host);
    assert.deepEqual(hostFighter.inputReceipts,hostHistory);
    await room.fetch(new Request("https://room/?v=4&rules=39&resume="+ticket));
    const resumed=room.clients.get(1);
    assert.notEqual(resumed,guest);
    assert.equal(host.sent.filter(packet=>packet.type==="start").length,1,
      "A guest-only resume must not reset the host client's transport sequence");
    assert.equal(host.sent.filter(packet=>packet.type==="frame").at(-1).match.viewer,0);
    assert.equal(resumed.sent.find(packet=>packet.type==="start").resumed,true);
    assert.equal(hostFighter.lastInputPressId,1);
    assert.deepEqual(hostFighter.inputReceipts,hostHistory);
    assert.equal(guestFighter.lastInputPressId,undefined);
    assert.deepEqual(guestFighter.inputReceipts,[]);

    guest.receive({seq:9999,pressId:9999,act:"punch"});
    assert.equal(room.presses[1].length,0,"The replaced guest socket cannot acquire a new owner");
    host.receive({seq:2,pressId:2,act:"punch"});
    resumed.receive({seq:1,pressId:1,act:"kick"});
    let hostSeq=2,guestSeq=1;
    for(let i=0;i<90 && (!hostFighter.inputReceipts.some(row=>row.pressId===2&&row.status==="started") ||
        !guestFighter.inputReceipts.some(row=>row.pressId===1&&row.status==="started"));i++){
      // Match the ordinary client keepalive while a committed attack finishes.
      if(i>0&&i%14===0){host.receive({seq:++hostSeq});resumed.receive({seq:++guestSeq});}
      advance();
    }
    assert.equal(hostFighter.inputReceipts.filter(row=>row.pressId===2&&row.status==="started").length,1,
      "A fresh host attack starts exactly once after the guest resumes");
    assert.equal(guestFighter.inputReceipts.filter(row=>row.pressId===1&&row.status==="started").length,1);
    assert.equal(hostFighter.lastInputPressId,2);
    assert.equal(guestFighter.lastInputPressId,1);
  } finally {
    Object.assign(globalThis,{Response:native.Response,setInterval:native.setInterval});
    if(native.WebSocketPair)globalThis.WebSocketPair=native.WebSocketPair;else delete globalThis.WebSocketPair;
    Date.now=native.now;
  }
});

test("a lobby neutral delivered after start requires a monotonic first attack without consuming a stale press ID",async()=>{
  const native={Response:globalThis.Response,WebSocketPair:globalThis.WebSocketPair,
    setInterval:globalThis.setInterval,now:Date.now};
  let now=1700000000000,timer;
  class Socket {
    listeners={};sent=[];
    accept(){} send(value){this.sent.push(JSON.parse(value));}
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
    const card={ids:["chad","dale"],venue:"dome",host:"fixture",rules:39,expires:now+60000};
    const data=new Map([["card",card]]);
    const room=new RingRoom({storage:{get:async k=>data.get(k),put:async(k,v)=>data.set(k,structuredClone(v)),setAlarm:async()=>{}}},{});
    room.clock=()=>now;
    await room.fetch(new Request("https://room/?host=fixture&v=4&rules=39"));
    const host=room.clients.get(0),inFlightNeutral={seq:400,neutral:true};
    assert.equal(room.match,undefined);
    // Independent guest admission can finish before this earlier host packet is processed.
    await room.fetch(new Request("https://room/?v=4&rules=39"));
    const guest=room.clients.get(1),fighter=room.match.players[0];
    assert.equal(host.sent.filter(packet=>packet.type==="start").length,1);
    host.receive(inFlightNeutral);
    now+=1;
    host.receive({seq:1,pressId:1,act:"punch"});
    guest.receive({seq:1,pressId:1,act:"kick"});
    now+=17;timer();
    assert.equal(room.presses[0].length,0,"A reset transport sequence remains stale");
    assert.equal(fighter.inputReceipts?.length??0,0,"Stale transport cannot become an accepted physical edge");
    assert.equal(fighter.lastInputPressId,undefined,"A rejected transport packet cannot consume its press identity");
    assert.equal(fighter.mode,"ready");
    assert.equal(room.match.players[1].inputReceipts.find(row=>row.pressId===1)?.status,"started");

    host.receive({seq:401,pressId:1,act:"punch"});
    now+=17;timer();
    const started=fighter.inputReceipts.filter(row=>row.pressId===1&&row.status==="started");
    assert.equal(started.length,1,"The monotonic client starts its first physical press once");
    assert.equal(started[0].act,"punch");
    const receivedAt=room.receivedAt[0],receiptSeq=fighter.inputReceiptSeq;
    now+=1;host.receive({seq:400,pressId:2,act:"kick"});
    assert.equal(room.receivedAt[0],receivedAt,"The fix must not relax stale-packet rejection or renew its lease");
    now+=17;timer();
    assert.equal(fighter.inputReceiptSeq,receiptSeq);
    assert.equal(host.sent.filter(packet=>packet.type==="start").length,1);
  } finally {
    Object.assign(globalThis,{Response:native.Response,setInterval:native.setInterval});
    if(native.WebSocketPair)globalThis.WebSocketPair=native.WebSocketPair;else delete globalThis.WebSocketPair;
    Date.now=native.now;
  }
});

test("room ingress preserves fresh physical edges when retransmissions carry newer packet sequences",async()=>{
  const native={Response:globalThis.Response,WebSocketPair:globalThis.WebSocketPair,
    setInterval:globalThis.setInterval,now:Date.now};
  let now=1700000000000,timer;
  class Socket {
    listeners={};sent=[];
    accept(){} send(value){this.sent.push(JSON.parse(value));}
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
    const card={ids:["chad","dale"],venue:"dome",host:"fixture",rules:39,expires:now+60000};
    const data=new Map([["card",card]]);
    const room=new RingRoom({storage:{get:async k=>data.get(k),put:async(k,v)=>data.set(k,structuredClone(v)),setAlarm:async()=>{}}},{});
    room.clock=()=>now;
    await room.fetch(new Request("https://room/?host=fixture&v=4&rules=39"));
    await room.fetch(new Request("https://room/?v=4&rules=39"));
    const peers=[room.clients.get(0),room.clients.get(1)],seq=[0,0];
    const send=(slot,cmd)=>peers[slot].receive({seq:++seq[slot],...cmd});
    const terminal=(f,id)=>(f.inputReceipts??[]).filter(row=>row.pressId===id&&
      ["started","rejected","canceled","expired"].includes(row.status));
    for(const slot of [0,1]){
      const act=slot?"kick":"punch";
      send(slot,{act,pressId:1,x:-1,guard:true});
      for(let i=0;i<15;i++)send(slot,{act,pressId:1,x:1,guard:false});
      send(slot,{act:slot?"punch":"kick",pressId:2});
      assert.deepEqual(room.presses[slot].map(row=>row.command.pressId),[1,2]);
      assert.equal(room.presses[slot][0].command.x,-1);
      assert.equal(room.presses[slot][0].command.guard,true);
      assert.deepEqual(terminal(room.match.players[slot],1),[]);
      assert.equal(peers[slot].sent.filter(p=>p.type==="input"&&p.reason==="capture-full").length,0);
    }
    // The room's actual focus-loss path closes the queued edges exactly once.
    for(const slot of [0,1]){
      const f=room.match.players[slot];
      send(slot,{act:"kick",pressId:2,neutral:true});
      for(const id of [1,2])assert.deepEqual(terminal(f,id).map(row=>[row.status,row.reason]),[["canceled","focus-lost"]]);
      send(slot,{act:"punch",pressId:1});
      send(slot,{act:"kick",pressId:2});
      assert.equal(room.presses[slot].length,0);
      send(slot,{act:"punch",pressId:3});
      assert.deepEqual(room.presses[slot].map(row=>row.command.pressId),[3]);
    }
    // Start a new match as in the existing transport regression. Its physical
    // ID namespace is independent; the socket sequence must remain monotonic.
    await room.start();
    for(const slot of [0,1]){
      const f=room.match.players[slot],received=room.receivedAt[slot];
      const prior=structuredClone(room.inputs[slot]),receipts=structuredClone(f.inputReceipts);
      now+=1;
      peers[slot].receive({seq:seq[slot],act:"kick",pressId:900,x:-1,guard:true});
      peers[slot].receive({seq:seq[slot]-1,neutral:true,act:"punch",pressId:901});
      assert.equal(room.receivedAt[slot],received,"A stale pre-rematch sequence must not renew or clear the new lease");
      assert.deepEqual(room.inputs[slot],prior);
      assert.deepEqual(f.inputReceipts,receipts);
      assert.equal(room.presses[slot].length,0);
      send(slot,{act:"punch",pressId:1});
      assert.deepEqual(room.presses[slot].map(row=>row.command.pressId),[1]);
    }
    now+=17;timer();
    for(const slot of [0,1])assert.equal(room.match.players[slot].lastInputPressId,1);
  } finally {
    Object.assign(globalThis,{Response:native.Response,setInterval:native.setInterval});
    if(native.WebSocketPair)globalThis.WebSocketPair=native.WebSocketPair;else delete globalThis.WebSocketPair;
    Date.now=native.now;
  }
});
