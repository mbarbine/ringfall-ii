// tests/room-projection.test.js
import assert from "node:assert/strict";
import test from "node:test";
import {RingRoom} from "../edge/worker.js";
import {Highlight,packFrame,publicFrame,readFrame,sampleFrame} from "../src/broadcast.js";
import {releaseHint} from "../src/breakfall.js";
import {createMatch,step} from "../src/simulation.js";

const wire=value=>JSON.parse(JSON.stringify(value));
const snapshot=(m,viewer)=>wire(publicFrame(m,viewer));
const delta=(m,prior)=>readFrame(prior,wire(packFrame(m,prior.serial,null,null,prior.tick,prior.viewer)));
const singles=()=>createMatch({rules:39,closeStart:true,seed:424});
function advance(m,until,slot=0) {
  while(m.tick<until) {
    const t=m.tick+1;
    step(m,{
      [slot]:t===1?{act:"slam",z:-1,pressId:1}:t===10?{act:"punch",pressId:2}:
        t===11?{act:"kick",pressId:3}:{},
      [1-slot]:t===30?{act:"kick",pressId:1}:{},
    });
  }
}
const cues=f=>wire({release:f.releaseMove??null,commit:!!f.commit,feedback:f.inputFeedback??null,
  receipts:f.inputReceipts,seq:f.inputReceiptSeq,transitions:f.actionTransitions});

test("full, compact and sampled seats agree on a private choice, a locked retry and a wrong reply",()=>{
  for(const slot of [0,1]) {
    const m=singles(),frames=[structuredClone(m)];
    for(let t=1;t<=32;t++) {
      advance(m,t,slot);
      frames.push(structuredClone(m));
    }
    const untouched=structuredClone(m);
    for(const viewer of [slot,1-slot,null]) {
      let prior=snapshot(frames[0],viewer);
      for(let end=4;end<=32;end+=4) {
        const next=delta(frames[end],prior);
        for(let t=end-3;t<=end;t++) {
          const full=snapshot(frames[t],viewer),seen=sampleFrame(prior,next,t);
          assert.deepEqual(seen.players.map(cues),full.players.map(cues),`seat ${viewer} tick ${t}`);
          if(t>=10 && t<=24) {
            if(viewer===slot) {
              assert.equal(releaseHint(seen,seen.players[slot]).pick,"sling");
              assert.deepEqual(seen.players[slot].inputFeedback,frames[t].players[slot].inputFeedback);
            } else {
              assert.doesNotMatch(JSON.stringify(seen),/"sling"|"drive"|"pending":true/);
              assert.equal(seen.players[slot].inputReceipts.find(r=>r.pressId===2).act,undefined);
            }
          }
          if(t===25)assert.equal(seen.players[slot].releaseMove.lane,"sling");
          if(t===30) {
            const reply=seen.players[1-slot].inputFeedback;
            assert.equal(reply.reason,"breakfall-choice");
            assert.equal(reply.act,viewer===1-slot?"kick":undefined);
            assert.equal(reply.move,viewer===1-slot?"drive":undefined);
            assert.equal(seen.players[slot].releaseMove.answer,true);
            assert.equal(seen.players[slot].releaseMove.escape,undefined);
          }
        }
        prior=next;
      }
    }
    assert.deepEqual(m,untouched);
  }
});

test("a viewer change scopes retained rows, while a replay keeps its own seat's pending choice",()=>{
  const m=singles();
  advance(m,12);
  const owner=snapshot(m,0),film=new Highlight();
  film.record(owner);
  advance(m,16);
  film.record(snapshot(m,0));
  const midway=sampleFrame(...film.history,14);
  assert.equal(midway.players[0].releaseMove.lane,"sling");
  assert.equal(midway.players[0].inputFeedback.act,"kick");
  const other=readFrame(owner,wire(packFrame(m,owner.serial,null,null,owner.tick,1)));
  for(const t of [12,14,16]) {
    const view=sampleFrame(owner,other,t);
    assert.equal(view.viewer,1);
    assert.doesNotMatch(JSON.stringify(view),/"sling"|"pending":true/);
    assert.equal(view.players[0].inputFeedback.act,undefined);
  }
  assert.equal(owner.players[0].releaseMove.lane,"sling");
});

class Peer {
  sent=[];
  accept(){}
  addEventListener(){}
  send(message){this.sent.push(JSON.parse(message));}
}

