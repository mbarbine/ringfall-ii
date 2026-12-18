import {roster} from "../src/league.js";
import {createMatch,step,currentRules} from "../src/simulation.js";
const repertoire=[["elbow_drop",{act:"punch"}],["leg_drop",{act:"kick"}],["head_plunge",{act:"kick",guard:true}],["senton",{act:"fly"}],["mount",{act:"punch",guard:true}]];
const receipts=[];
for(const {id} of roster)for(const {id:rival} of roster)if(id!==rival)for(const seat of [0,1])for(const [move,cmd] of repertoire){
  const other=1-seat;
  const ids=seat===0?[id,rival]:[rival,id];
  const m=createMatch({rules:currentRules,ids,venue:"dome",mode:"singles",seed:424});
  const f=m.players[seat],p=m.players[other];
  Object.assign(p,{x:0,z:0,angle:0,mode:"down",landed:true,age:30,duration:240,hp:77});
  Object.assign(f,{x:-.68,z:0,angle:Math.PI/2});
  const packet=cmd=>step(m,{[seat]:cmd,[other]:{}});
  packet(cmd);
  const started=f.mode==="mat"&&f.action===move;
  let e=null;
  for(let t=0;t<100 && started&&!e;t++){
    packet({});
    e=m.events.find(e=>e.mat&&e.move===move&&e.attacker===seat&&e.defender===other&&(e.outcome==="hit"||e.outcome==="block"||e.outcome==="evade"));
  }
  receipts.push({id,rival,seat,move,started,outcome:e?.outcome??null});
}
console.log(JSON.stringify({fighters:roster.length,cases:receipts.length,passed:receipts.filter(v=>v.started&&v.outcome==="hit").length,failures:receipts.filter(v=>!v.started||v.outcome!=="hit")},null,2));

if(receipts.some(v=>!v.started||v.outcome!=="hit"))process.exitCode=1;
