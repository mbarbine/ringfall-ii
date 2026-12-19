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
  const {breath}=fighterCondition(f);
  if(!breath || !actor.bones.chest)return;
  const weight=breath*breath;
  const wave=.5+.5*Math.sin(tick*(.127+.035*breath)+(f.slot??0)*1.63);
  actor.bones.chest.rotateX(weight*(.055+.062*wave));
  actor.bones.head?.rotateX(-weight*(.020+.034*wave));
  actor.bones.chest.updateWorldMatrix(false,true);
}
