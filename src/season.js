import {fighters,roster,venues} from "./league.js";
import {tactic} from "./chain.js";

const houses=["yard","backstage","turkey_dome","underground"];
const pool=roster.filter(f=>!f.id.endsWith("_young") && f.id!=="mike");
const count=(value,max=1000000)=>Number.isFinite(value)?Math.max(0,Math.min(max,Math.trunc(value))):0;
const known=(table,key)=>typeof key==="string"&&Object.hasOwn(table,key);
const object=value=>value&&typeof value==="object"&&!Array.isArray(value);
const memory=value=>Object.fromEntries(["guard","grip","strike"].map(k=>[k,
  Number.isFinite(value?.[k])?Math.max(0,Math.min(1,value[k])):0]));
export function readSeason(record){
 const rivals={},venueHistory={};
 for(const [id,row] of Object.entries(object(record?.rivals)?record.rivals:{})){
  if(!known(fighters,id)||!object(row))continue;
  rivals[id]={wins:count(row.wins),losses:count(row.losses),heat:count(row.heat),memory:memory(row.memory)};
 }
 for(const [id,row] of Object.entries(object(record?.venueHistory)?record.venueHistory:{})){
  if(!known(venues,id)||!object(row))continue;
  venueHistory[id]={wins:count(row.wins),losses:count(row.losses),draws:count(row.draws)};
 }
 return {bouts:count(record?.bouts),points:count(record?.points,6),titles:count(record?.titles),
  streak:count(record?.streak),champion:record?.champion===true,defenses:count(record?.defenses),
  rivals,venueHistory,last:known(fighters,record?.last)?record.last:null};
}
export function bookings(id,s){
  s=readSeason(s);
  const field=pool.filter(f=>f.id!==id);
  const title=s.champion||s.points>=6;
  const rival=Object.keys(s.rivals).filter(k=>field.some(f=>f.id===k)).sort((a,b)=>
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
  if(s.bouts!==booking.round||!m.result||!Array.isArray(booking.ids)||
    m.players[0]?.id!==booking.ids[0]||m.players[1]?.id!==booking.ids[1]||
    ![0,1,null].includes(m.result.winner)||m.options?.venue!==booking.venue||m.options?.format!==booking.format)return s;
  const win=m.result.winner===0,loss=m.result.winner===1;
  const opponent=m.players[1],key=opponent.id;
  const rivals={...s.rivals},previous=rivals[key]??{wins:0,losses:0,heat:0};
  const scouting=memory(opponent.scout);
  for(const k of Object.keys(scouting)){
    const prior=previous.memory?.[k];
    scouting[k]=Math.round(100*(Number.isFinite(prior)?prior*.44+scouting[k]*.56:scouting[k]*.65))/100;
  }
  rivals[key]={wins:previous.wins+Number(win),losses:previous.losses+Number(loss),
    heat:previous.heat+(loss?4:2)+(Math.abs(m.players[0].hp-opponent.hp)<18?2:0),memory:scouting};
  const venueHistory={...s.venueHistory},record=venueHistory[booking.venue]??{wins:0,losses:0,draws:0};
  venueHistory[booking.venue]={wins:record.wins+Number(win),losses:record.losses+Number(loss),draws:record.draws+Number(!win&&!loss)};
  return {...s,rivals,venueHistory,bouts:s.bouts+1,last:key,streak:win?s.streak+1:0,
    champion:booking.title&&(win||(!loss&&s.champion)),titles:s.titles+Number(booking.title&&win&&!s.champion),
    defenses:s.defenses+Number(s.champion&&win),points:booking.title?(loss?2:win?0:6):Math.max(0,Math.min(6,s.points+(win?booking.points:loss?-1:0)))};
}
export function seasonLine(s){
  return [s.champion?"Defending champion":s.points>=6?"Title shot earned":s.points+"/6 title points",
    s.titles+" titles",s.defenses+" defenses",s.streak+" straight wins",
    Object.keys(s.venueHistory??{}).length+"/"+Object.keys(venues).length+" venues fought"].join(" · ");
}
