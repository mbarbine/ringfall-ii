// tests/ultra.test.js
import assert from "node:assert/strict";
import test from "node:test";
import {makeReel,scenes,frameLink,startShot} from "../src/film-room.js";
import {localRate,normalizeTuning,wardrobe,toggleStreak} from "../src/ultra.js";
import {spectator,blocksView} from "../src/audience.js";
import {royalRole,blockParty} from "../src/royal-card.js";
import {createMatch,step} from "../src/simulation.js";
import {displayName} from "../src/creations.js";
import {packFrame,readFrame} from "../src/broadcast.js";

test("the sixth consecutive activation opens the panel and resets the count",()=>{
  const click=toggleStreak();
  for(const now of [1,2,3,4,5,3000,3100,3200,3300,3400])assert.equal(click(now),false);
  assert.equal(click(3500),true);
  assert.equal(click(3520),false);
});
test("local settings cannot move a room clock or corrupt a wardrobe",()=>{
  const tuning=normalizeTuning({kit:"bogus",light:NaN,speed:50,bleed:-4,unknown:true});
  assert.deepEqual([tuning.kit,tuning.light,tuning.speed,tuning.bleed],["shuffle",.97,1.25,0]);
  assert.equal("unknown" in tuning,false);
  const f={mode:"attack",strikeKey:"P"};
  const m={players:[f],options:{mode:"singles"}};
  assert.equal(localRate(m,1,1,1),.87);
  f.strikeKey="K";
  assert.equal(localRate(m,1,1,1),1);
  for(const mode of ["training","online"]){
    m.options.mode=mode;
    assert.equal(localRate(m,.4,.3,.2,tuning),1);
  }
  const kits=Array.from({length:64},(_,i)=>wardrobe(i,"chad",0));
  assert.equal(new Set(kits).size,4);
  assert.equal(wardrobe(739,"chad",1),1);
});
test("the royal performers use a real saved design and existing signed moves",()=>{
  const options=blockParty({seed:22});
  const game=createMatch(options);
  const copy=readFrame(createMatch(game.options),JSON.parse(JSON.stringify(packFrame(game))));
  assert.deepEqual(copy.players.map(displayName),["King of England","Queen of England"]);
  assert.deepEqual(game.players.map(f=>royalRole(f.design)),["king","queen"]);
  for(const slot of [0,1]){
    const m=createMatch({...options,opening:"pocket"});
    m.players[slot].hype=100;
    for(let t=0;t<=180;t++)step(m,t===12?(slot?[{},{act:"action"}]:[{act:"action"},{}]):[{},{}]);
    assert.ok(m.events.some(e=>e.type==="signature" && e.slot===slot));
  }
});
test("frame links round-trip just the built-in shot, clamp bounds and exclude match details",()=>{
  const base="https://example.org/?room=private&booking=personal#credentials";
  const clip=makeReel("surge").film.best;
  const link=frameLink({scene:"surge",tick:45.8,angle:2},base);
  assert.equal(link,"https://example.org/?film=surge&frame=46&angle=reverse");
  const shot=startShot(clip,"surge",new URL(link).searchParams);
  assert.deepEqual([shot.playing,shot.tick,shot.angle],[false,46,2]);
  assert.equal(frameLink({...shot,scene:null},base),null);
  const bad=startShot(clip,"surge",new URLSearchParams("frame=NaN&angle=fly"));
  assert.ok(bad.playing && bad.angle===0);
  assert.equal(startShot(clip,"surge",new URLSearchParams("frame=9999")).tick,shot.end);
});
test("nine reels preserve contact, damage order, release timing and one-tick resolution",()=>{
  for(const scene of scenes){
    const {film}=makeReel(scene);
    const {event,frames}=film.best;
    for(let i=1;i<frames.length;i++)assert.equal(frames[i].tick-frames[i-1].tick,1);
    const on=film.at(event.t),prior=film.at(event.t-1);
    assert.equal(on.tick,event.t);
    if(scene==="drag")assert.equal(on.players[1].matPlay.id,"hair_drag");
    else {
      assert.equal(on.events.some(e=>e.n===event.n),true);
      assert.equal(prior.events.some(e=>e.n===event.n),false);
    }
    if(scene==="wear"){
      assert.ok(on.spots.length>prior.spots.length);
      assert.ok(on.players[1].damageMap.head.some(n=>n>0));
      assert.equal(film.at(0).spots?.length??0,0);
    }
    if(scene==="surge" || scene==="kick"){
      assert.equal(event.type,"kick");
      assert.equal(event.outcome,"hit");
      assert.equal(on.players[0].hits,1);
    }
    if(scene==="queen")assert.equal(event.slot,1);
    if(["dale","mondo","king","queen"].includes(scene)){
      assert.ok(event.slamPower);
      assert.equal(prior.players[event.slot].mode,"throw");
    }
  }
});
test("crowd members keep their traits and clear an outside fall from either end of the aisle",()=>{
  assert.deepEqual(spectator(881,3,2),spectator(881,3,2));
  assert.notDeepEqual(spectator(881,3,2),spectator(881,4,2));
  for(const side of [1,-1]){
    const seat={x:11*side,z:0,level:-.36},fighter={x:8*side,z:0,outside:true};
    assert.equal(blocksView(seat,{x:12*side,y:1.4,z:0},[fighter]),true);
    assert.equal(blocksView(seat,{x:0,y:1.4,z:0},[fighter]),false);
  }
});
