// tests/intent26-mechanics.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,bot,cleanInput} from "../src/simulation.js";
import {recipesFor} from "../src/impact.js";
import {fighters,moves} from "../src/league.js";
import {gripThrow} from "../src/grip-intent.js";
import {selectTarget,observeVisible,observedCounter} from "../src/intent-model.js";
import {heldPiece,updatePiece} from "../src/environment.js";
import {arcs} from "../src/infighting.js";
import {objectProfiles} from "../src/object-combat.js";
import {gripTicks} from "../src/chain.js";

function pair(seat=0,ids=["chad","chad"]) {
  const m=createMatch({rules:39,mode:"online",ids,seed:77});
  const f=m.players[seat],p=m.players[1-seat];
  Object.assign(f,{x:-.55,z:0,angle:Math.PI/2,stamina:100});
  Object.assign(p,{x:.55,z:0,angle:-Math.PI/2,stamina:100});
  return m;
}
const input=(seat,a={},b={})=>seat?[b,a]:[a,b];
function tie(seat,rear=false) {
  const m=pair(seat),f=m.players[seat];
  step(m,input(seat,{act:"grapple",pressId:1}));
  while(m.tick<f.gripReadyAt)step(m,[{},{}]);
  assert.equal(f.mode,"grip");
  if(rear) {
    step(m,input(seat,{act:"dodge",pressId:2}));
    for(let i=0;i<19;i++)step(m,[{},{}]);
    assert.equal(f.rear,true);
  }
  return m;
}

test("five front and rear hand/knee presses each start once through blocks and short cadence",()=>{
  for(const seat of [0,1])for(const rear of [false,true])for(const act of ["punch","kick"])
    for(const block of [false,true])for(const spacing of [3,6,9,15]) {
      const m=tie(seat,rear),f=m.players[seat],p=m.players[1-seat],starts=[];
      for(let t=0;t<210;t++) {
        const edge=t<=4*spacing && t%spacing===0?{act,pressId:10+t/spacing}:{};
        step(m,input(seat,edge,{guard:block}));
        if(f.inside?.t===m.tick)starts.push({id:f.actionPressId,move:f.inside.id});
      }
      assert.deepEqual(starts.map(row=>row.id),[10,11,12,13,14],JSON.stringify({seat,rear,act,block,spacing,starts,receipts:f.inputReceipts}));
      assert.equal(f.hits,block?0:5);assert.equal(p.blocks,block?5:0);assert.equal(f.throws,0);
      for(const {move} of starts)assert.equal(!!arcs[move].knee,act==="kick");
    }
});

test("Throw and Action use explicit front/rear releases while Punch and Kick stay inside",()=>{
  for(const seat of [0,1])for(const rear of [false,true])for(const act of ["throw","action"])
    for(const axes of [{x:0,z:0},{x:0,z:1},{x:1,z:0}]) {
      const m=tie(seat,rear),f=m.players[seat],p=m.players[1-seat];
      const expected=gripThrow(m,f,p,{act,...axes}),before=f.stamina;
      step(m,input(seat,{act,...axes,pressId:10}));
      assert.equal(f.mode,"throw");assert.equal(f.action,expected);
      assert.equal(p.mode,"thrown");assert.ok(Math.abs(before-f.stamina-moves[expected].staminaCost)<1e-9);
      assert.equal(f.actionPressId,10);
    }
});

test("a queued throw cannot bypass acquisition and a last-tick escape cancels it in either seat",()=>{
  for(const seat of [0,1]) {
    const m=pair(seat),f=m.players[seat],p=m.players[1-seat];
    step(m,input(seat,{act:"throw",pressId:1}));
    assert.equal(f.mode,"grip");assert.equal(f.inputFeedback.status,"queued");
    const acquisition=gripTicks(m);
    for(let i=0;i<acquisition;i++) {
      const tap=[acquisition-7,acquisition-4,acquisition-1].includes(i)?{act:"punch",pressId:i+10}:{};
      step(m,input(seat,{},tap));
      assert.notEqual(f.mode,"throw");
    }
    assert.equal(p.mode,"ready");assert.equal(f.mode,"stun");
    assert.equal(f.inputReceipts.find(r=>r.pressId===1 && r.status==="canceled")?.reason,"interrupted");
  }
});

