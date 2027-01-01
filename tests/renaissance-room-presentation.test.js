// Simulate the real four-tick compact cadence through the published decoder.
import test from "node:test";
import assert from "node:assert/strict";
import {createRoomPresentation,feedContact,roomStrikeDue} from "../src/room-presentation.js";
import {exchangeLabel} from "../src/exchange.js";
import {createMatch,step,currentRules} from "../src/simulation.js";
import {publicFrame,packFrame,readFrame,sampleFrame} from "../src/broadcast.js";
import {moveAt} from "../src/league.js";
import {impactPaintDeadline} from "../src/combat-clock.js";

const wire=value=>JSON.parse(JSON.stringify(value));
function packets(seat,act,outcome,viewer=seat){
  const ids=seat?["dale","holly_claw"]:["holly_claw","dale"];
  const m=createMatch({rules:currentRules,mode:"online",ids,seed:17});
  const range=outcome==="short"?3.5:1.1;
  Object.assign(m.players[0],{x:-range/2,z:0,angle:Math.PI/2});
  Object.assign(m.players[1],{x:range/2,z:0,angle:-Math.PI/2});
  const frames=[wire(publicFrame(m,viewer))];
  while(m.tick<44){
    const prev=frames.at(-1);
    for(let t=0;t<4;t++)step(m,{[seat]:m.tick===0?{act,pressId:1}:{},[1-seat]:outcome==="block"?{guard:true}:{}});
    frames.push(readFrame(prev,wire(packFrame(m,prev.serial,null,null,prev.tick,viewer))));
  }
  return frames;
}

for(const seat of [0,1])test("a fresh strike packet can wake a stalled display once for seat "+seat,()=>{
  const frames=packets(seat,"kick","short"),[a,b,c]=frames;
  const due=(from,to,viewer=seat,now=200,frame=100,paint=125)=>
    roomStrikeDue(from,to,viewer,now,frame,paint);
  const original=structuredClone(frames);
  assert.equal(due(a,b),true);
  assert.equal(due(b,c),true);
  assert.equal(due(a,b,seat,200,150),false,"normal frame cadence");
  assert.equal(due(a,b,seat,200,100,186),false,"preceding draw just returned");
  assert.equal(due(a,b,seat,201,200,200),false,"no immediate burst");
  assert.equal(due(frames.at(-2),frames.at(-1)),false,"no active local attack");
  assert.equal(due(a,b,1-seat),false);
  for(const from of [null,b,c,{...a,viewer:1-seat},{...a,version:38},{...a,phase:"result"},
      {...a,tick:NaN},{...a,options:{...a.options,seed:78}}])
    assert.equal(due(from,b),false);
  assert.equal(due(a,c),false,"no catch-up after loss");
  for(const bad of [NaN,Infinity,-Infinity]){
    assert.equal(due(a,b,seat,bad),false);
    assert.equal(due(a,b,seat,200,bad),false);
    assert.equal(due(a,b,seat,200,100,bad),false);
  }
  assert.deepEqual(frames,original);
});

for(const seat of [0,1])for(const act of ["punch","kick"])for(const outcome of ["hit","block","short"])
test("seat "+seat+" "+act+" preserves the first movement and "+outcome+" extension during sparse room draws",()=>{
  const frames=packets(seat,act,outcome),original=structuredClone(frames),view=createRoomPresentation();
  const seen=[];
  for(let i=1;i<frames.length;i++){
    const a=frames[i-1],b=frames[i],at=b.tick*1000/60;
    view.receive(a,b,at);
    const selected=view.sample(a,b,b.tick+.5,at+75);
    assert.ok(selected.tick>a.tick&&selected.tick<=b.tick);
    seen.push(selected);
    assert.equal(view.sample(a,b,b.tick+1,at+80),b,"a contact can only request one display sample");
  }
  const start=seen[0].players[seat];
  assert.equal(start.age,1);assert.equal(start.actionPressId,1);
  const event=frames.at(-1).events.find(e=>e.attacker===seat&&e.outcome);
  assert.equal(event.outcome,outcome);
  const due=outcome==="short"?
    start.actionStartedAt+Math.ceil(moveAt(start.action,currentRules).anticipationDuration*60):event.t;
  const submitted=seen.find(frame=>frame.tick===due);
  assert.ok(submitted,"expected exact tick "+due+", saw "+seen.map(f=>f.tick).join(","));
  assert.equal(submitted.players[seat].actionInstance,start.actionInstance);
  assert.equal(submitted.events.some(e=>e.n===event.n),outcome!=="short");
  if(outcome!=="short")assert.equal(submitted.players[seat].hit,true);
  assert.equal(seen.at(-1).players[seat].mode,"ready");
  assert.deepEqual(frames,original,"presentation never changes ownership, history or action timing");
});

