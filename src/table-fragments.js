// src/table-fragments.js
// Seekable ballistic table fragments with material-dependent restitution.
// No fragment can create an authoritative hit or change the match.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function tableFragment(table,index,tick,ground=0,reduced=false){
 if(!table?.broken||![table.x,table.z,tick,ground,table.brokeAt].every(Number.isFinite)||
    !Number.isInteger(index)||index<0||index>=12||tick<table.brokeAt)return null;
 const age=reduced?2:clamp((tick-table.brokeAt)/60,0,2);
 const column=index%4,row=Math.floor(index/4);
 const a=index*2.39996323,metal=index>=9;
 const sx=metal?.16:.09+.055*(index%4),sy=metal?.022:.032,sz=metal?.033:.065+.018*(index%3);
 const rx0=.18*Math.sin(a),rz0=.16*Math.cos(a),ry0=a;
 const height=.679+(row-1)*.025,vy=.55+.17*(index%3),g=9.81;
 const land=(vy+Math.sqrt(vy*vy+2*g*height))/g;
 const elapsed=Math.max(0,age-land),settle=clamp(elapsed/.55,0,1);
 const spin=Math.min(age,land)+.55*(1-(1-settle)**2);
 const rx=rx0+Math.sin(a+.9)*spin*.85*(1-settle),rz=rz0+Math.cos(a-.4)*spin*.65*(1-settle);
 const ry=ry0+(index%2?1:-1)*spin*1.15;
 // YXZ vertical row: yaw does not change a box corner's height.
 const cx=Math.cos(rx),ssx=Math.sin(rx),cz=Math.cos(rz),ssz=Math.sin(rz);
 const support=.5*(Math.abs(cx*ssz)*sx+Math.abs(cx*cz)*sy+Math.abs(ssx)*sz);
 const bounceV=(g*land-vy)*(metal?.17:.11);
 const bounce=Math.max(0,bounceV*elapsed-.5*g*elapsed*elapsed);
 const lift=age<land?Math.max(0,height+vy*age-.5*g*age*age):bounce;
 // Preserve the authored scatter endpoint at the old two-second cap.
 // Hermite distance matches airborne speed at floor contact and reaches
 // zero speed when the fragment finishes settling. No post-impact surge.
 const distance=.35*(1-Math.exp(-7*(2-land)));
 const u=settle;
 const braking=u===1?distance:u*(.55+u*((3*distance-1.1)+u*(.55-2*distance)));
 const slide=Math.min(age,land)+braking;
 const speed=.45+.17*(index%4);
 return {x:table.x+(column-1.5)*.32+Math.cos(a)*speed*slide,
  z:table.z+(row-1)*.19+Math.sin(a)*speed*slide,
  y:ground+support+.004+lift,rx,ry,rz,sx,sy,sz,metal,support};
}
