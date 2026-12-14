// tests/breakneck.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {rushBook,isSpecial,rushRoute} from "../src/breakneck.js";
import {packFrame,readFrame,sampleFrame} from "../src/broadcast.js";
import {slamRate} from "../src/wear.js";
import {releaseHint} from "../src/breakfall.js";
const pair=()=>createMatch({ids:["chad","mondo"],seed:123,venue:"dome"});
const wire=m=>readFrame(createMatch(m.options),JSON.parse(JSON.stringify(packFrame(m))));
test("twenty distinct rush attacks take off, charge once and connect at their authored tick",()=>{
  const ids=new Set();
  for(const air of [false,true])for(const cross of [0,1])
  for(const act of ["smack","kung","headbutt","fly","special"])for(const slot of [0,1]){
    const m=pair(),a=m.players[slot],p=m.players[1-slot],sign=slot?-1:1;
    const play=(c={})=>step(m,slot?[{},c]:[c,{}]);
    a.x=-1.4*sign;p.x=-a.x;
    for(let t=0;t<14;t++)play({x:sign,run:true});
    if(air){play({act:"jump",run:true,x:sign});for(let t=0;t<5;t++)play();}
    a.hype=act==="special"?75:0;
    const input={act:act==="special"?"fly":act,x:(1-cross)*sign,z:cross,run:true};
    const id=rushRoute(m,a,p,input);
    assert.ok(id,act);
    const before=a.stamina;
    play(input);
    ids.add(id);
    assert.equal(a.action,id);
    assert.equal(isSpecial(id),act==="special");
    assert.equal(a.hype,0);
    assert.ok(Math.abs(before-a.stamina-rushBook[id][5])<.5);
    const t=m.tick;
    for(let i=1;i<rushBook[id][2];i++){play();assert.equal(p.hp,100);}
    play();
    assert.equal(a.hits,1,id+" contact at "+(m.tick-t));
    assert.ok(p.hp<100);
    assert.deepEqual(wire(m).players[p.slot].damageMap,p.damageMap);
    for(let i=0;i<45;i++)play();
    assert.equal(a.hits,1);
  }
  assert.deepEqual(ids,new Set(Object.keys(rushBook)));
});
test("a crawl moves the boots, spends stamina and leaves the recovery deadline intact",()=>{
  const m=pair(),p=m.players[0];
  Object.assign(p,{mode:"down",age:31,landed:true,duration:162,x:0,z:0});
  const old=structuredClone(m),stamina=p.stamina;
  for(let t=0;t<52;t++)step(m,[{z:1},{}]);
  assert.ok(p.z>.31 && p.z<.9 && p.stamina<stamina);
  assert.equal(p.duration,162);
  assert.equal(wire(m).players[0].crawl.phase,p.crawl.phase);
  step(m,[{act:"action"},{}]);
  assert.ok(p.wake);
  assert.equal(p.crawl,undefined);
  old.version=37;
  for(let t=0;t<52;t++)step(old,[{z:1},{}]);
  assert.equal(old.players[0].z,0);
});
test("the sling call and successful reply appear only on their ticks, with no private lane in a queue",()=>{
  const m=pair(),[f,p]=m.players;
  f.x=-.5;p.x=.5;
  step(m,[{act:"slam"},{}]);
  step(m,[{act:"punch"},{}]);
  assert.equal(wire(m).players[0].commit,true);
  while(f.mode==="grip" && m.tick<50)step(m,[{},{}]);
  const start=wire(m);
  assert.equal(start.players[0].releaseMove.lane,undefined);
  step(m,[{},{}]);const called=m.tick;
  assert.equal(releaseHint(wire(m),wire(m).players[1]).call,"sling");
  step(m,[{},{}]);step(m,[{},{act:"punch"}]);
  const after=wire(m);
  assert.equal(after.players[0].releaseMove.answer,true);
  assert.equal(sampleFrame(start,after,called-.01).players[0].releaseMove.lane,undefined);
  assert.equal(sampleFrame(start,after,called).players[0].releaseMove.lane,"sling");
  assert.equal(sampleFrame(start,after,called+1).players[0].releaseMove.escape,undefined);
  assert.ok(after.players[0].releaseMove.escape);
  assert.equal(slamRate(m,false),1);
});
test("a completed slam slows locally through contact and transfers only existing blood",()=>{
  for(const bleed of [0,.82]){
    const m=pair(),[f,p]=m.players;f.x=-.5;p.x=.5;p.wear=[bleed,0];
    step(m,[{act:"slam"},{}]);
    let slow=0;
    for(let t=0;t<160&&!f.hits;t++){
      if(slamRate(m,false)<1)slow++;
      assert.equal(slamRate(m,true),1);
      step(m,[{},{}]);
    }
    assert.ok(slow>6 && slow<=12);
    assert.ok(m.events.some(e=>e.slamPower>1));
    assert.ok(p.fabric>0 && p.damageMap.body.some(n=>n>0));
    assert.equal(m.spots?.length??0,bleed?1:0);
    assert.ok(slamRate(m,false)<.5);
    m.options.mode="online";
    assert.equal(slamRate(m,false),1);
  }
});
test("repeated hits build on the struck side and do not rewrite earlier pictures",()=>{
  const m=pair(),[a,p]=m.players;
  function hit(guard=false) {
    Object.assign(a,{mode:"ready",age:0,action:null,x:-.5,z:0,stamina:100});
    Object.assign(p,{mode:"ready",age:0,x:.5,z:0,stamina:100,poise:100});
    for(let i=0;i<34;i++)step(m,[i?{}:{act:"punch",x:1},{guard}]);
  }
  hit(true);
  assert.equal(p.damageMap,undefined);
  hit();
  const first=p.damageMap,view=structuredClone(first);
  assert.ok(first.head.some(v=>v>0));
  hit();hit();
  assert.deepEqual(first,view);
  assert.ok(Math.max(...p.damageMap.head)>Math.max(...first.head));
  assert.ok(m.spots.some(s=>s.load>0));
  assert.equal(pair().players[1].damageMap,undefined);
});
test("only the Rush opening seeds both specials and reproduces their cost",()=>{
  const m=createMatch({ids:["chad","mondo"],closeStart:true,opening:"rush",venue:"dome"});
  assert.equal(m.players[0].hype,75);
  assert.equal(m.players[1].hype,75);
  for(const jump of [10,18,28]) {
    const game=createMatch({...m.options,seed:jump});
    for(let t=0;t<jump+30;t++) {
      step(game,{0:{x:1,run:true,act:t===jump?"jump":t===jump+5?"fly":null}});
    }
    assert.ok(game.events.some(e=>e.move==="summit_high_kick" && e.defender===1 && e.outcome==="hit"));
  }
  const copy=createMatch(m.options);
  for(let i=0;i<85;i++)for(const game of [m,copy]){
    const move=i<18?{x:1,run:true}:i===18?{act:"jump"}:i===23?{act:"fly"}:{};
    step(game,[move,{}]);
    if(i===23)assert.equal(game.players[0].hype,0);
  }
  assert.deepEqual(m,copy);
  assert.ok(m.events.some(e=>e.move==="summit_high_kick" && e.outcome==="hit"));
  assert.equal(pair().players[0].hype,0);
});
test("the Change Levels CPU takes one beat to react and a human can still guard at the bell",()=>{
  for(let seed=1;seed<=30;seed++){
    const m=createMatch({ids:["chad","mondo"],venue:"backstage",contract:"levels",seed,
      format:"brawl",closeStart:true,opening:"pocket"});
    const defended=createMatch(m.options);
    for(let t=0;t<10;t++) {
      const press=t?{}:{act:"kick"};
      step(m,{0:press});
      step(defended,[press,{guard:true}]);
    }
    assert.deepEqual(m.race.seen[0],["leg"]);
    assert.equal(defended.race.scores[0],0);
  }
});
