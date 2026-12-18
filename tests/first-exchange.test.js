import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {createFirstExchange,firstExchangeCue,firstExchangePartner,observeFirstExchange} from "../src/first-exchange.js";

const card=()=>createMatch({ids:["chad","dale"],venue:"dome",seed:17,closeStart:true,opening:"pocket"});
test("the coaching card reaches all four milestones through ordinary match inputs",()=>{
  const m=card(), guide=createFirstExchange(m), visited=[];
  for(let i=0;i<450&&guide.step<4;i++){
    const [player,partner]=m.players;
    const x=Math.sign(partner.x-player.x);
    const distance=Math.hypot(player.x-partner.x,player.z-partner.z);
    const input=guide.step===0?{x}:guide.step===1?{act:"punch"}:guide.step===2
      ?{guard:true,...(distance>1.21?{x}:{})}:distance>.92?{x}:{act:"grapple"};
    const reply=firstExchangePartner(guide,m);
    step(m,{0:input,1:reply});
    if(observeFirstExchange(guide,m,input))visited.push(guide.step);
  }
  assert.deepEqual(visited,[1,2,3,4]);
  assert.equal(firstExchangeCue(guide).complete,true);
  assert.equal(firstExchangeCue(createFirstExchange(card())).complete,false);
});

test("the coach does not give credit for an old hit or attack while out of reach",()=>{
  const m=card(), guide=createFirstExchange(m);
  step(m,{0:{act:"punch"},1:{}});
  const synthetic={n:++m.serial,type:"punch",attacker:0,defender:1,outcome:"hit"};
  m.events.push(synthetic);
  assert.equal(observeFirstExchange(guide,m,{}),false);
  guide.step=1;
  assert.equal(observeFirstExchange(guide,m,{}),false);
  guide.step=2;guide.nextReply=m.tick;
  m.players[1].x+=3;
  assert.deepEqual(firstExchangePartner(guide,m),{});
});
