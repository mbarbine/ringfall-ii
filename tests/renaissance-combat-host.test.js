// Use the installed handlers and actual heartbeat. No browser or room clock
// is involved in this fixture. Browser journeys check native event delivery.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {createDrawTiming} from "../src/arena-draw-timing.js";
import {createCombatLiveness} from "../src/combat-liveness.js";
import {roomMotionView,roomReceiptView} from "../src/room-input-readout.js";
import {createMatch,currentRules,step} from "../src/simulation.js";
import {publicFrame} from "../src/broadcast.js";

const main=readFileSync(new URL("../src/main.js",import.meta.url),"utf8");
function slice(from,to){
  const i=main.indexOf(from),j=main.indexOf(to,i+1);
  assert.ok(i>=0&&j>i,"missing host handler "+from);
  return main.slice(i,j);
}
function host(slot=0){
  const events=[],packets=[],edges=[],window=new EventTarget(),document=new EventTarget();
  let now=0,canSend=true;
  const ws={readyState:1,sendInput(m){
    if(canSend)packets.push(JSON.parse(JSON.stringify(m)));
    return canSend;
  }};
  const performance={now:()=>now},combatLiveness=createCombatLiveness({now:performance.now});
  const match=createMatch({version:currentRules,rules:currentRules,mode:"online",ids:["chad","dale"],seed:5});
  const track=name=>()=>events.push(name);
  Object.assign(document,{hidden:false,hasFocus(){return this.focused;},focused:true});
  const env={window,document,performance,ws,events,combatLiveness,seat:slot,roomReceiptView,roomMotionView,
    drawTiming:null,
    input:{clear(){events.push("clear");edges.length=0;},observeAuthority(view){events.push(view);}},
    match:publicFrame(match,slot),pendingNeutral:false,openingPress:null,lastInput:"",lastNet:0,
    visualAudit:null,combatTrace:null,inputFocused:true,graphicsBlocked:false,screen:"game",
    paused:false,intro:false,showing:false,replay:false,ground:false,sound:true,
    closeLocalReservations:track("close"),saveGroundPosition:track("save"),
    quietMatch:track("mute"),resumeAudio:track("resume"),pause:track("pause")};
  runInNewContext([
    slice("function syncCombatLiveness(","import {createOptionalFeedback}"),
    slice("function releaseRoomInput()","// WebGL can silently"),
    slice("function observeRoomFrame(","function onLost("),
    slice('window.addEventListener("blur", () => {',"// Gym matches are local")
  ].join("\n"),env);
  return {env,document,window,events,packets,edges,match,setSend:b=>canSend=b,at:ms=>now=ms,
    focus:value=>{document.focused=value;window.dispatchEvent(new Event(value?"focus":"blur"));},
    hidden:value=>{document.hidden=value;document.dispatchEvent(new Event("visibilitychange"));}};
}

test("duplicate foreground notifications after admission cannot retire the first attack",()=>{
  const f=host();
  f.edges.push("first Kick");
  f.focus(true);f.hidden(false);f.focus(true);
  assert.deepEqual(f.edges,["first Kick"]);
  assert.equal(f.packets.length,0);
  f.focus(false);
  assert.deepEqual(f.edges,[]);assert.equal(f.env.inputFocused,false);
  assert.deepEqual(f.packets,[{x:0,z:0,guard:false,run:false,act:null,neutral:true}]);
  assert.equal(f.env.pendingNeutral,false);
  f.focus(true);f.edges.push("first Punch");f.focus(true);f.hidden(false);
  assert.deepEqual(f.edges,["first Punch"]);
});

test("background releases are retried after transport loss and do not pause a shared room",()=>{
  const f=host(1);
  f.env.syncCombatLiveness(true);
  f.setSend(false);f.hidden(true);
  assert.equal(f.env.pendingNeutral,true);
  assert.equal(f.events.includes("mute"),true);assert.equal(f.events.includes("pause"),false);
  assert.equal(f.env.combatLiveness.report(1).active,false);
  f.focus(true);assert.equal(f.env.inputFocused,false);
  f.focus(false);f.hidden(false);
  assert.equal(f.env.inputFocused,false);
  f.setSend(true);f.focus(true);
  assert.equal(f.env.inputFocused,true);
  assert.equal(f.env.pendingNeutral,true,"focus cannot acknowledge an undelivered neutral");
  f.env.releaseRoomInput();
  assert.equal(f.packets.length,1);assert.equal(f.env.pendingNeutral,false);
});

test("a broken media element cannot leave scheduled cues playing on mute",()=>{
  for(const broken of ["music","crowd"]){
    const paused=[],ctx={},env={audioCtx:ctx,muteEffects:value=>{assert.equal(value,ctx);paused.push("cues");}};
    for(const id of ["music","crowd"])env[id]={pause(){paused.push(id);if(id===broken)throw Error(id);}};
    runInNewContext(slice("function quietMatch()","function audio(on)"),env);
    env.quietMatch();
    assert.deepEqual(paused,["music","crowd","cues"]);
  }
});

for(const slot of [0,1])test("room seat "+slot+" keeps its heartbeat across replacement frames at a frozen tick",()=>{
  const f=host(slot),env=f.env;
  env.syncCombatLiveness(true);
  function receive(ms){
    f.at(ms);env.match=publicFrame(f.match,slot);
    env.observeRoomFrame(env.match);env.syncCombatLiveness();
  }
  receive(0);
  step(f.match,{0:{act:"punch",pressId:1},1:{act:"kick",pressId:1}});
  receive(20);
  const own=f.events.at(-1).inputReceipts;
  assert.equal(own.length,1);assert.equal(own[0].act,slot===0?"punch":"kick");
  for(let i=1;i<=5;i++)receive(20+i*1000);
  const {authority}=env.combatLiveness.report(5020).channels;
  assert.equal(authority.maxProgressGapMs,5000);assert.equal(authority.lastTick,1);
  assert.equal(authority.samples,7);assert.equal(authority.advances,2);
  f.at(5050);env.observeRoomFrame(publicFrame(f.match,1-slot));
  assert.equal(env.combatLiveness.report(5050).channels.authority.samples,7);
  // Suspend a partial local draw alongside the authority observer. The first
  // draw after foregrounding must not be charged for that interruption.
  env.drawTiming=createDrawTiming(env.performance.now);
  f.at(5055);env.drawTiming.begin(5055);
  f.at(5060);env.suspendCombatLiveness();
  f.at(20000);env.syncCombatLiveness(true);
  env.drawTiming.begin(20000);
  assert.equal(env.drawTiming.report().invalid,0);
  env.drawTiming.suspend();
  step(f.match,{0:{},1:{}});receive(20015);
  const recovered=env.combatLiveness.report(20015).channels.authority;
  assert.equal(recovered.advances,3);
  assert.equal(recovered.maxProgressGapMs,5040);
});