for(const seat of [0,1])test("seat "+seat+" sees the other fighter's contact on its authority tick",()=>{
  const frames=packets(1-seat,"punch","block",seat),view=createRoomPresentation();
  const event=frames.at(-1).events.find(e=>e.attacker===1-seat&&e.outcome);
  const i=frames.findIndex(f=>f.tick>=event.t),a=frames[i-1],b=frames[i];
  view.receive(a,b,0);
  const before=view.sample(a,b,event.t-.25,12);
  assert.equal(before.events.some(e=>e.n===event.n),false);
  const hit=view.sample(a,b,b.tick+.1,75);
  assert.equal(hit.tick,event.t);
  assert.equal(hit.events.at(-1).t,event.t);
  assert.equal(hit.players[seat].guardContact.t,event.t);
});

test("a pending movement survives one packet boundary but cannot rewind after a stall or reconnection",()=>{
  const [a,b,c]=packets(0,"punch","short"),view=createRoomPresentation();
  view.receive(a,b,0);
  assert.equal(view.sample(a,b,1.25,20).tick,1.25);
  view.receive(b,c,67);
  assert.equal(view.sample(b,c,4.5,75).tick,2);
  assert.equal(view.sample(b,c,6.5,108).tick,6.5);
  for(const elapsed of [-1,NaN,Infinity,impactPaintDeadline,1000]){
    view.receive(a,b,0);
    assert.equal(view.sample(a,b,4,elapsed),b);
  }
  view.receive(a,b,0);view.reset();
  assert.equal(view.sample(a,b,4,60),b);
  view.receive(a,b,0);view.receive(b,c,67);
  assert.equal(view.sample(b,c,8,100),c);
});

test("a refused beat, prior card, or prior viewpoint cannot lend a presentation frame",()=>{
  const [a,b]=packets(0,"punch","short"),view=createRoomPresentation();
  for(const prior of [{...a,viewer:1},{...a,version:38},{...a,options:{...a.options,seed:77}}]){
    view.receive(prior,b,0);
    assert.equal(view.sample(prior,b,4,67),b);
  }
  view.receive(a,b,0);
  const fresh=structuredClone(b);
  assert.deepEqual(view.sample(a,fresh,3.5,60),sampleFrame(a,fresh,3.5));
  const retired={...b,players:b.players.map(f=>({...f,mode:"ready"}))};
  view.receive(a,retired,0);
  assert.equal(view.sample(a,retired,4,67),retired);
});

for(const act of ["punch","kick"])test("each seat sees its own simultaneous "+act+" miss at the first displayed outcome",()=>{
  const m=createMatch({rules:currentRules,mode:"online",ids:["chad","dale"],seed:17});
  const views=[0,1].map(seat=>wire(publicFrame(m,seat)));
  while(m.tick<60&&!m.events.some(e=>e.outcome)){
    const press=m.tick===0?{act,pressId:1}:{};
    step(m,[{...press},{...press}]);
  }
  const attempts=m.events.filter(e=>e.outcome);
  assert.equal(attempts.length,2);
  assert.equal(attempts[0].t,attempts[1].t);
  assert.ok(attempts.every(e=>e.outcome==="short"));
  const at=attempts[0].t;
  while(m.tick%4)step(m,[{},{}]);
  for(const [seat,view] of views.entries()){
    const next=readFrame(view,wire(packFrame(m,0,null,null,0,seat)));
    const saved=structuredClone(next);
    assert.equal(feedContact(sampleFrame(view,next,at-.25),seat),undefined);
    for(const time of [at,at+.25,m.tick]){
      const selected=feedContact(sampleFrame(view,next,time),seat);
      assert.equal(selected.attacker,seat);
      assert.match(exchangeLabel(selected,seat),/^Out of reach/);
    }
    assert.deepEqual(next,saved);
    assert.equal(feedContact(m,seat),attempts.at(-1));
  }
});

