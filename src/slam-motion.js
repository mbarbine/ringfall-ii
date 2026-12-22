// src/slam-motion.js
import {smooth} from './motion.js';

// Normalized throw clock. Mass delays the trailing limbs, but the pelvis,
// release contacts and final landing remain owned by the paired solver.
const pulse=(u,start,peak,end)=>smooth((u-start)/(peak-start))*(1-smooth((u-peak)/(end-peak)));
export function slamMotion(f,u,mass,lead){
  if(f.mode!=='thrown'||f.releaseMove?.escape)return null;
  // Shoulder releases start partway through the standing throw clock.
  // Keep the loaded pose until the belt leaves the carrier's shoulders.
  if(f.rack){
    if(!f.rack.id||!f.duration)return null;
    u=Math.min(1,Math.max(0,f.age/f.duration));
  }
  const arch=/suplex|german|bridge|jackhammer/.test(f.action);
  const side=f.rack?.side??f.releaseMove?.side??(f.rear?-lead:lead);
  const lag=Math.min(.067,Math.max(.018,(mass-50)*.00056));
  const curl=pulse(u,.12,.43,.76),unwind=pulse(u,.48,.67,.91);
  const brace=pulse(u,.6,.81,.992);
  return {side,lag,curl,unwind,brace,u,arch};
}
export function yieldSpine(bones,s){
  const {curl,unwind,brace,side,arch}=s;
  const flex=(arch?.085:.19)*curl-.09*unwind+.115*brace;
  bones.abdomen?.rotateX(flex*.55);
  bones.chest?.rotateX(flex);
  bones.chest?.rotateZ(side*(.105*curl-.095*unwind));
  bones.head?.rotateX(.135*curl+.22*brace);
  bones.head?.rotateY(-side*.14*unwind);
}
export function breakfallLimb(s,side,segment,x,y,z){
  const lead=side===s.side,lag=lead?0:s.lag;
  // The trailing boot folds later and opens last. Avoid two straight
  // legs above the head at the apex of a back arch.
  const trail=s.arch?pulse(s.u,.52+lag,lead?.71:.77,.94)*(lead?.28:.43):0;
  const knee=pulse(s.u,.19+lag,lead?.48:.61,lead?.79:.91)*(lead?.65:.43)*(s.arch?.66:1)+trail;
  const open=pulse(s.u,.48+lag,.77+lag,.98);
  if(segment==='Thigh'){
    z+=knee+.16*open;y+=.43*knee;x+=side*.13*knee;
  }else if(segment==='Shin'){
    z-=knee*1.03-.19*open;y+=knee*.23;
  }else{
    const upper=segment==='UpperArm';
    x+=side*(upper?.32:.22)*open;
    y+=(upper?-.16:.24)*s.curl;
    z+=(upper?-.15:.42)*s.curl+(upper?-.08:.18)*open;
  }
  return [x,y,z];
}
