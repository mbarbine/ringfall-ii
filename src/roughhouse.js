// src/roughhouse.js
// Action names cross the room boundary. The choice and direction stay on the
// match clock. Do not let rendering cadence or a different client pick a cast.
import {launches} from "./breakaway.js";
import {unleashedThrows} from "./unleashed-moves.js";
export const directActions=["kung","smack","slam","drag","fly"];
export const roughHands=[
  [
    ["crane_high_kick","Crane Snap","high_kick",9,13,8,9,-.126,.11,.22,-.055,.2,"snap","flick"],
    ["bamboo_high_slap","Bamboo Switch","high_punch",6,11,5,6,.202,.054,.19,.008,.24,"turn","flick"],
    ["jade_side_kick","Jade Piston","side_kick",11,14,9,11,.132,-.208,-.32,-.047,-.142,"push","stutter"]
  ],[
    ["halo_crescent_kick","Halo Crescent","crescent_kick",13,17,11,12,.32,.177,.47,-.123,.29,"turn","sail"],
    ["windmill_high_slap","Windmill Slap","high_punch",8,13,6,8,-.25,.101,-.31,-.071,-.24,"turn","skim"]
  ],[
    ["vine_sweep_kick","Vine Sweep","sweep_kick",10,14,8,8,.278,.085,.351,-.127,.24,"trip","switch"],
    ["collar_high_slap","Collar Snap","high_punch",6,10,5,6,-.18,-.063,-.18,-.084,-.168,"snap","flick"]
  ],[
    ["switch_high_kick","Switchblade Heel","high_kick",12,16,10,12,.21,-.213,-.22,.049,.21,"lift","skip"],
    ["redline_high_slap","Redline Backhand","high_punch",8,14,7,9,.274,.132,.44,-.062,.303,"snap","skip"]
  ]
];
// Entry, peak height, cast angle and hand placement are shared by both rigs.
export const roughThrows=[
  [
    ["falls_cutter","Falls Cutter","cutter",40,15,.39,.123,.52,.14,-1,.71,1.14,"collar"],
    ["eagle_suplex","Eagle Arch","suplex",55,18,.58,.165,-.34,.28,1,.26,1.46,"bridge"]
  ],[
    ["turntable_whirl","Turntable","f5_whirlwind",61,18,.51,.24,-.63,.26,-1,1.12,1.53,"rack"],
    ["circuit_destroyer","Full Circuit","canadian_destroyer",58,19,.38,.21,.48,.14,1,-.54,1.28,"waist"]
  ],[
    ["tide_side_toss","Riptide","side_toss",47,16,.42,.182,.351,.19,1,.98,1.36,"sleeve"],
    ["overpass_gutwrench","Overpass","gutwrench",57,19,.53,.235,-.41,.265,-1,-.37,1.43,"waist"]
  ],[
    ["crater_spinebuster","Crater Drop","spinebuster",45,18,.54,.21,.337,.245,-1,-.28,1.28,"seat"],
    ["freight_press","Freight Elevator","gorilla_press_slam",63,20,.49,.31,-.39,.38,1,.36,1.65,"seat"]
  ]
];

const kicks=["crane_high_kick","jade_side_kick","halo_crescent_kick","vine_sweep_kick","switch_high_kick"];
const smacks=["bamboo_high_slap","windmill_high_slap","collar_high_slap","redline_high_slap"];
const slams=roughThrows.flat().map(move=>move[0]);
const choose=(bank,recent,seed)=>{
  const open=bank.filter(id=>!recent?.slice(-2).includes(id));
  const from=open.length?open:bank;
  return from[(seed>>>0)%from.length];
};
const roll=(m,f,n)=>Math.imul((m.options.seed^Math.imul(f.slot+1,199)^Math.imul(n+1,661))>>>0,0x9e3779b1)>>>8;
const flyers=Object.keys(launches);
export function launchCall(m,f,{x,z}) {
  if(Math.abs(x)>=.48 && Math.abs(z)>=.48)return flyers[z<0?4:5];
  if(Math.abs(z)>=.48)return flyers[z<0?0:1];
  if(Math.abs(x)>=.48)return flyers[x<0?2:3];
  const available=flyers.filter(id=>launches[id][5]<=f.stamina);
  return choose(available.length?available:flyers,f.recentStrikes,roll(m,f,f.chain+f.kicks+m.tick));
}
export function handCall(m,f,input,book) {
  const {x,z}=input;
  const slap=input.act==="smack",bank=slap?smacks:kicks;
  if(Math.max(Math.abs(x),Math.abs(z))>=.48) {
    if(Math.abs(z)>=Math.abs(x))return bank[z<0?0:slap?2:3];
    return bank[x<0?slap?1:2:slap?3:1];
  }
  const affordable=book?bank.filter(id=>book[id].staminaCost<=f.stamina):bank;
  return choose(affordable.length?affordable:bank,f.recentStrikes,roll(m,f,f.chain+f.kicks));
}
export function slamCall(m,f,input) {
  const {x,z}=input;
  if(Math.max(Math.abs(x),Math.abs(z))>=.48) {
    const side=Math.abs(x)>=.48,depth=Math.abs(z)>=.48;
    if(side && depth)return slams[z<0?x<0?3:7:x<0?5:0];
    return slams[side?x<0?2:4:z<0?1:6];
  }
  const bank=m.version>=39?[...slams,...unleashedThrows.flat().map(row=>row[0])]:slams;
  return choose(bank,f.recentThrows,roll(m,f,f.throws));
}

// Push off as soon as the stick changes sign. Brake harder than the initial
// drive, so a short release stops the feet without gliding past the rival.
export function acceleration(f,input,mag) {
  if(!mag)return .61;
  const reverse=f.vx*input.x+f.vz*input.z<-.2;
  return reverse?.72:input.run?.48:.54;
}