test("inside Punch and Kick start at hand settlement while Throw, Action and Lift retain the full contest",()=>{
  for(const seat of [0,1])for(const act of ["punch","kick","throw","action","prop"]) {
    const m=pair(seat),f=m.players[seat];
    step(m,input(seat,{act:"grapple",pressId:1}));
    const start=m.tick,inside=["punch","kick"].includes(act),due=start+(inside?10:gripTicks(m));
    step(m,input(seat,{act,pressId:2}));
    while(m.tick<due-1) {
      assert.equal(f.mode,"grip");assert.equal(f.inside,undefined);
      step(m,[{},{}]);
    }
    assert.equal(f.mode,"grip");assert.equal(f.inside,undefined);
    step(m,[{},{}]);
    if(inside) {
      assert.equal(f.mode,"grip");assert.equal(f.inside.t,due);
      assert.equal(!!arcs[f.inside.id].knee,act==="kick");
      assert.equal(f.inputReceipts.find(r=>r.pressId===2 && r.status==="started")?.tick,due);
    }else assert.equal(f.mode,act==="prop"?"carrier":"throw");
  }
});

test("an accepted lift survives later strike taps and escape buttons each receive a terminal outcome",()=>{
  const m=pair(),f=m.players[0],p=m.players[1];
  step(m,[{act:"grapple",pressId:1},{}]);
  step(m,[{act:"prop",pressId:2},{}]);
  step(m,[{act:"punch",pressId:3},{}]);
  for(let n=0;n<gripTicks(m);n++)step(m,[{},{}]);
  assert.equal(f.mode,"carrier");assert.equal(p.mode,"carried");
  assert.equal(f.inputReceipts.find(r=>r.pressId===2 && r.status==="started")?.act,"prop");
  assert.equal(f.inputReceipts.find(r=>r.pressId===3 && r.status==="canceled")?.reason,"interrupted");
  const held=pair();step(held,[{act:"grapple",pressId:1},{}]);
  for(const [id,act] of [[1,"headbutt"],[2,"throw"],[3,"punch"]]) {
    step(held,[{},{act,pressId:id}]);
    for(let n=0;n<2;n++)step(held,[{},{}]);
  }
  const victim=held.players[1];
  assert.equal(victim.mode,"ready");
  assert.equal(victim.inputReceipts.filter(r=>r.status==="started").length,3);
  assert.ok(victim.inputReceipts.some(r=>r.reason==="escaped"));
});

test("ownership release cancels a carrier's accepted landing and a fresh throw gets its own action identity",()=>{
  for(const seat of [0,1]) {
    const m=tie(seat),f=m.players[seat];
    step(m,input(seat,{act:"prop",pressId:3}));assert.equal(f.mode,"carrier");
    for(let n=0;n<13;n++)step(m,[{},{}]);
    step(m,input(seat,{act:"throw",pressId:4}));
    assert.equal(f.rack.press.pressId,4);assert.equal(f.inputFeedback.status,"queued");
    step(m,input(seat,{neutral:true}));
    for(let n=0;n<55;n++)step(m,[{},{}]);
    assert.equal(f.mode,"carrier");assert.equal(f.throws,0);
    assert.equal(f.inputReceipts.filter(r=>r.pressId===4 && r.status==="canceled").length,1);
    step(m,input(seat,{act:"throw",pressId:5}));
    assert.equal(f.mode,"throw");assert.equal(f.actionPressId,5);
    assert.equal(f.inputReceipts.filter(r=>r.pressId===5 && r.status==="started").length,1);
  }
});

test("paired mat starts and mounted beats keep causal receipts without a canceled ghost punch",()=>{
  for(const cancel of [false,true])for(const seat of [0,1]) {
    const m=pair(seat),f=m.players[seat],p=m.players[1-seat];
    Object.assign(f,{x:.28,z:-1.25,angle:0});
    Object.assign(p,{x:-.9,z:0,angle:-Math.PI/2,mode:"down",age:26,duration:300,landed:true,matSafeUntil:0});
    step(m,input(seat,{act:"punch",guard:true,pressId:1}));
    assert.equal(f.mode,"mat");assert.equal(f.actionPressId,1);
    assert.equal(f.inputFeedback.status,"started");
    for(let n=0;n<30;n++)step(m,[{},{}]);
    step(m,input(seat,{act:"punch",pressId:2}));
    assert.equal(f.inputFeedback.status,"queued");
    if(cancel)step(m,input(seat,{neutral:true}));
    for(let n=0;n<30;n++)step(m,[{},{}]);
    const terminal=f.inputReceipts.filter(r=>r.pressId===2 && ["started","canceled"].includes(r.status));
    assert.equal(terminal.length,1);assert.equal(terminal[0].status,cancel?"canceled":"started");
    assert.equal(f.hits,cancel?1:2);
  }
});

