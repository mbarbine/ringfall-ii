import {fighters,roster} from "./league.js";
import {tactic} from "./chain.js";

const houses=["yard","backstage","turkey_dome","underground"];
const pool=roster.filter(f=>!f.id.endsWith("_young") && f.id!=="mike");
export function readSeason(record){
  return {bouts:Math.max(0,Math.trunc(record?.bouts||0)),points:Math.max(0,Math.min(6,Math.trunc(record?.points||0))),
    titles:record?.titles||0,streak:record?.streak||0,champion:!!record?.champion,defenses:record?.defenses||0,
    rivals:record?.rivals??{},last:record?.last??null};
}
export function bookings(id,s){
  const field=pool.filter(f=>f.id!==id);
  const title=s.champion||s.points>=6;
  const rival=Object.keys(s.rivals).filter(k=>k!==id&&fighters[k]).sort((a,b)=>
    s.rivals[b].heat-s.rivals[a].heat||a.localeCompare(b))[0];
  const headliner=title?(rival??field[0].id):field[(s.bouts*3+1)%field.length].id;
  const alternative=field.filter(f=>f.id!==headliner);
  const other=rival&&rival!==headliner?rival:alternative[(s.bouts*7+4)%alternative.length].id;
  return (title?[headliner]:[headliner,other]).map((foe,i)=>{
    const veteran=s.rivals[foe],format=title?"best-of-three":i?["brawl","ironman","sprint"][s.bouts%3]:"standard";
    return {mode:"singles",ids:[id,foe],venue:title?"dome":houses[(s.bouts+i)%4],
      format,difficulty:title||i?"hard":s.bouts?"normal":"rookie",scouting:veteran?.memory,
      title,points:i?3:2,round:s.bouts};
  });
}
export function bookingLabel(card,s){
  const foe=fighters[card.ids[1]],history=s.rivals[foe.id];
  const stakes=card.title?(s.champion?"Title defense":"Title shot"):"+"+card.points+" points";
  const rules={standard:"One fall",ironman:"Iron Man",brawl:"Brawl",sprint:"Sprint","best-of-three":"Best of three"};
  return [foe.name,tactic(foe.stats),rules[card.format],stakes,history&&history.wins+"W "+history.losses+"L"].filter(Boolean).join(" · ");
}
export function finishSeason(s,booking,m){
  if(s.bouts!==booking.round||!m.result||m.players[1].id!==booking.ids[1])return s;
  const win=m.result.winner===0,loss=m.result.winner===1;
  const opponent=m.players[1],key=opponent.id;
  const rivals={...s.rivals},previous=rivals[key]??{wins:0,losses:0,heat:0};
  const memory={};
  for(const k of ["guard","grip","strike"])memory[k]=Math.round(65*opponent.scout[k])/100;
  rivals[key]={wins:previous.wins+Number(win),losses:previous.losses+Number(loss),
    heat:previous.heat+(loss?4:2)+(Math.abs(m.players[0].hp-opponent.hp)<18?2:0),memory};
  return {...s,rivals,bouts:s.bouts+1,last:key,streak:win?s.streak+1:0,
    champion:booking.title&&(win||(!loss&&s.champion)),titles:s.titles+Number(booking.title&&win&&!s.champion),
    defenses:s.defenses+Number(s.champion&&win),points:booking.title?(loss?2:win?0:6):Math.max(0,Math.min(6,s.points+(win?booking.points:loss?-1:0)))};
}
export function seasonLine(s){
  return [s.champion?"Defending champion":s.points>=6?"Title shot earned":s.points+"/6 title points",
    s.titles+" titles",s.defenses+" defenses",s.streak+" straight wins"].join(" · ");
}
