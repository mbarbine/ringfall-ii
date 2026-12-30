import {roster} from "./league.js";
import {builds} from "./creations.js";
import {motion} from "./motion.js";
import {royals} from "./royal-card.js";
import {arenaSeat,fallbackPortrait} from "./gpu-arena-cast.js";

export function mountArenaCast($,option){
 const seats=["player","rival"].map((key,index)=>{
  const pick=$(key),editor=$(key+"-custom"),side=index?"right":"left",image=$(side+"-portrait");
  const field=id=>$(key+"-"+id);
  const defaults=index?{base:"dale",motion:"dale",color:"#105475",trim:"#a0e9ff"}:
   {base:"chad",motion:"chad",color:"#8b2531",trim:"#ffd589"};
  for(const f of roster){
   option(key,f.id,f.name);
   option(key+"-base",f.id,f.name);
   option(key+"-motion",f.id,motion[f.id].name+" · "+f.name);
  }
  for(const [role,design] of Object.entries(royals))option(key,role,design.name);
  option(key,"custom","Create local wrestler…");
  for(const id of Object.keys(builds))option(key+"-build",id,id[0].toUpperCase()+id.slice(1));
  const fields=["name","base","motion","build","color","trim"];
  let imageUrl=null;
  function reset(){
   pick.value=defaults.base;
   field("name").value="";field("build").value="technician";
   for(const [id,value] of Object.entries(defaults))field(id).value=value;
  }
  reset();
  function refresh(submit=false){
   const local=pick.value==="custom";
   editor.hidden=!local;editor.disabled=!local;
   const draft=local?Object.fromEntries(fields.map(id=>[id,field(id).value])):null;
   const seat=arenaSeat(pick.value,draft);
   if(local){
    const stats=builds[draft.build];
    field("attributes").textContent=Object.entries(stats??{}).filter(([,value])=>value)
     .map(([stat,value])=>stat+" "+(value>0?"+":"")+value).join(" · ");
    field("color-value").textContent=draft.color;field("trim-value").textContent=draft.trim;
   }
   const invalid=local&&!seat&&(submit||draft.name.length>0);
   field("name").setAttribute("aria-invalid",String(invalid));
   field("error").hidden=!invalid;
   if(!seat&&submit)(local?field("name"):pick).focus();
   const name=seat?.name??(index?"Local opponent":"Local player");
   $(side+"-name").textContent=name;
   $(index?"r-name":"p-name").textContent=name;
   const preview=seat??(local?arenaSeat(draft.base):null);
   const url=preview?.url??fallbackPortrait;
   if(imageUrl!==url){
    imageUrl=url;image.hidden=false;
    image.onerror=()=>{
     if(image.getAttribute("src")===fallbackPortrait){image.hidden=true;return;}
     image.style.objectPosition="center";image.src=fallbackPortrait;
    };
    image.src=url;
   }
   // The Bandits share a photo but bill opposite sides of the same image.
   image.style.objectPosition=image.getAttribute("src")===fallbackPortrait?"center":preview?.position??"center";
   return seat;
  }
  const update=()=>{if(!$("booking").disabled)refresh();};
  pick.onchange=update;
  for(const id of fields)field(id).oninput=field(id).onchange=update;
  field("clear").onclick=()=>{
   if($("booking").disabled)return;
   reset();refresh();pick.focus();
  };
  refresh();
  return refresh;
 });
 return {
  booking(){
   const choices=[];
   for(const read of seats){
    const seat=read(true);
    if(!seat)return null;
    choices.push(seat);
   }
   return {ids:choices.map(s=>s.id),designs:choices.map(s=>s.design),localSeats:choices.map(s=>s.local)};
  }
 };
}
