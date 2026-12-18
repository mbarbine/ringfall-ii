import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,enableOpenRulesExhibition,step,stepOpenRulesExhibition} from "../src/simulation.js";

const options={rules:39,mode:"singles",ids:["chad","dale"],venue:"dome",closeStart:true};
function seated(seat,alternate=true) {
 const m=createMatch(options),a=m.players[seat],p=m.players[1-seat];
 if(alternate)enableOpenRulesExhibition(m);
 Object.assign(a,{x:0,z:-1.35,angle:0,stamina:100});
 Object.assign(p,{mode:"down",age:30,duration:150,landed:true,x:0,z:.55,angle:0,stamina:90,hp:100});
 let id=0;
 const tick=(attack,defense={})=>{
   const commands={[1-seat]:defense};
   if(attack!==undefined)commands[seat]=attack.act?{...attack,pressId:++id}:attack;
   return (alternate?stepOpenRulesExhibition:step)(m,commands);
 };
 tick({act:"punch",guard:true});
 assert.equal(a.action,"mount");
 for(let i=0;i<45&&!a.matPlay?.landed;i++)tick({});
 assert.ok(a.matPlay?.landed);
 return {m,a,p,tick};
}
test("only a fresh locally created singles object can opt into Open Rules",()=>{
 const local=createMatch(options);
 assert.throws(()=>stepOpenRulesExhibition(local,{}),/created locally/);
 assert.throws(()=>enableOpenRulesExhibition(JSON.parse(JSON.stringify(local))),/fresh/);
 assert.throws(()=>enableOpenRulesExhibition(createMatch({...options,mode:"online"})),/fresh/);
 assert.throws(()=>enableOpenRulesExhibition(createMatch({...options,mode:"training"})),/fresh/);
 const progressed=createMatch(options);
 step(progressed,{0:{},1:{}});
 assert.throws(()=>enableOpenRulesExhibition(progressed),/fresh/);
 assert.equal(enableOpenRulesExhibition(local),local);
 assert.throws(()=>stepOpenRulesExhibition(JSON.parse(JSON.stringify(local)),{}),/created locally/);
 assert.throws(()=>enableOpenRulesExhibition(local),/fresh/);
});
test("Open Rules uses ordinary CPU and match state before any seated mount",()=>{
 const a=createMatch(options),b=enableOpenRulesExhibition(createMatch(options));
 for(let n=0;n<180;n++){
   const packet={0:n===18?{act:"punch",pressId:1}:n===70?{act:"kick",pressId:2}:{guard:n%7===0}};
   step(a,packet);stepOpenRulesExhibition(b,packet);
   assert.equal(JSON.stringify(a),JSON.stringify(b),"ordinary match state at "+(n+1));
 }
});
test("both Open Rules seats can stay mounted and dismount, unlike normal singles",()=>{
 for(const seat of [0,1]){
  const {m,a,p,tick}=seated(seat);
  for(let i=0;i<106;i++)tick({});
  assert.equal(a.mode,"mat");
  assert.equal(a.matPlay?.freeCount,undefined);
  for(const act of ["punch","smack","kick","punch"]){
   tick({act});for(let n=0;n<14;n++)tick({});
  }
  assert.equal(a.matPlay?.freeCount,4);
  assert.ok(m.events.some(e=>e.move==="mat_smack"&&e.outcome==="hit"));
  assert.ok(m.events.some(e=>e.move==="mat_body_hook"&&e.outcome==="hit"));
  tick({act:"grapple"});assert.ok(a.matPlay?.freeHold);
  tick({act:"dodge"});
  assert.equal(a.mode,"ready");
  assert.equal(p.mode,"down");
  assert.ok(m.events.some(e=>e.label==="Dismounted"&&e.slot===seat));
  const normal=seated(seat,false);
  for(let i=0;i<106;i++)normal.tick({});
  assert.notEqual(normal.a.mode,"mat");
 }
});
test("CPU-owned freestyle mount alternates up to three authored strikes and dismounts",()=>{
 for(const seat of [0,1]){
  const {m,a,tick}=seated(seat);
  for(let n=0;n<145&&a.mode==="mat";n++)tick(undefined,{guard:true});
  const attacks=m.events.filter(e=>e.mat&&e.attacker===seat&&/^mat_(right|left|body_hook)$/.test(e.move));
  assert.equal(attacks.length,3);
  assert.deepEqual(attacks.map(e=>e.zone),["head","body","head"]);
  assert.ok(attacks.every(e=>e.outcome==="block"));
  assert.notEqual(a.mode,"mat");
  assert.ok(m.events.some(e=>e.label==="Dismounted"&&e.slot===seat));
 }
});

test("offline exhibitions reach a real finish, and a rematch needs its own fresh opt-in",()=>{
 for(const seed of [17,392,98312]){
  const game=enableOpenRulesExhibition(createMatch({...options,seed}));
  for(let tick=0;tick<15000&&!game.result;tick++)stepOpenRulesExhibition(game);
  assert.equal(game.phase,"result");
  assert.ok([0,1].includes(game.result?.winner));
  assert.ok(game.result.tick>0);
  const finished=JSON.stringify(game);
  stepOpenRulesExhibition(game,{0:{act:"punch"}});
  assert.equal(JSON.stringify(game),finished);
  const rematch=createMatch({...options,seed});
  assert.throws(()=>stepOpenRulesExhibition(rematch),/created locally/);
  enableOpenRulesExhibition(rematch);
  stepOpenRulesExhibition(rematch,{0:{}});
  assert.equal(rematch.tick,1);
 }
});
