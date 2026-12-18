// src/linked-body-recoil.js
// Presentation-only coupled pelvis, abdomen, chest and head spring response.
export function bodyRecoil(time,force,material,side=1){
 const zero={pelvis:0,abdomen:0,torso:0,neck:0,roll:0};
 if(!Number.isFinite(time)||!Number.isFinite(force)||time<=0||time>=.85||force<=0)return zero;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const strength=clamp(force,0,1.7)*clamp(material?.coupling??1,.7,1.3);
 // Four angular masses, connected by damped springs. The root remains kinematic.
 const q=[0,0,0,0],v=[.58*strength,.82*strength,1.05*strength,0];
 const stiffness=[125,110,105,128],damping=[14,13,12,13],mass=[1.7,1.2,1,.72];
 const linkK=[44,42,37],linkD=[5.2,4.6,4.1];
 for(let t=0;t<time;t+=1/120){
   const h=Math.min(1/120,time-t);
   const a=q.map((x,i)=>-stiffness[i]*x-damping[i]*v[i]);
   for(let i=0;i<3;i++){
     const link=linkK[i]*(q[i+1]-q[i])+linkD[i]*(v[i+1]-v[i]);
     a[i]+=link/mass[i];a[i+1]-=link/mass[i+1];
   }
   for(let i=0;i<4;i++){v[i]+=a[i]*h;q[i]+=v[i]*h;}
 }
 const f=clamp((.85-time)/.20,0,1),fade=f*f*(3-2*f);
 return {pelvis:clamp(q[0],-.045,.045)*fade,abdomen:clamp(q[1],-.065,.065)*fade,
   torso:clamp(q[2],-.12,.12)*fade,neck:clamp(q[3],-.10,.10)*fade,
   roll:clamp(side,-1,1)*clamp(q[2]-q[3],-.11,.11)*fade};
}
