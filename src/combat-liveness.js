// src/combat-liveness.js
// Read-only, constant-space timing evidence. Never drive the match clock.
const names=['frame','input','authority','render'];
const progressNames=new Set(['authority','render']);
const fresh=()=>({samples:0,advances:0,maxGapMs:0,maxProgressGapMs:0,lastAt:null,lastTick:null,progressAt:null});
export function createCombatLiveness(){
 let active=false,since=null,lastAt=null,channels;
 function reset(){active=false;since=lastAt=null;channels=Object.fromEntries(names.map(name=>[name,fresh()]));}
 reset();
 function activity(on,at){
  if(!Number.isFinite(at)||(lastAt!==null&&at<lastAt))return;
  lastAt=at;
  if(!!on===active)return;
  if(active){
   for(const [name,c] of Object.entries(channels)){
    c.maxGapMs=Math.max(c.maxGapMs,at-(c.lastAt??since));
    if(progressNames.has(name))c.maxProgressGapMs=Math.max(c.maxProgressGapMs,at-(c.progressAt??since));
   }
  }
  active=!!on;since=active?at:null;
  for(const c of Object.values(channels))c.lastAt=c.lastTick=c.progressAt=null;
 }
 function sample(name,at,tick){
  if(!active||!Object.hasOwn(channels,name)||!Number.isFinite(at)||at<lastAt||
     (progressNames.has(name)&&(!Number.isFinite(tick)||tick<0)))return false;
  lastAt=at;
  const c=channels[name];
  c.maxGapMs=Math.max(c.maxGapMs,at-(c.lastAt??since));
  c.lastAt=at;c.samples++;
  if(progressNames.has(name)){
   c.maxProgressGapMs=Math.max(c.maxProgressGapMs,at-(c.progressAt??since));
   if(c.lastTick===null||tick>c.lastTick){c.advances++;c.progressAt=at;c.lastTick=tick;}
  }
  return true;
 }
 function report(at){
  const now=Number.isFinite(at)&&lastAt!==null?Math.max(at,lastAt):lastAt;
  return {active,channels:Object.fromEntries(names.map(name=>{
   const c=channels[name],gap=active?now-(c.lastAt??since):null;
   const noProgress=active&&progressNames.has(name)?now-(c.progressAt??since):null;
   return [name,{...c,ageMs:gap,progressAgeMs:noProgress,maxGapMs:Math.max(c.maxGapMs,gap??0),
    maxProgressGapMs:Math.max(c.maxProgressGapMs,noProgress??0)}];
  }))};
 }
 return {reset,activity,sample,report};
}
