// src/combat-liveness.js
// Read-only, constant-space timing evidence. Never drive the match clock.
const names=['frame','input','authority','render'];
const progressNames=new Set(['authority','render']);
const openingNames=['frame','input','render'];
const validTick=tick=>Number.isSafeInteger(tick)&&tick>=0;
// sampleFrame interpolates pose time; heartbeat accepts the real render
// sample, but progress remains a whole-tick watermark.
const validRenderTick=tick=>Number.isFinite(tick)&&tick>=0&&tick<=Number.MAX_SAFE_INTEGER;
const openingChannel=()=>({samples:0,maxGapMs:0,lastAt:null});
const stageNames=['simulation','render','hud','input','audio','haptics','diagnostics','other'];
const freshStage=()=>({samples:0,maxElapsedMs:0,maxSelfMs:0,maxSelfAtMs:null,maxSelfStage:null});
const freshStages=()=>Object.fromEntries(stageNames.map(name=>[name,freshStage()]));
const fresh=()=>({samples:0,advances:0,maxGapMs:0,maxProgressGapMs:0,lastAt:null,lastTick:null,progressAt:null});
export function createCombatLiveness({now=()=>performance.now()}={}){
 let active=false,opening=false,since=null,lastAt=null,channels,stages,openingStages,openingChannels,openingSince=null,span=null,stageEnd=null,epoch=0,admittedAuthority=null,observedAuthority=null;
 const readClock=()=>{try{const value=now();return Number.isFinite(value)?value:NaN;}catch{return NaN;}};
 function reset(){
  active=opening=false;since=lastAt=openingSince=null;span=null;stageEnd=null;admittedAuthority=observedAuthority=null;epoch++;
  channels=Object.fromEntries(names.map(name=>[name,fresh()]));
  stages=freshStages();openingStages=freshStages();
  openingChannels=Object.fromEntries(openingNames.map(name=>[name,openingChannel()]));
 }
 reset();
 // Direct suspension is used by pause, visibility and graphics-loss handlers.
 // Keep an identified match's watermark until replacement or reset.
 function activity(on,at){setActivity(on,at,false,observedAuthority!=null);}
 function setActivity(on,at,observeOpening,preserveTick=false){
  if(!Number.isFinite(at)||(lastAt!==null&&at<lastAt))return;
  lastAt=at;
  const nextActive=!!on,nextOpening=!nextActive&&!!observeOpening;
  if(nextActive===active&&nextOpening===opening)return;
  if(active){
   for(const [name,c] of Object.entries(channels)){
    c.maxGapMs=Math.max(c.maxGapMs,at-(c.lastAt??since));
    if(progressNames.has(name))c.maxProgressGapMs=Math.max(c.maxProgressGapMs,at-(c.progressAt??since));
   }
  }
  if(opening)for(const c of Object.values(openingChannels))
   c.maxGapMs=Math.max(c.maxGapMs,at-(c.lastAt??openingSince));
  active=nextActive;opening=nextOpening;since=active?at:null;openingSince=opening?at:null;stageEnd=null;epoch++;
  for(const c of Object.values(openingChannels))c.lastAt=null;
  for(const c of Object.values(channels)){
   c.lastAt=c.progressAt=null;
   if(!preserveTick)c.lastTick=null;
  }
 }
 // A deliberately idle tick-zero opening is not a stalled authority clock.
 // Only an admitted simulation step opens observation before tick one.
 // Local matches retain object identity by default. A room observer must pass
 // an admitted, stable authority epoch, never the replaceable snapshot object.
 function matchActivity(match,eligible,at,admitFirstStep=false,authorityIdentity=match){
  if(!Number.isFinite(at)||(lastAt!==null&&at<lastAt))return;
  // A replacement authority owns a new tick namespace even when both
  // matches are live. Close the old observation epoch before re-admission.
  const identity=authorityIdentity??match;
  if(observedAuthority!==identity){
   // An anonymous diagnostic interval is also a different tick namespace.
   // Close its service ages and in-flight stages before identifying a match.
   if(observedAuthority!=null||active||opening)setActivity(false,at,false);
   for(const c of Object.values(channels))c.lastTick=null;
   observedAuthority=identity;
  }
  if(admittedAuthority!==identity)admittedAuthority=null;
  // A live authority cannot become a deliberate opening merely because its
  // tick regresses or becomes invalid. Preserve its progress watermark until
  // replacement or reset; a pause excludes inactive time, not tick identity.
  if(eligible&&match&&identity!=null&&validTick(match.tick)&&(match.tick>0||admitFirstStep))admittedAuthority=identity;
  // With an explicitly identified and admitted room, an eligible missing
  // snapshot is missing evidence, not a new match or an intentional pause.
  const running=!!eligible&&identity!=null&&admittedAuthority===identity;
  // Observe completed synchronous desk-to-bell work without counting idle
  // opening time as a gap in the admitted combat authority.
  // A known room's opening remains observable while a snapshot is missing
  // or malformed. Only explicit suspension, replacement or valid admission
  // ends that opening. Keep the default local object semantics unchanged.
  const retainOpening=opening&&identity!=null&&authorityIdentity!==match&&!validTick(match?.tick);
  setActivity(running,at,!!eligible&&!running&&(match?.tick===0||retainOpening),true);
 }
 function sample(name,at,tick){
  // The desk may deliberately hold authority at tick zero. Frame, input and
  // render service must still be observable; never demand advancing poses.
  if(opening){
   if(!Object.hasOwn(openingChannels,name)||!Number.isFinite(at)||at<lastAt||
      (name==='render'&&!validRenderTick(tick)))return false;
   lastAt=at;
   const c=openingChannels[name];
   c.maxGapMs=Math.max(c.maxGapMs,at-(c.lastAt??openingSince));
   c.lastAt=at;c.samples++;
   return true;
  }
  if(!active||!Object.hasOwn(channels,name)||!Number.isFinite(at)||at<lastAt||
     (name==='authority'&&!validTick(tick))||(name==='render'&&!validRenderTick(tick)))return false;
  lastAt=at;
  const c=channels[name];
  c.maxGapMs=Math.max(c.maxGapMs,at-(c.lastAt??since));
  c.lastAt=at;c.samples++;
  if(progressNames.has(name)){
   if(name==='render')tick=Math.floor(tick);
   c.maxProgressGapMs=Math.max(c.maxProgressGapMs,at-(c.progressAt??since));
   if(c.lastTick===null||tick>c.lastTick){c.advances++;c.progressAt=at;c.lastTick=tick;}
  }
  return true;
 }
 // Completed synchronous work only; external heartbeat gaps remain separate.
 // Nested stages subtract their inclusive duration from their parent so audio
 // running inside the HUD cannot be misreported as HUD-exclusive work.
 function measureStage(name,operation){
  if(!active&&!opening)return operation();
  const parent=span;
  const started=readClock();
  // Inherit admission, not accumulated validity: an impossible enclosing
  // start cannot authenticate descendants, but a later ordered sibling can.
  const nested=parent?.epoch===epoch;
  // Stage clocks share the accepted observation timeline. A regressing
  // clock cannot attribute work before the latest heartbeat or admission.
  const admitted=Number.isFinite(started)&&started>=lastAt&&(nested
   ?parent.admitted&&started>=parent.lastChildEnd
   :stageEnd===null||started>=stageEnd);
  const current={epoch,childMs:0,lastChildEnd:started,recordedEnd:null,admitted,valid:admitted};
  span=current;
  try{return operation();}
  finally{
   const ended=readClock(),elapsed=ended-started;
   if(span===current)span=parent;
   if(current.epoch===epoch){
    const valid=Number.isFinite(elapsed)&&elapsed>=0&&current.valid&&
     ended>=lastAt&&ended>=current.lastChildEnd&&current.childMs<=elapsed;
    if(parent?.epoch===epoch){
     if(valid){parent.childMs+=elapsed;parent.lastChildEnd=parent.recordedEnd=ended;}
     else{
      parent.valid=false;
      // A failed enclosing span cannot erase its completed descendants.
      // Retain their watermark, not an unverified start or end of the span.
      if(current.recordedEnd!==null){
       parent.lastChildEnd=Math.max(parent.lastChildEnd,current.recordedEnd);
       parent.recordedEnd=parent.lastChildEnd;
      }
     }
    }else if(valid||current.recordedEnd!==null){
     // Independent root intervals share the epoch watermark. An invalid
     // root retains only the end of a successfully recorded descendant.
     stageEnd=valid?ended:current.recordedEnd;
    }
    if(valid){
     // Completed work is clock evidence, not a service or progress heartbeat.
     lastAt=ended;
     const bucket=(opening?openingStages:stages)[stageNames.includes(name)?name:'other'];
     const self=Math.max(0,elapsed-current.childMs);
     bucket.samples++;bucket.maxElapsedMs=Math.max(bucket.maxElapsedMs,elapsed);
     if(bucket.maxSelfAtMs===null||self>bucket.maxSelfMs){
      bucket.maxSelfMs=self;bucket.maxSelfAtMs=started;bucket.maxSelfStage=typeof name==='string'?name.slice(0,80):'unknown';
     }
    }
   }
  }
 }
 function report(at){
  const now=Number.isFinite(at)&&lastAt!==null?Math.max(at,lastAt):lastAt;
  return {active,opening,openingChannels:Object.fromEntries(openingNames.map(name=>{
   const c=openingChannels[name],gap=opening?now-(c.lastAt??openingSince):null;
   return [name,{...c,ageMs:gap,maxGapMs:Math.max(c.maxGapMs,gap??0)}];
  })),stages:Object.fromEntries(stageNames.map(name=>[name,{...stages[name]}])),
   openingStages:Object.fromEntries(stageNames.map(name=>[name,{...openingStages[name]}])),channels:Object.fromEntries(names.map(name=>{
   const c=channels[name],gap=active?now-(c.lastAt??since):null;
   const noProgress=active&&progressNames.has(name)?now-(c.progressAt??since):null;
   return [name,{...c,ageMs:gap,progressAgeMs:noProgress,maxGapMs:Math.max(c.maxGapMs,gap??0),
    maxProgressGapMs:Math.max(c.maxProgressGapMs,noProgress??0)}];
  }))};
 }
 return {reset,activity,matchActivity,sample,measureStage,report};
}