test("losing focus at the last sent tick withdraws the lift cue with its cancellation",()=>{
  for(const boundary of [10,12]) {
    const room=new RingRoom({},{}),m=room.match=singles();
    room.clients=new Map([[0,new Peer()],[1,new Peer()]]);room.compact=new Set([0,1]);
    advance(m,boundary);room.sendFrame();
    const before=[snapshot(m,0),snapshot(m,1)];
    assert.equal(before[0].players[0].releaseMove.pending,true);
    room.clearControls(0,"focus-lost");
    for(let i=0;i<4;i++)step(m,[{},{}]);
    room.sendFrame();
    for(const [slot,peer] of room.clients) {
      const next=readFrame(before[slot],peer.sent.at(-1).frame);
      const view=sampleFrame(before[slot],next,boundary+.5),f=view.players[0];
      assert.equal(f.inputFeedback.reason,"focus-lost");
      assert.equal(!!f.commit,false);
      assert.equal(releaseHint(view,f),undefined);
      assert.equal(f.actionInstance,before[slot].players[0].actionInstance);
      assert.equal(f.age,before[slot].players[0].age+.5);
    }
  }
});

test("mixed tag transports scope all four queues and retain same-tick focus cancellations once",()=>{
  const room=new RingRoom({},{}),m=room.match=createMatch({
    rules:39,mode:"tag",ids:["chad","dale","chad","dale"],seed:424,
  });
  const peers=m.players.map(()=>new Peer());
  peers.forEach((peer,i)=>room.clients.set(i,peer));
  room.compact=new Set([0,3]);
  room.broadcast({type:"start",match:m});
  const views=peers.map((peer,i)=>{
    const {match}=peer.sent[0];
    assert.equal(match.viewer,i);
    assert.equal(match.players.some(p=>"pendingPresses" in p || "buffer" in p),false);
    return match;
  });
  function send() {
    room.sendFrame();
    return peers.map((peer,i)=>{
      const packet=peer.sent.at(-1);
      assert.equal(packet.type,room.compact.has(i)?"sample":"frame");
      const view=views[i]=packet.match??readFrame(views[i],packet.frame);
      assert.equal(view.viewer,i);
      assert.deepEqual(view.players.map(cues),snapshot(m,i).players.map(cues));
      return view;
    });
  }
  for(let t=1;t<=4;t++)step(m,peers.map(()=>t===1 || t===4?{act:t===1?"punch":"kick",pressId:t}:{}));
  for(const view of send())for(const f of view.players) {
    assert.equal(f.inputFeedback.status,"queued");
    assert.equal(f.inputFeedback.act,view.viewer===f.slot?"kick":undefined);
    assert.deepEqual(f.inputReceipts.at(-1),f.inputFeedback);
  }
  room.clearControls(3,"focus-lost");
  for(let t=0;t<4;t++)step(m,[{},{},{},{}]);
  for(const view of send()) {
    const canceled=view.players[3].inputReceipts.filter(r=>r.status==="canceled");
    assert.deepEqual(canceled.map(r=>[r.tick,r.reason]),[[4,"focus-lost"]]);
  }
  const rows=peers[3].sent.at(-1).frame.p[3];
  const changed=rows.find(field=>Array.isArray(field) && field.some(row=>row?.reason==="focus-lost"));
  assert.deepEqual(changed.map(r=>r.status),["canceled"],"the original queued receipt was already sent");
});

test("resume refreshes every observer's receipt history before restarting compact deltas",async t=>{
  const native={Response:globalThis.Response,WebSocketPair:globalThis.WebSocketPair};
  t.after(()=>{
    globalThis.Response=native.Response;
    if(native.WebSocketPair)globalThis.WebSocketPair=native.WebSocketPair;
    else delete globalThis.WebSocketPair;
  });
  globalThis.WebSocketPair=class {constructor(){this[0]=new Peer();this[1]=new Peer();}};
  globalThis.Response=class {constructor(body,options){Object.assign(this,options);}};
  const m=singles(),card={rules:39,ids:m.options.ids,started:true,expires:Date.now()+60000};
  const room=new RingRoom({storage:{get:async()=>card}},{}),old=new Peer(),other=new Peer();
  room.card=card;room.match=m;room.clients=new Map([[0,old],[1,other]]);
  room.seats=new Map([[0,"ticket"],[1,"opponent"]]);room.compact=new Set([0,1]);
  room.recovery=new Set([0,1]);
  advance(m,24);room.sendFrame();
  assert.equal(room.bases.length,1);
  advance(m,30);room.leave(0,old,true);
  const action=m.players[0].actionInstance;
  const response=await room.fetch(new Request("https://room/?v=4&rules=39&resume=ticket&history=3&rows=1"));
  assert.equal(response.status,101);
  assert.equal(room.bases.length,0);
  assert.ok(room.recovery.has(0));
  assert.ok(room.sparse.has(0));
  const fresh=room.clients.get(0),start=fresh.sent.find(row=>row.type==="start");
  const reset=other.sent.findLast(row=>row.type==="frame");
  assert.equal(start.resumed,true);
  assert.equal(start.match.players[1].inputFeedback.act,undefined);
  assert.equal(reset.match.players[1].inputFeedback.act,"kick");
  assert.equal(room.sentTick,30);
  assert.equal(room.sentEvent,m.serial);
  step(m,[{act:"kick",pressId:1},{}]);step(m,[{},{}]);room.sendFrame();
  for(const [peer,prior] of [[fresh,start.match],[other,reset.match]]) {
    assert.deepEqual(prior.players[0].inputReceipts,[]);
    assert.equal(prior.players[0].actionInstance,action);
    const packet=peer.sent.at(-1);
    assert.equal(packet.type,"sample");
    assert.equal(packet.frame.sparse,peer===fresh?1:undefined);
    const after=readFrame(prior,packet.frame);
    assert.deepEqual(after.events,wire(m.events),"the lift call cannot replay after resume");
    assert.deepEqual(after.players.map(cues),snapshot(m,prior.viewer).players.map(cues));
    assert.deepEqual(after.players[0].inputReceipts.map(r=>r.pressId),[1]);
  }
});

