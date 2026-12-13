// tools/performance-card.mjs
// Each fixture sets the entry pose and uses the normal authority for the call,
// commitment and opposing response. IDs are observations, never forced actions.
import {createMatch,step} from "../src/simulation.js";
import {moves,roster} from "../src/league.js";
import {strikes,throws,disciplines} from "../src/spotbook.js";
import {variations,variation} from "../src/variations.js";
import {actions} from "../src/mat-exchange.js";
import {contactZone} from "../src/impact.js";
import {writeFileSync} from "node:fs";
import assert from "node:assert/strict";
const sorted=[...roster].sort((a,b)=>a.physics.standingHeightM-b.physics.standingHeightM);
const pairs=[[sorted[0].id,sorted.at(-1).id],[sorted.at(-1).id,sorted[0].id],["chad","dale"]];
const ground={elbow_drop:{act:"punch"},leg_drop:{act:"kick"},head_plunge:{act:"kick",guard:true},
  mount:{act:"punch",guard:true},hair_drag:{act:"grapple"},pull_out:{act:"grapple"}};
const replies={return_high_cross:{act:"punch"},return_sweep_kick:{act:"kick"},arm_drag:{act:"grapple"},
  check_hook:{act:"punch",x:1},step_kick:{act:"kick",x:1},shovel_hook:{act:"punch",z:1},
  corkscrew_uppercut:{act:"punch",z:-1},wheel_kick:{act:"kick",z:-1}};
const book={};
for(const [key,s] of Object.entries({...strikes,...throws}))if(s.since===26){
  const family=throws[key]?"throw":moves[key].animationKey==="kick"?"kick":"punch";
  book[key]={key,family,name:s.displayName,style:disciplines[s.style],response:s.sell??s.grip};
}
Object.assign(book,variations);
assert.equal(Object.keys(book).length,96);
const ledger={rights:"Original game code and choreography over the fitted FRWF roster",
  rules:26,pairs,review:"Automated interaction evidence only. Visual sign-off pending.",
  method:"Three ordered size fixtures, both seats, two approaches and three replies. State at entry is staged. Selection, wind-up, impact and recovery run on the game authority.",
  contracts:{
    punch:"Neutral Punch at close range. Alternate sides by chain parity. Plant opposite boot. Guard or evade.",
    kick:"Neutral Kick at close range. Alternate sides by kick parity. Plant opposite boot. Guard or evade.",
    throw:"Front grip after a previous throw. Choose Punch or Kick with slight steer. Two hand contact then release. Counter during lift if eligible.",
    defense:"Timed guard return. Direction and action follow the stored input. Opposing recovery controls the next opening.",
    mat:"Ground command from the side or apron. Hold a direction for the turn variation. Roll or guard on approach.",
    post:"Perched primary. Guard with primary to turn. Commit on launch. Opponent may move off line.",
    run:"Stride or jump entry. Direction selects the trajectory. Opponent may guard or sidestep."
  },routing:"Standard strategy and room command. Read action, age, target, flight, airFrom, matPlay and returning from the match frame. Score, sound and camera use the committed impact event.",
  entries:{}};