test("room miss preference ends at the packet interval and never hides a hit, block or newer action",()=>{
  const mine={t:10,attacker:0,outcome:"short"},other={t:14,attacker:1,outcome:"miss"};
  const m={viewer:0,version:currentRules,events:[mine,other]};
  assert.equal(feedContact(m,0),mine);
  assert.equal(feedContact({...m,viewer:null},0),other);
  assert.equal(feedContact({...m,version:38},0),other);
  assert.equal(feedContact(m,1),other);
  assert.equal(feedContact({...m,events:[mine,{...other,t:15}]},0).attacker,1);
  for(const outcome of ["hit","block","evade"]){
    const impact={...other,outcome};
    assert.equal(feedContact({...m,events:[mine,impact]},0),impact);
    assert.equal(feedContact({...m,events:[mine,{...impact,t:11},other]},0),other);
  }
  assert.equal(feedContact({...m,events:[mine,other,{t:15,type:"grip"}]},0),undefined);
});

for(const seat of [0,1,2,3,4,5])for(const act of ['punch','kick'])
test('stalled trios seat '+seat+' wakes on a confirmed '+act+' beat and never rolls it back',()=>{
  const ids=['chad','dale','sonny','mondo','gil','atlas'];
  const m=createMatch({mode:'tag',ids,seed:37});
  const a=wire(publicFrame(m,seat)),view=createRoomPresentation();
  for(let i=0;i<4;i++)step(m,ids.map(()=>i?{}:{act,pressId:1}));
  const b=readFrame(a,wire(packFrame(m,0,null,null,0,seat)));
  const original=structuredClone([a,b]);
  assert.ok(roomStrikeDue(a,b,seat,200,75,100));
  view.receive(a,b,200);
  // A socket-triggered draw happens just after receipt, before the
  // normal interpolation cursor has moved one tick past the old packet.
  const wake=view.sample(a,b,.01,200.1,true);
  assert.equal(wake.players[seat].mode,'attack');
  assert.equal(wake.players[seat].actionPressId,1);
  assert.equal(wake.players[seat].age,1);
  assert.equal(wake.tick,b.players[seat].actionStartedAt+1);
  assert.equal(view.sample(a,b,.5,208).tick,wake.tick);
  assert.equal(view.sample(a,b,3.5,259).tick,3.5);
  view.reset();
  assert.equal(view.sample(a,b,.5,260).tick,.5);
  view.receive(a,b,300);
  assert.equal(view.sample(a,b,.01,300.1).tick,.01);
  assert.deepEqual([a,b],original);
});

for(const seat of [0,1])for(const outcome of ['hit','block'])
test('a stalled display selects the confirmed '+outcome+' on its exact tick for seat '+seat,()=>{
  const frames=packets(seat,'punch',outcome),view=createRoomPresentation();
  const e=frames.at(-1).events.find(event=>event.attacker===seat&&event.outcome===outcome);
  const i=frames.findIndex(frame=>frame.tick>=e.t),a=frames[i-1],b=frames[i];
  assert.ok(roomStrikeDue(a,b,seat,200,50,100));
  view.receive(a,b,200);
  const pose=view.sample(a,b,a.tick+.01,200.1,true);
  assert.equal(pose.tick,e.t);
  assert.equal(pose.events.at(-1).n,e.n);
  assert.equal(pose.players[seat].hit,true);
  assert.equal(view.sample(a,b,a.tick+.25,205).tick,e.t);
  view.reset();
  assert.equal(view.sample(a,b,a.tick+.25,206,true).tick,a.tick+.25);
});

test('a gap or a different viewer cannot jump a fresh packet to the strike pose',()=>{
  const [a,b,c]=packets(0,'kick','short'),view=createRoomPresentation();
  for(const [prior,next] of [[a,c],[{...a,viewer:1},b]]){
    view.receive(prior,next,20);
    assert.equal(view.sample(prior,next,.5,21,true).tick,.5);
  }
});
