// src/finish-frame.js
import {clearBodies} from "./body-clearance.js";
import {fighters,venues} from "./league.js";

function space(f,p) {
  const dx=f.x-p.x,dz=f.z-p.z;
  const ax=Math.sin(p.angle),az=Math.cos(p.angle);
  const h=p.mode==="down"?fighters[p.id].physics.standingHeightM:0;
  const to=Math.min(h,Math.max(0,-dx*ax-dz*az));
  return Math.hypot(dx+ax*to,dz+az*to);
}

// A result stops the simulation at impact. Finish the fall and take a step
// out of the cover on disposable poses, leaving the tape and stats intact.
export function finishFrame(m,players,time) {
  const v=venues[m.options.venue];
  const age=time*60;
  const knock=/knockout|ten-count/i.test(m.result.method);
  const final=players.map(p=>{
    if(p.salute)return {...p,airFrom:null,flight:null,inside:null,matPlay:null,
      rack:null,pressSide:null,reaction:null,sell:null,guardContact:null};
    if(p.eliminated || (!knock && !["down","covered","grounded","trapped"].includes(p.mode)))return {...p};
    const down=p.mode==="down";
    return {...p,mode:"down",duration:600,age:Math.min(240,(down?p.age:0)+age),
      landed:down?p.landed:!knock || p.mode==="grounded",action:null,target:null,guard:false,
      matPlay:null,rack:null,wake:null,breakout:null,flight:null,airFrom:null,spillLanding:null,
      cornerLanding:null,pressSide:null,speed:0};
  });
  const view={...m,players:final,pin:null,lock:null};
  clearBodies(view,[]);
  for(const p of final) {
    if(!p.salute)continue;
    const others=final.filter(other=>other!==p && !other.eliminated && other.outside===p.outside);
    if(!others.length)continue;
    // Plan against the full landing even on the first frame so that the
    // winner never chases a moving collision point.
    const at=others.map(other=>({...other,age:120}));
    clearBodies({...view,players:at},[]);
    const gap=q=>Math.min(...at.map(other=>space(q,other)));
    if(gap(p)>1.04)continue;
    let best=p,score=Math.min(1.28,gap(p));
    for(let i=0;i<16;i++) {
      const a=Math.PI*i/8;
      const q={...p,x:p.x+1.22*Math.cos(a),z:p.z+1.22*Math.sin(a)};
      if(!p.outside && (Math.abs(q.x)>v.x-.53 || Math.abs(q.z)>v.z-.53))continue;
      clearBodies({...view,players:[q]},[]);
      const d=Math.hypot(q.x-p.x,q.z-p.z);
      if(d>1.62)continue;
      const fit=Math.min(1.28,gap(q))-.12*d+.04*Math.sin(a);
      if(fit>score){score=fit;best=q;}
    }
    const t=Math.min(1,age/36),u=t*t*(3-2*t);
    const walk=Math.hypot(best.x-p.x,best.z-p.z);
    p.x+=(best.x-p.x)*u;p.z+=(best.z-p.z)*u;
    p.distance+=u*walk;p.speed=10*t*(1-t)*walk;
  }
  clearBodies(view,[]);
  return final;
}
