// Read sampled condition only. Seeking cannot drain reserve or age injuries.
import {balance,fighters} from "./league.js";
const clamp=(n,lo=0,hi=1)=>Math.min(hi,Math.max(lo,n));
const zones=["head","body","leg"];
export function fighterCondition(f) {
  const stat=(f.stats??fighters[f.id]?.stats)?.stamina;
  const cap=balance.stamina.baseCap+(Number.isFinite(stat)?stat:0)*balance.stamina.statScale;
  const reserve=clamp((Number.isFinite(f.stamina)?f.stamina:cap)/Math.max(1,cap));
  const breath=clamp(1-reserve/.50);
  let injury=null,load=.58;
  const regions={};
  for(const zone of zones) {
    const values=f.damageMap?.[zone];
    if(!Array.isArray(values))continue;
    let wear=0;
    for(const value of values)if(Number.isFinite(value))wear=Math.max(wear,value);
    regions[zone]=clamp(wear);
    if(wear<=load)continue;
    load=wear;
    injury={zone,side:(values[1]??0)>(values[0]??0)?"right":"left",wear:clamp(wear)};
  }
  const call=reserve<=.18?"Gassed":reserve<=.34?"Low reserve":"";
  const wounded=injury?(injury.zone==="head"?"Head hurt":injury.zone==="body"?"Body hurt":injury.side==="left"?"Left leg hurt":"Right leg hurt"):"";
  return {reserve,breath,injury,regions,caption:call&&wounded?call+" · "+wounded:call||wounded};
}

// Only stationary, unguarded recovery poses; grip/contact transforms win.
export function conditionBreath(actor,f,tick) {
  if(actor.lightRig || f.mode!=="ready" || f.eliminated || f.guard ||
     f.exploring || f.salute || (f.reaction && tick-f.reaction.t<18) || (actor.motion?.travel??0)>.11)return;
  const {breath,injury}=fighterCondition(f);
  if(!actor.bones.chest)return;
  // Ease out as the wrestler starts moving. A changing reserve must not
  // multiply the absolute match clock and shift the breathing phase.
  const travel=clamp((actor.motion?.travel??0)/.11);
  const still=1-travel*travel*(3-2*travel);
  const weight=breath*breath*still;
  const wave=.5+.5*Math.sin(tick*.098+(f.slot??0)*1.63);
  const sore=injury?still*clamp((injury.wear-.58)/.42):0;
  const side=injury?.side==="left"?-1:1;
  actor.bones.chest.rotateX(weight*(.035+.042*wave)+(injury?.zone==="body"?.075*sore:0));
  actor.bones.chest.rotateZ(injury?.zone==="body"?side*.035*sore:0);
  actor.bones.head?.rotateX(-weight*(.012+.020*wave)+(injury?.zone==="head"?.045*sore:0));
  actor.bones.chest.updateWorldMatrix(false,true);
}
