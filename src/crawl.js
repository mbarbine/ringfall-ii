// src/crawl.js
import {moves} from "./league.js";
import {bodyOnTable} from "./table.js";
import {sweptMat} from "./mat-exchange.js";

// A crawl never buys time, cancels a fall, teleports across the apron,
// clears a pin, or grants protection from a following ground attack.
export function crawlStep(m,f,p,input,human) {
  if(f.wake || f.cornerLanding || f.matPlay || m.pin || m.lock || m.standCount ||
      m.options.mode==="training" || f.age<(f.landed?12:28) || f.hp<=0 || bodyOnTable(m,f)){
    delete f.crawl;
    return;
  }
  let {x,z}=input;
  if(!human && p && p.outside===f.outside && f.hp<62 && f.age<83){
    x=f.x-p.x;z=f.z-p.z;
  }
  const size=Math.hypot(x,z);
  const active=!input.act && size>.19 && f.duration-f.age>34 && f.stamina>1;
  if(!active && !f.crawl)return;
  const old=f.crawl??{t:m.tick,phase:0,weight:0};
  const weight=Math.min(1,old.weight+(active?.095:-.094));
  if(weight<=0){delete f.crawl;return;}
  const phase=old.phase+(active?.167:0);
  f.crawl={t:old.t,weight,phase};
  if(!active)return;
  const travel=weight*(.007+.012*Math.sin(phase)**2)*Math.min(1,size)*(.66+.34*f.hp/100);
  const to={x:f.x+travel*x/size,z:f.z+travel*z/size};
  if(!sweptMat(m,f,f,to))return;
  f.x=to.x;f.z=to.z;f.distance+=travel;f.stamina=Math.max(0,f.stamina-.036);
}

// Roll perpendicular to the prone body. A dive keeps its original aim.
// No immunity window: clearance at the landing tick decides the contact.
export const rollTicks=22;
export function canDiveRoll(m,f,p){
  return f.mode==="down" && !f.wake && !f.cornerLanding && !f.matPlay && !f.crawl?.roll &&
    !m.pin && !m.lock && !m.standCount && !m.intermission && f.hp>0 && f.stamina>=9 &&
    f.age>=(f.landed?18:32) && f.duration-f.age>rollTicks+15 && p?.mode==="attack" &&
    p.target===f.slot && p.airFrom && !p.airFrom.miss && !p.hit &&
    p.age+8<Math.ceil(moves[p.action]?.anticipationDuration*60) && !bodyOnTable(m,f);
}
export function bookDiveRoll(m,f,p,cmd){
  if(!canDiveRoll(m,f,p))return false;
  const x=Math.cos(f.angle),z=-Math.sin(f.angle);
  const stick=x*cmd.x+z*cmd.z;
  const side=Math.sign(Math.abs(stick)>.2?stick:x*(p.x-f.x)+z*(p.z-f.z))||1;
  const dx=1.52*side*x,dz=1.52*side*z;
  if(!sweptMat(m,f,f,{x:f.x+dx,z:f.z+dz}))return false;
  f.crawl={t:m.tick,phase:0,weight:0,roll:{side,dx,dz,x:f.x,z:f.z}};
  f.stamina-=9;
  return true;
}
export function diveRollStep(m,f){
  const r=f.crawl.roll,u=Math.min(1,(m.tick-f.crawl.t+1)/rollTicks);
  const travel=u*u*(3-2*u);
  f.x=r.x+r.dx*travel;
  f.z=r.z+r.dz*travel;
  if(u>=1)delete f.crawl;
}