for(const [id,v] of Object.entries(book))ledger.entries[id]={...v,cases:0,responses:{},directions:[]};
function setup(ids,seat,dir,family,key,seed) {
  const m=createMatch({ids:seat?[...ids].reverse():ids,seed,venue:family==="post"?"turkey_dome":"dome",rules:26});
  const f=m.players[seat],p=m.players[1-seat],stepPair=(cmd={},reply={})=>step(m,seat?[reply,cmd]:[cmd,reply]);
  let d=family==="run"?(key==="diving_forearm" || key==="runway_kick"?1.97:key==="running_uppercut"?1.12:1.37):
    family==="post"?3.5:family==="defense"?.92:.91;
  const theta=Math.PI/2+dir*.28;
  Object.assign(f,{angle:theta,x:-d*Math.sin(theta),z:-d*Math.cos(theta),stamina:100});
  Object.assign(p,{angle:theta+Math.PI,x:0,z:0,stamina:100});
  let cmd={act:family},stage="ready";
  const base=key.replace(/_turn$/,""),turn=base!==key;
  if(family==="kick"||family==="punch"){
    f.chain=2+(seed%4);f.kicks=1+(seed%3);
  }else if(family==="throw"){
    Object.assign(f,{mode:"grip",age:34,duration:84,target:p.slot,throws:1});
    Object.assign(p,{mode:"held",age:34,duration:84,target:f.slot});
    cmd={act:seed%2?"punch":"kick",x:dir*.14};stage="grip";
  }else if(family==="mat"){
    const pull=base==="pull_out";
    Object.assign(f,{x:pull?-6.18:.28,z:pull?dir*.17:dir*1.25,angle:pull?Math.PI/2:0,outside:pull});
    Object.assign(p,{x:pull?-5.43:-.9,z:0,angle:-Math.PI/2,mode:"down",duration:300,age:26,landed:true,matSafeUntil:0});
    cmd={...ground[base],x:turn?dir:0};stage=pull?"apron":"down";
  }else if(family==="post"){
    Object.assign(f,{mode:"perched",age:25,duration:180,x:-5.38,z:dir*3.95});
    f.angle=Math.atan2(-f.x,-f.z);
    cmd={act:base,guard:turn};stage="perched";
  }else if(family==="defense"){
    Object.assign(p,{mode:"attack",age:12,duration:30,action:"jab",target:f.slot,hit:true,strikeKey:"P"});
    f.guardContact={parry:true,t:0,until:26,attacker:p.slot,side:dir,force:.54};
    cmd=replies[key];stage="return";
  }else if(family==="run"){
    const sprint=/running_uppercut|diving_forearm|rebound|runway_kick|pendulum_sweep/.test(key);
    if(sprint){
      Object.assign(f,{runTicks:24,speed:4.2,vx:4*Math.sin(theta),vz:4*Math.cos(theta)});
      if(key==="running_uppercut")f.recentStrikes=["rebound"];
      cmd={act:/kick|sweep/.test(key)?"kick":"punch",run:true,x:.82,z:key==="pendulum_sweep"?dir*.84:0};
      stage="run";
    }else{
      const rush=/jetstream|meteor|canyon/.test(key);
      Object.assign(f,{mode:"jump",age:key==="canyon_press"?15:7,duration:34,jumpRun:rush});
      cmd=key==="canyon_press"?{}:{act:key.endsWith("kick")?"kick":"punch",z:/comet|orbit/.test(key)?dir:0};
      stage=rush?"running jump":"jump";
    }
  }
  stepPair(cmd);
  return {m,f,p,stepPair,cmd,stage,id:variation(f)?.id??f.action};
}
const exclusions=[];
for(const ids of pairs)for(const seat of [0,1])for(const dir of [-1,1]){
  const picks=new Map();
  for(const family of ["throw","punch","kick"]){
    const wanted=new Set(Object.keys(book).filter(k=>book[k].family===family));
    for(let seed=1;seed<=24000 && wanted.size;seed++){
      const {id}=setup(ids,seat,dir,family,"",seed);
      if(wanted.delete(id))picks.set(id,seed);
    }
  }
  for(const [id,v] of Object.entries(book)){
    const row=ledger.entries[id],seed=picks.get(id)??535;
    for(let response=0;response<3;response++){
      const {m,f,p,stepPair,cmd,stage,id:selected}=setup(ids,seat,dir,v.family,v.key,seed);
      if(id!==selected){
        exclusions.push({id,selected,seat,dir,ids,response});continue;
      }
      const key=f.action,base=moves[key],def=actions[key];
      const wind=def?.contact??(f.mode==="throw"?f.duration:Math.round(base.anticipationDuration*60));
      row.route??={ids,seat,dir,seed,stage,cmd,move:key,contact:wind,end:f.duration,
        target:def?"mat":f.mode==="throw"?"paired":contactZone(key)};
      if(!response)row.directions.push(seed);
      const initial=m.serial;
      for(let t=1;t<Math.min(170,row.route.end+10) && !m.result;t++){
        let reply={};
        if(response===1)reply={guard:true};
        if(response===2)reply=def?t===4?{act:"action",x:dir}:{}:
          f.mode==="throw"?t===8?{act:"grapple"}:{}:
          t===Math.max(2,wind-6)?{act:"dodge",z:dir}:{z:dir};
        stepPair({},reply);
        for(const q of m.players)if(![q.hp,q.x,q.z,q.stamina,q.angle].every(Number.isFinite))throw Error("Invalid "+id);
      }
      const events=m.events.filter(e=>e.n>initial);
      const outcome=events.find(e=>e.outcome)?.outcome??events.find(e=>["grip","escape","reversal","throw","pull-out","drag","dive-hit","dive-miss"].includes(e.type))?.type??"no-contact";
      row.responses[outcome]=(row.responses[outcome]??0)+1;row.cases++;
    }
  }
}
const totals={cases:0,reached:0,complete:0,excluded:exclusions.length};
for(const row of Object.values(ledger.entries)){
  totals.cases+=row.cases;totals.reached+=Number(row.cases>0);totals.complete+=Number(row.cases===36);
}
ledger.totals=totals;
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(ledger,null,2)+"\n");
console.log(JSON.stringify({totals,exclusions:[...new Set(exclusions.map(e=>e.id+"=>"+e.selected))],
  noContact:Object.values(ledger.entries).filter(r=>r.responses["no-contact"]).map(r=>[r.key,r.responses])}));
assert.equal(totals.cases,3456);