test("overlapping live deltas retain two missing samples without replaying a cue",()=>{
  for(const viewer of [0,1]){
    const m=singles(),room=new RingRoom({},{}),peer=new Peer(),legacy=new Peer();
    room.match=m;
    room.clients=new Map([[viewer,peer],[1-viewer,legacy]]);
    room.compact=new Set([0,1]);room.recovery.add(viewer);
    let regular=snapshot(m,viewer),plain=snapshot(m,1-viewer);
    const snapshots=[regular];
    let previousSerial=0,overlap=0;
    for(let t=4;t<=64;t+=4){
      advance(m,t);
      room.sendFrame();
      const packet=peer.sent.at(-1).frame,older=legacy.sent.at(-1).frame;
      assert.equal(room.bases.length,Math.min(t/4,2));
      assert.deepEqual(older.e,wire(m.events.filter(e=>e.n>previousSerial)));
      const since=snapshots.at(-3)?.serial??0;
      assert.deepEqual(packet.e,wire(m.events.filter(e=>e.n>since)));
      if(packet.e.length>older.e.length)overlap++;
      const want=snapshot(m,viewer);
      for(const base of snapshots.slice(-3)){
        const after=readFrame(base,packet);
        assert.deepEqual(after.players.map(cues),want.players.map(cues));
        assert.deepEqual(after.events,want.events);
        assert.equal(after.serial,want.serial);
        assert.deepEqual(after.marks,want.marks);
        assert.deepEqual(after.objects,want.objects);
        assert.deepEqual(after.spots,want.spots);
        assert.deepEqual(readFrame(after,packet),after);
      }
      if(t>=12&&t<=24&&viewer===1)
        assert.doesNotMatch(JSON.stringify(packet),/"sling"|"drive"|"pending":true/);
      regular=readFrame(regular,packet);snapshots.push(regular);
      plain=readFrame(plain,older);
      assert.deepEqual(plain.events,wire(m.events));
      assert.deepEqual(plain.players.map(cues),snapshot(m,1-viewer).players.map(cues));
      previousSerial=m.serial;
    }
    assert.ok(overlap>0);
  }
});

test("a skipped focus cancellation survives the recovery window in a four-seat room",()=>{
  const m=createMatch({rules:39,mode:"tag",ids:["chad","dale","chad","dale"],seed:424});
  const room=new RingRoom({},{});room.match=m;
  const bases=m.players.map((_,i)=>{
    room.clients.set(i,new Peer());room.compact.add(i);room.recovery.add(i);
    return snapshot(m,i);
  });
  for(let t=1;t<=16;t++){
    step(m,m.players.map(()=>t===1||t===4?{act:t===1?"punch":"kick",pressId:t}:{}));
    if(t%4)continue;
    room.sendFrame();
    if(t===4)room.clearControls(3,"focus-lost");
    for(const [i,peer] of room.clients){
      if(t===4)bases[i]=readFrame(bases[i],peer.sent.at(-1).frame);
      if(t!==16)continue;
      const after=readFrame(bases[i],peer.sent.at(-1).frame);
      assert.deepEqual(after.players.map(cues),snapshot(m,i).players.map(cues));
      const canceled=after.players[3].inputReceipts.filter(r=>r.status==="canceled");
      assert.deepEqual(canceled.map(r=>[r.tick,r.reason]),[[4,"focus-lost"]]);
      for(const p of after.players)if(p.slot!==i)
        assert.ok(p.inputReceipts.every(r=>r.status!=="queued"||r.act===undefined));
    }
  }
});