test("same-time strikes trade from a shared frame and simultaneous grabs have no seat winner",()=>{
  for(const act of ["punch","kick"]) {
    const m=pair();
    step(m,[{act,pressId:1},{act,pressId:1}]);
    assert.equal(m.players[0].action,m.players[1].action);
    for(let i=0;i<45;i++)step(m,[{},{}]);
    assert.equal(m.players[0].hits,1);assert.equal(m.players[1].hits,1);
    assert.equal(m.players[0].hp,m.players[1].hp);
  }
  const equal=pair();step(equal,[{act:"grapple",pressId:1},{act:"grapple",pressId:1}]);
  assert.equal(equal.players[0].mode,"stun");assert.equal(equal.players[1].mode,"stun");
  assert.equal(equal.players[0].stamina,equal.players[1].stamina);
  assert.equal(equal.players.filter(f=>f.mode==="held").length,0);
  for(const seat of [0,1]) {
    const m=pair(seat),f=m.players[seat],p=m.players[1-seat];
    f.stats={...f.stats,power:95,technique:95};p.stats={...p.stats,power:65,technique:65};
    step(m,[{act:"grapple",pressId:1},{act:"grapple",pressId:1}]);
    assert.equal(f.mode,"grip");assert.equal(p.mode,"held");assert.equal(f.gripReadyAt,1+gripTicks(m));
  }
});

test("same-time defensive returns retain both committed performance identities",()=>{
  const m=pair(),move=moves.check_hook;
  for(const f of m.players)Object.assign(f,{mode:"attack",target:1-f.slot,
    action:"check_hook",strikeKey:"P",chain:1,returning:"weave",
    age:Math.ceil(move.anticipationDuration*60)-1,
    duration:Math.ceil((move.anticipationDuration+move.activeDuration+move.recoveryDuration)*60)});
  step(m,[{},{}]);
  const hits=m.events.filter(e=>e.outcome==="hit");
  assert.deepEqual(hits.map(e=>e.attacker),[0,1]);
  for(const hit of hits) {
    assert.equal(hit.counter,true);
    assert.equal(hit.performance,"defense/check_hook");
  }
  assert.equal(m.players[0].hp,m.players[1].hp);
});

test("a simultaneous strike denies a signature gather in either seat without an orphaned receiver",()=>{
  for(const seat of [0,1])for(const duel of [false,true]) {
    const m=pair(seat),f=m.players[seat],p=m.players[1-seat];
    for(const actor of m.players) {
      const id=actor===f || duel?"signature_chad":"calf_kick",move=moves[id];
      Object.assign(actor,{mode:"attack",target:1-actor.slot,action:id,
        strikeKey:id==="calf_kick"?"K":null,
        age:Math.ceil(move.anticipationDuration*60)-1,
        duration:Math.ceil((move.anticipationDuration+move.activeDuration+move.recoveryDuration)*60)});
    }
    step(m,[{},{}]);
    assert.equal(f.mode,"stun");assert.equal(p.mode,duel?"stun":"attack");
    assert.equal(f.throws,0);assert.equal(p.hits,duel?0:1);
    assert.equal(m.events.some(e=>e.type==="lift"),false);
    if(duel)assert.equal(m.events.at(-1).type,"grip-contest");
    for(let n=0;n<100;n++)step(m,[{},{}]);
    assert.ok(m.players.every(actor=>actor.mode==="ready"));
    step(m,input(seat,{act:"punch",pressId:1}));
    assert.equal(f.mode,"attack");assert.equal(f.actionPressId,1);
  }
});

test("all displayed current recipes are reachable through real confirmed category-matching hits",()=>{
  assert.equal(Object.keys(recipesFor(31)).length,14);
  for(const [code,recipe] of Object.entries(recipesFor(31))) {
    const m=pair(),f=m.players[0],p=m.players[1];let last;
    for(const [i,key] of [...code].entries()) {
      Object.assign(f,{x:-.5,z:0,stamina:100,angle:Math.PI/2});
      Object.assign(p,{x:.5,z:0,hp:100,poise:100,stamina:100,angle:-Math.PI/2});
      const before=f.hits;
      step(m,[{act:key==="P"?"punch":"kick",pressId:i+1},{}]);last=f.action;
      for(let n=0;n<90 && f.mode!=="ready";n++) {
        p.poise=100;p.hp=100;step(m,[{},{}]);
      }
      assert.equal(f.hits,before+1,JSON.stringify({code,i,last,events:m.events}));
      assert.equal(f.mode,"ready");
    }
    assert.equal(last,recipe.move,code);
    assert.ok(m.events.some(e=>e.type==="combo" && e.label===recipe.name),code);
  }
  assert.ok(recipesFor(25).PKPP);assert.equal(recipesFor(25).PKPPK,undefined);
});

