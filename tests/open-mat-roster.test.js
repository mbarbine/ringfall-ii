import test from "node:test";
import assert from "node:assert/strict";
import {roster} from "../src/league.js";
import {createMatch,stepMountPractice} from "../src/simulation.js";
import {openMatSeat,openMatPartner} from "../src/open-mat-drill.js";

const ids=roster.map(x=>x.id);
const modes=["passive","guard","escape","defend"];
function run(rider,defender,mode) {
 const m=createMatch({ids:[rider,defender],venue:"dome",seed:17,closeStart:true,
   rules:39,mode:"training",drill:"mat"});
 const seat=openMatSeat(mode),[a,p]=m.players;
 const inMode=(user={})=>{
   const before=JSON.stringify(m);
   const partner=openMatPartner(m,mode);
   assert.equal(JSON.stringify(m),before,"partner mutated authoritative state");
   stepMountPractice(m,{[seat]:user,[1-seat]:partner});
 };
 if(seat===0)inMode({act:"punch",guard:true,pressId:1});
 else inMode({guard:true});
 assert.equal(a.matPlay?.id,"mount","Guard + Punch did not reach the mount");
 assert.equal(a.mode,"mat");
 assert.equal(p.mode,"grounded");
 for(let n=0;n<45&&!a.matPlay?.landed;n++)inMode({guard:seat===1});
 assert.equal(a.matPlay?.landed,true);
 const pounce=m.events.find(e=>e.move==="mount"&&e.outcome);
 assert.equal(pounce?.outcome,seat===1?"block":"hit","initial pounce contact");
 if(mode==="escape"){
   for(let n=0;n<50&&a.mode==="mat";n++)inMode();
   assert.ok(m.events.some(e=>e.mat&&e.type==="escape"&&e.slot===1&&e.target===0),"escape partner did not clear the mount");
   return;
 }
 if(seat===0)inMode({act:"punch",pressId:2});
 for(let n=0;n<58&&!m.events.some(e=>/^mat_(left|right)$/.test(e.move)&&e.outcome);n++)inMode({guard:seat===1});
 const strike=m.events.find(e=>/^mat_(left|right)$/.test(e.move)&&e.outcome);
 assert.equal(strike?.outcome,mode==="passive"?"hit":"block","mounted follow-up");
 if(seat===1){
   inMode({act:"grapple",pressId:1});
   assert.ok(m.events.some(e=>e.mat&&e.type==="escape"&&e.slot===1&&e.target===0),"player escape did not clear the mount");
 }
 else{
   inMode({act:"dodge",pressId:3});
   assert.ok(m.events.some(e=>e.label==="Dismounted"),"player did not dismount");
 }
}
test("all ordered built-in Open Mat pairings reach real mount and defend outcomes",()=>{
 assert.equal(ids.length,23);
 const failures=[];
 for(const a of ids)for(const p of ids)for(const mode of modes)
   try{run(a,p,mode);}catch(error){failures.push(a+" → "+p+" · "+mode+": "+error.message);}
 assert.equal(failures.length,0,failures.slice(0,24).join("\n"));
});
