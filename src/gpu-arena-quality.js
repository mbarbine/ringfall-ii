// The Arena lab owns its drawing buffer. A tier is a ceiling, and the capture
// buffer is allocated only while the live clock is stopped.
import {resolutionDecision} from "./phase-maturity.js";
const tier=(label,quality,width,density,antialias,film=false)=>
 Object.freeze({label,quality,width,density,antialias,film});

export const profiles=Object.freeze({
 compatibility:tier("Compatibility","performance",720,1,false),
 performance:tier("Performance","performance",1024,1,false),
 balanced:tier("Balanced","auto",1280,1.25,true),
 cinematic:tier("Cinematic","cinema",1920,1.75,true,true),
 ultra:tier("Ultra","cinematic",2560,2.25,true,true),
 capture:tier("Capture / Film Studio","cinematic",3840,3,true,true)
});

export function selectProfile(requested,{coarse=false,cores=0,memory=0}={}){
 if(Object.hasOwn(profiles,requested))return requested;
 if(memory>0&&memory<=2||cores>0&&cores<=2)return "compatibility";
 if(coarse||memory>0&&memory<=4||cores>0&&cores<=4)return "performance";
 return "balanced";
}

// Keep 16:9 exact, including odd CSS widths and fractional scale. The same
// function feeds real play and the two backends of the benchmark.
export function arenaDimensions(profile,width,scale=1,still=false,maxSide=4096){
 const p=profiles[profile]??profiles.balanced;
 const css=Number.isFinite(width)&&width>0?Math.max(320,width):960;
 const factor=Number.isFinite(scale)?Math.max(.5,Math.min(1,scale)):1;
 const cap=Math.min(p.width,Number.isFinite(maxSide)?Math.max(16,maxSide):4096);
 const target=profile==="capture"?(still?cap:Math.min(1920,css*1.75)):Math.min(cap,css*p.density);
 const blocks=Math.max(1,Math.floor(Math.min(cap,target*(still?1:factor))/16));
 return [blocks*16,blocks*9];
}

export function safeForResize(match){
 return !!match&&match.phase==="live"&&!match.lock&&!match.pin&&!match.standCount&&
  match.players.every(p=>p.mode==="ready"&&!p.action&&!p.buffer&&!p.pendingPresses?.length)&&
  !match.events.some(e=>match.tick-e.t<30);
}

export class ArenaPacing{
 constructor(){this.scale=1;this.reset();}
 reset(){
  this.window??=[];this.window.length=0;this.pending=null;this.recovery=0;this.cooldown=0;
 }
 observe(interval,match,enabled){
  if(!enabled){
   this.reset();
   if(this.scale===1)return null;
   this.scale=1;return {tick:match.tick,scale:1,reason:"manual"};
  }
  if(!Number.isFinite(interval)||interval<=0||interval>1000){this.reset();return null;}
  if(this.cooldown>0){this.cooldown--;return null;}
  this.window.push(interval);
  if(this.window.length===120){
   const next=resolutionDecision(this.scale,this.window);
   this.window.length=0;
   this.recovery=next>this.scale?this.recovery+1:0;
   // One bad window can ease pressure. Returning needs sustained headroom.
   this.pending=next<this.scale||this.recovery>=3?next:null;
  }
  if(this.pending==null||!safeForResize(match))return null;
  this.scale=this.pending;
  const reason=this.recovery?"headroom":"pressure";
  this.reset();
  this.cooldown=reason==="pressure"?60:240;
  return {tick:match.tick,scale:this.scale,reason};
 }
}
