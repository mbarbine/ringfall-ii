// src/crawl.js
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