test("target inference obeys explicit direction and visible-memory CPU reads cannot use raw commands",()=>{
  const m=createMatch({rules:39,mode:"royale",ids:Object.keys(fighters).slice(0,4),seed:8});
  const f=m.players[0];Object.assign(f,{x:0,z:0,angle:0});
  Object.assign(m.players[1],{x:1,z:0});Object.assign(m.players[2],{x:-1,z:0});Object.assign(m.players[3],{x:0,z:3});
  assert.equal(selectTarget(m,f,{act:"punch",x:-1,z:0}).slot,2);
  assert.ok(f.intentChoice.confidence>.7);
  const a=pair(),source=a.players[0],rival=a.players[1];
  for(let tick=4;tick<=48;tick+=4) {a.tick=tick;rival.vx=3;observeVisible(a);}
  assert.ok(source.intentMemory.find(r=>r.slot===rival.slot).retreat>.8);
  rival.x=2;source.x=0;a.tick=48;
  const read=observedCounter(a,source,rival);assert.equal(read.run,false);assert.ok(read.x>.9);
  const clone=structuredClone(a);clone.unreadCommands={1:{act:"punch",run:true,x:-1}};
  assert.deepEqual(bot(a,source),bot(clone,clone.players[0]));
  for(let tick=52;tick<=100;tick+=4) {a.tick=tick;rival.vx=-3;observeVisible(a);}
  assert.ok(source.intentMemory.find(r=>r.slot===rival.slot).rush>.8);
  assert.ok(source.intentMemory.find(r=>r.slot===rival.slot).retreat<.2);
  assert.ok(source.intentMemory.length<=3);
});

test("dedicated headbutt and insufficient-stamina feedback refer to the committed authored action",()=>{
  for(const seat of [0,1]) {
    const m=pair(seat),f=m.players[seat];step(m,input(seat,{act:"headbutt",pressId:1}));
    assert.equal(f.action,"headbutt");assert.equal(f.actionPressId,1);
    const weak=pair(seat),w=weak.players[seat];w.stamina=0;
    step(weak,input(seat,{act:"grapple",pressId:1}));
    assert.equal(w.inputFeedback.reason,"stamina");assert.equal(w.inputFeedback.required,10);
    assert.equal(w.mode,"ready");
  }
  assert.deepEqual(cleanInput({act:"throw",pressId:5,neutral:true}),
    {x:0,z:0,guard:false,run:false,act:"throw",pressId:5,neutral:true});
});

test("a tired CPU recovers a usable release budget before buying a fresh grip",()=>{
  const m=pair(),f=m.players[0],p=m.players[1];
  f.stamina=14;p.stamina=100;
  const minimum=Math.min(...fighters[f.id].style.powerMoves.map(id=>moves[id].staminaCost));
  let rested=false,gripped=false;
  for(let tick=0;tick<700 && !gripped;tick++) {
    p.stamina=100;
    step(m,{1:{guard:true}});
    rested ||= !!f.reserveGoal;
    if(f.mode==="grip") {
      gripped=true;assert.ok(f.stamina>=minimum,"the secured grip can pay a real authored release");
    }
  }
  assert.equal(rested,true);assert.equal(gripped,true);
  assert.equal(f.inputReceipts.length,0,"CPU decisions cannot occupy human press IDs");
});

test("a full hype meter recovers and resumes the CPU's booked grip without restricting human presses",()=>{
  for(const seat of [0,1]) {
    const m=pair(seat),f=m.players[seat],p=m.players[1-seat];
    Object.assign(f,{stamina:14,hype:100});
    // A visible shell makes the grip relevant; the CPU must book its own
    // reserve rather than relying on one idle-opponent tactical sequence.
    for(let tick=0;tick<700;tick++) {
      step(m,{[1-seat]:{guard:true}});
      if(f.reserveGoal && f.hype>=75 && f.mode==="ready" && p.mode==="ready")break;
    }
    const budget=f.reserveGoal;
    assert.ok(budget>f.stamina);assert.ok(f.hype>=75);
    assert.equal(f.pendingPresses.length,0);
    const manual=structuredClone(m),player=manual.players[seat];
    step(manual,input(seat,{act:"punch",pressId:1}));
    assert.equal(player.mode,"attack");assert.equal(player.actionPressId,1);
    for(let tick=0;tick<120 && f.stamina<budget;tick++) {
      step(m,{[1-seat]:{}});
      assert.equal(f.mode,"ready","an unmet release reserve cannot buy a fresh CPU attack");
    }
    assert.ok(f.stamina>=budget,"the full-meter CPU recovers its promised release budget");
    for(let tick=0;tick<120 && f.mode!=="grip";tick++)step(m,{[1-seat]:{}});
    assert.equal(f.mode,"grip","recovery resumes the reserved acquisition before another attack");
    assert.equal(f.target,p.slot);assert.equal(f.reserveGoal,undefined);assert.equal(f.reserveTarget,undefined);
    assert.ok(f.stamina>=moves["signature_"+f.id].staminaCost);
    assert.equal(f.inputReceipts.length,0);
  }
});

