// src/fight-performance.js
import { easeInOut } from "./rhythm.js";

// Offset a wrist target in the fighter's own frame. Keep the striking hand
// available for the existing limb/contact solver on every frame.
export function posture(point,style,side,lead,tick,effort=0) {
  const step=Math.sin(tick*.108+side*.68), front=lead?1:0;
  if(style===0) {
    point.x+=side*(.038-.061*front-.061*effort);
    point.y+=.05*front-.082*(1-front)+.021*step+.103*effort;
    point.z+=.103*front-.04*(1-front)+.078*effort;
  } else if(style===1) {
    point.x+=side*(.088+.059*step+.196*effort);
    point.y-=.107+side*.108*step+.214*effort;
    point.z+=side*.102*step-.238*effort;
  } else if(style===2) {
    point.x+=side*(.074-.099*effort);
    point.y-=.123-.086*front+.048*step+.057*effort;
    point.z+=.069+.038*front+.101*effort;
  } else if(style===3) {
    point.x+=side*(-.024+.028*front+.087*effort);
    point.y+=.036+.026*step+.051*(1-front)-.095*effort;
    point.z-=.019+.057*effort;
  }
}

export function shoulderLine(chest,head,style,side,tick,effort,idle) {
  const wave=Math.sin(tick*.108);
  if(style===0) {
    chest?.rotateY(side*(.136*idle-.108*effort));
    head?.rotateY(-side*.115*idle);
    head?.rotateZ(side*.048*effort);
  } else if(style===1) {
    chest?.rotateZ(.128*wave*idle-side*.159*effort);
    chest?.rotateY(.17*idle*Math.cos(tick*.108));
    head?.rotateZ(-.094*wave*idle+side*.085*effort);
  } else if(style===2) {
    chest?.rotateX(.133*idle);
    head?.rotateX(-.098*idle);
    chest?.rotateZ(side*.082*effort);
  } else if(style===3) {
    head?.rotateX(.086*idle+.084*effort);
    chest?.rotateZ(side*(.085*idle-.134*effort));
    head?.rotateZ(-side*.058*idle);
  }
}

// Receive the force in stages. A short contact carries into a slower catch
// of the body, then into a protective movement as the fighter recovers.
export function giveWay(hit,age) {
  const duration=hit.duration+(hit.settle??12);
  const lift=easeInOut((age-2)/6);
  const yieldAt=lift*(1-easeInOut((age-8)/Math.max(1,duration-8)));
  const settle=easeInOut((age-6)/6)*(1-easeInOut((age-12)/Math.max(1,duration-12)));
  const power=Math.min(1.1,Math.max(.36,hit.impulse??.65));
  return {catch:yieldAt*power,cover:settle*power};
}

// Each lead hand measures distance, opens, and returns to guard. A second
// breath raises the ribs a little later. Drive the whole phrase by fight
// time so a paused camera, a seek and a live exchange use the same pose.
export function guardPhrase(f,style,tick,distance) {
  const calm=(1-style.travel)*easeInOut((f.age-5)/11)*easeInOut((distance-1.14)/.65);
  if(!calm || f.guard || f.mode!=="ready" || f.salute || f.exploring)return null;
  const tired=1-Math.min(1,Math.max(0,((f.stamina??100)*.65+(f.hp??100)*.35)/100));
  const time=tick*style.tempo+f.slot*63+23*style.lead;
  const cycle=(time%196+196)%196;
  const sweep=Math.sin(Math.PI*easeInOut((cycle-14)/49))**2;
  const recover=Math.sin(Math.PI*easeInOut((cycle-71)/60))**2;
  const breath=.5-.5*Math.cos(time*.071);
  const reach=style.gesture==="claw"?1:style.gesture==="reach"?.87:.56;
  return {side:style.lead,check:calm*sweep*reach,roll:calm*recover*(.48+tired*.52),
    exhale:calm*breath*tired,rest:calm*tired};
}

export function guardWrist(palm,phrase,side) {
  const {check,roll,exhale,rest}=phrase;
  if(side===phrase.side) {
    palm.x+=side*(.031*check-.021*roll);
    palm.y+=.041*check-.055*roll-.024*exhale;
    palm.z+=.128*check-.036*roll;
  } else {
    palm.x-=side*.025*check;
    palm.y+=.045*check+.046*roll-.048*rest;
    palm.z-=.033*check+.028*exhale;
  }
}
