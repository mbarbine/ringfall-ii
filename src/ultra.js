// src/ultra.js
// Local presentation only. The room protocol and the match engine never
// read a preference or accept a privileged command from this panel.
export const dials=[
  ["speed","Match speed",.55,1.25,.05,1],
  ["hands","Punch speed",.65,1.1,.01,1],
  ["slam","Slam slow motion",0,1.2,.05,0],
  ["shock","Impact shake",0,1.5,.05,.85],
  ["hitMix","Impact volume",0,1.6,.05,1.1],
  ["hold","Impact hold",0,1.5,.05,0],
  ["replay","Replay speed",.2,1.5,.05,.8],
  ["light","Exposure",.72,1.22,.01,.97],
  ["locks","Hair movement",0,1.5,.05,1],
  ["definition","Muscle definition",0,1.5,.05,1],
  ["veins","Vein detail",0,1.5,.05,.85],
  ["damp","Sweat",0,1.5,.05,1],
  ["distress","Fabric wear",0,1.5,.05,.88],
  ["bleed","Blood flow",0,2.5,.05,1.65],
  ["stains","Mat stains",0,2,.05,1.35],
  ["crowd","Crowd energy",0,1.5,.05,1.12],
  ["focus","Background blur",0,1.8,.05,1],
  ["grade","Film contrast",0,1.5,.05,1],
  ["rim","Backlight",.3,1.7,.05,1.12],
  ["lens","Replay framing",.78,1.16,.02,1]
];
export const kits=["shuffle","archive","classic","midnight","heritage"];
export function normalizeTuning(raw={}) {
  const v={};
  for(const [key,,lo,hi,,start] of dials){
    const n=raw?.[key];
    v[key]=Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):start;
  }
  v.kit=kits.includes(raw?.kit)?raw.kit:"shuffle";
  v.ink=raw?.ink!==false;
  v.surge=raw?.surge!==false;
  return v;
}
// Preserve intentional dial changes while migrating the old default
// slowdown values. A stored film preset keeps its non-default settings.
export function migrateCombatTuning(raw={}){
 const v={...raw};
 for(const [key,old] of [["hands",.87],["slam",1],["hold",1]])
   if(v[key]===old)delete v[key];
 return normalizeTuning(v);
}
export const studio=normalizeTuning();
export function wardrobe(seed,id,slot,choice=studio.kit) {
  if(choice!=="shuffle")return Math.max(0,kits.indexOf(choice)-1);
  let k=seed>>>0;
  for(const c of id)k=Math.imul(k^c.charCodeAt(0),16777619);
  k=Math.imul(k^(k>>>16),0x7feb352d);
  return ((k^(k>>>15)) + slot & 3);
}
export function localRate(m,base,slow,focus,tuning=studio) {
  if(!m || ["online","training"].includes(m.options.mode))return 1;
  const punching=m.players.some(f=>f.mode==="attack" && f.strikeKey==="P" && !f.flight ||
    f.mode==="grip" && /punch|hook|jab|uppercut/.test(f.inside?.id??""));
  const ramp=Math.max(.21,1-(1-slow)*tuning.slam);
  return base*tuning.speed*Math.min(ramp,focus,punching?tuning.hands:1);
}
export function toggleStreak(){
  let last=-Infinity,count=0;
  return time=>{
    count=time>=last && time-last<=1800?count+1:1;
    last=time;
    if(count===6){count=0;return true;}
    return false;
  };
}
export function installStudio(storage,changed) {
  const el=id=>document.getElementById(id), panel=el("studio");
  const sequence=toggleStreak();
  const saved=storage.get("studio-v2",null);
  Object.assign(studio,saved?normalizeTuning(saved):migrateCombatTuning(storage.get("studio-v1",{})));
  if(!saved)storage.set("studio-v2",studio);
  let cool=storage.get("ice",false)===true;
  function palette(){
    document.documentElement.dataset.theme=cool?"ice":"fire";
    for(const b of document.querySelectorAll("[data-theme-switch]")){
      b.textContent=cool?"◐  Ice":"◑  Fire";
      b.setAttribute("aria-pressed",String(cool));
      b.title="Theme · "+(cool?"Ice":"Fire");
    }
  }
  palette();
  const nodes=[];
  for(const [key,label,lo,hi,step] of dials){
    const row=document.createElement("label");
    const title=document.createElement("span");
    const input=document.createElement("input"),out=document.createElement("output");
    title.textContent=label;
    Object.assign(input,{id:"dial-"+key,type:"range",min:lo,max:hi,step});
    input.setAttribute("aria-label",label);
    input.oninput=()=>{studio[key]=input.valueAsNumber;refresh();};
    row.append(title,out,input);
    el("dials").append(row);
    nodes.push({input,out,key});
  }
  function refresh(write=true){
    for(const {input,out,key} of nodes) {
      input.value=studio[key];
      out.value=Math.round(studio[key]*100)+"%";
    }
    el("kit-choice").value=studio.kit;
    el("ink-choice").checked=studio.ink;
    el("surge-choice").checked=studio.surge;
    if(write){storage.set("studio-v2",studio);changed();}
  }
  el("kit-choice").onchange=e=>{studio.kit=e.target.value;refresh();};
  el("surge-choice").onchange=e=>{studio.surge=e.target.checked;refresh();};
  el("ink-choice").onchange=e=>{studio.ink=e.target.checked;refresh();};
  el("studio-reset").onclick=()=>{Object.assign(studio,normalizeTuning());refresh();};
  el("studio-film").onclick=()=>{
    Object.assign(studio,normalizeTuning({speed:.9,hands:.8,slam:1.1,shock:.65,hold:1.15,replay:.55,light:.94,lens:1.04}));
    refresh();
  };
  refresh(false);
  panel.addEventListener("keydown",e=>e.stopPropagation());
  el("studio-done").onclick=()=>panel.close();
  for(const button of document.querySelectorAll("[data-theme-switch]")){
    button.onclick=()=>{
      cool=!cool;
      palette();
      storage.set("ice",cool);
      if(sequence(performance.now())){refresh(false);panel.showModal();}
    };
  }
  panel.addEventListener("close",()=>changed());
}