test("an idle rival can instead permit the full-meter CPU's legal signature route",()=>{
  const m=pair(),f=m.players[0],p=m.players[1];
  Object.assign(f,{stamina:14,hype:100});
  let launched=false;
  for(let tick=0;tick<600;tick++) {
    step(m,{1:{}});
    if(f.mode==="attack" && f.action==="signature_chad") {
      launched=true;
      assert.equal(f.reserveGoal,undefined);
      assert.equal(f.hype,0);
      assert.ok(f.stamina>=0);
    }
  }
  assert.equal(launched,true);
  assert.equal(m.events.filter(e=>e.type==="signature" && e.outcome==="hit").length,1);
  assert.ok(p.hp<100);
  assert.equal(f.inputReceipts.length,0);
});

test("the CPU preserves its accepted inside follow-up throughout recovery instead of replacing it",()=>{
  const m=pair(),f=m.players[0];
  step(m,[{act:"grapple",pressId:1},{}]);
  for(let n=0;n<80 && !f.pendingPresses?.length;n++)step(m,{1:{}});
  assert.equal(f.pendingPresses.length,1);
  const queued=structuredClone(f.pendingPresses[0]);
  const due=f.inside.readyAt;
  assert.equal(queued.command.cpu,true);assert.ok(m.tick<due);
  while(m.tick<due-1) {
    step(m,{1:{}});
    assert.deepEqual(f.pendingPresses,[queued]);
    assert.equal(f.commit,undefined);
  }
  step(m,{1:{}});
  assert.equal(f.pendingPresses.length,0);assert.equal(f.inside?.t,m.tick);
  assert.equal(!!arcs[f.inside.id].knee,queued.command.act==="kick");
});

test("a CPU protects the paid release reserve before buying another inside strike",()=>{
  const m=pair(),f=m.players[0];
  step(m,[{act:"grapple",pressId:1},{}]);
  f.stamina=23;
  for(let n=0;n<gripTicks(m);n++)step(m,{1:{}});
  assert.equal(f.mode,"throw");assert.equal(f.throws,1);
  assert.equal(f.hits,0);assert.equal(f.inside,undefined);
  assert.equal(f.stamina,23-moves[f.action].staminaCost);
  assert.ok(f.stamina>=0);
});

test("pickup commits before ownership and prop throws release once with only swept damage",()=>{
  for(const kind of ["chair","bin"])for(const guard of [false,true]) {
    const m=pair(),f=m.players[0],p=m.players[1];
    Object.assign(f,{x:0,z:0});Object.assign(p,{x:2.2,z:0});
    const obj=m.objects.find(o=>o.kind===kind);
    updatePiece(m,kind,{x:.8,z:0,outside:false});
    step(m,[{act:"action",pressId:1},{}]);assert.equal(f.mode,"pickup");
    assert.equal(heldPiece(m,0),undefined);
    for(let n=0;n<15;n++)step(m,[{},{}]);
    assert.equal(heldPiece(m,0)?.kind,kind);
    const uses=heldPiece(m,0).uses,hp=p.hp;
    step(m,[{act:"throw",pressId:2},{guard}]);assert.equal(f.action,"prop_throw");
    for(let n=0;n<objectProfiles[kind].release-1;n++) {
      step(m,[{},{guard}]);assert.equal(heldPiece(m,0)?.kind,kind);assert.equal(p.hp,hp);
    }
    for(let n=0;n<65;n++)step(m,[{},{guard}]);
    const impacts=m.events.filter(e=>e.move==="prop_throw" && e.outcome);
    assert.equal(impacts.length,1);assert.equal(impacts[0].outcome,guard?"block":"hit");
    assert.equal(m.objects.find(o=>o.kind===kind).uses,uses-1);
    assert.equal(f.hits,guard?0:1);
  }
});
