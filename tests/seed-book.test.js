// tests/seed-book.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {booking,bookingHash,readBooking,remember} from "../src/seed-book.js";
import {createMatch,step} from "../src/simulation.js";
import {blockParty} from "../src/royal-card.js";
import {adrenalineDefaults} from "../src/adrenaline.js";

test("royal, custom and challenge openings round trip into identical playable starts",()=>{
  for(const options of [blockParty({seed:0}),{
    ...blockParty({seed:0xffffffff}),discipline:0,opening:"pocket",contract:"levels",
    designs:[{...blockParty({}).designs[0],name:"Míra 王"},null],
    strategy:"pressure",reply:"press",scouting:{guard:.25,grip:.3,strike:.04}
  }]){
    const game=createMatch(options),card=booking(game.options);
    const link=bookingHash(card),restored=readBooking(link);
    assert.ok(link.length<=4096);
    assert.deepEqual(restored,card);
    const copy=createMatch(restored);
    for(let i=0;i<90;i++)for(const match of [game,copy])step(match,[i===9?{act:"kick"}:{},{}]);
    assert.deepEqual(copy,game);
  }
});

test("a booking cannot import roles, controls, locked fighters or an invalid design",()=>{
  const c=createMatch(blockParty({seed:481})).options;
  const candidate=overrides=>readBooking(bookingHash({...c,...overrides}));
  for(const change of [{mode:"online"},{rules:-1},{seed:1.5},{seed:-1},{seed:4294967296},
    {ids:["atlas","brick"],designs:[null,null]},{ids:["constructor","atlas"]},
    {designs:[c.designs[1],null]},{designs:[null,{...c.designs[1],name:"<img src=x>"}]},
    {contract:"__proto__"},{venue:["dome"]},{discipline:9,opening:"unlisted"}])
    assert.equal(candidate(change),null);
  assert.deepEqual(candidate({room:"demo",role:"admin",score:88,commands:[],url:"elsewhere"}),booking(c));
  for(const link of ["#booking=%","",null,"#booking="+"a".repeat(4200)])assert.equal(readBooking(link),null);
});

test("new starts are bounded and identical bookings move to the front",()=>{
  let cards=[];
  for(let seed=0;seed<10;seed++)cards=remember(cards,booking(createMatch(blockParty({seed})).options));
  assert.deepEqual(cards.map(c=>c.seed),[9,8,7,6,5,4,3,2]);
  assert.deepEqual(remember(cards,cards[3]).map(c=>c.seed),[6,9,8,7,5,4,3,2]);
  assert.equal(remember(cards,{...cards[1],difficulty:"hard"},6).length,6);
});

test("saved matchup links retain exact adrenaline rules without upgrading old openings",()=>{
  const old=createMatch(blockParty({seed:70})).options;
  assert.equal(Object.hasOwn(readBooking(bookingHash(old)),"adrenaline"),false);
  for(const enabled of [true,false]){
    const game=createMatch({...old,adrenaline:{...adrenalineDefaults,enabled,durationSeconds:7.5,triggerWindowSeconds:.4}});
    const restored=readBooking(bookingHash(booking(game.options)));
    assert.deepEqual(restored.adrenaline,game.options.adrenaline);
    const copy=createMatch(restored);
    for(let tick=0;tick<90;tick++)for(const match of [game,copy])step(match,[tick===9?{act:"kick"}:{},{}]);
    assert.deepEqual(copy,game);
  }
  assert.equal(readBooking(bookingHash({...old,adrenaline:{version:99}})),null);
});
