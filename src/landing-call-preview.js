// Read-only HUD forecast of the current throw's endpoint. The existing
// command queue and ground-move checks remain authoritative at landing.
import {landingArc} from "./breakfall.js";
import {landingPath} from "./carry.js";
import {lowThrow} from "./chain.js";
import {castShape} from "./fight-sense.js";
import {matOption} from "./mat-exchange.js";
import {throwFamily} from "./simulation.js";

export function canOfferLandingCall(m,f,p) {
  if(f.releaseMove?.escape||p.spillLanding)return false;
  const shape=castShape(f.action),branch=landingArc(f,1),low=lowThrow(f.action),family=throwFamily(f.action);
  const turn=shape?shape.turn+(branch?.turn??0):low?f.dragSide*(f.action==="arm_drag"?1.12:.23):
    family==="arch"?Math.PI:family==="turn"?1.72:0;
  const reach=shape?shape.reach+(branch?.reach??0):low?.40:family==="drop"?.95:1.36;
  let point={x:f.x+Math.sin(f.angle+turn)*reach,z:f.z+Math.cos(f.angle+turn)*reach,angle:f.angle+turn+Math.PI};
  if(f.rack)point=landingPath(f,1);
  if(f.rear&&f.action==="german_suplex"){
    const shift=.52-1.88;
    point={x:f.x+Math.sin(f.angle)*shift,z:f.z+Math.cos(f.angle)*shift,angle:f.angle};
  }
  if(![point.x,point.z,point.angle].every(Number.isFinite)||point.spill)return false;
  const attacker={...f,mode:"ready"},target={...p,...point,mode:"down",age:24,duration:168};
  return !!matOption(m,attacker,target);
}
