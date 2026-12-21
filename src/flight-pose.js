import {airHandoffHeight} from "./air-handoff.js";
// src/flight-pose.js
import {aerialStyle} from "./breakneck.js";
import {Vector3} from "three";
import {flightProfile,launches} from "./breakaway.js";
import {smooth} from "./motion.js";

const hip=new Vector3(),before=new Vector3();
// Rotate about the pelvis. The ground origin remains meaningful while
// the torso folds, turns, and absorbs a landing.
function centre(actor,pitch,yaw,roll,height,reach=0) {
  const {pivot,hipBind}=actor;
  pivot.rotation.set(pitch,yaw,roll,"YXZ");
  pivot.position.copy(hipBind).sub(hip.copy(hipBind).applyQuaternion(pivot.quaternion));
  pivot.position.y+=height;
  pivot.position.z+=reach;
}
export function springPose(a,f,wind) {
  const t=smooth((f.age/(wind*60)-.04)/.84);
  if(!t || t>=1)return;
  const p=a.pivot;
  before.copy(a.hipBind).applyQuaternion(p.quaternion);
  if(f.spring.flip)p.rotateX(Math.PI*2*t);
  else p.rotateZ(f.spring.side*Math.PI*2*t);
  p.position.add(before.sub(hip.copy(a.hipBind).applyQuaternion(p.quaternion)));
  p.position.y+=.28*Math.sin(Math.PI*t);
}
export const bodyFlight=id=>id==="rail_crossbody"||id==="falling_cross"||id==="rockslide_cross"||id==="canyon_press";

export function flightPose(a,f,heightDelta=0) {
  const {wind,end,lift,sell,kick}=flightProfile(f.action);
  const {side,start,rise}=f.flight;
  const t=f.age/wind;
  const landing=smooth((f.age-wind)/(end-wind-6));
  const reach=smooth((t-.22)/.78)*(1-smooth((f.age-wind-1)/9));
  const load=Math.sin(Math.PI*smooth(t));
  const curl=Math.sin(Math.PI*smooth((f.age-wind-3)/(end-wind-3)));
  const turn=sell==="turn",low=sell==="trip",press=sell==="crash";
  const up=f.action==="spring_uppercut" || f.action==="backspin_sweep";
  const gather=up ? 1-smooth(t/.83) : 0;
  const drive=turn?.53:low?.38:kick?.27:.36;
  // Continue through the existing leap. A late downward punch must not
  // teleport a falling wrestler back to the apex.
  const peak=rise>17?Math.min(lift,start+.02):lift;
  const inherited=airHandoffHeight(f.flight,f.age,wind,end,lift,sell==="catch");
  if(a.qualification&&inherited!==null)a.qualification.airHandoff={start,height:inherited,velocity:f.flight.jumpHandoff.velocity,catching:sell==="catch"};
  if(sell==="catch") {
    // Close the arms on the descent. The plant and shoulder line meet
    // the next paired gather without cancelling the jump's initial height.
    const descend=smooth(t), coil=Math.sin(Math.PI*Math.min(1,t));
    const height=inherited??(start*(1-descend)+Math.max(.08,peak-start*.55)*coil-.072*curl);
    const scoop=reach*(1-.75*landing);
    const wheel=f.flight.finish==="mill_whirl", low=f.flight.finish==="quarry_spinebuster";
    centre(a,(low?.36:.16)*scoop+.15*curl,side*(wheel?.66:.22)*coil,
      side*(wheel?.24:.08)*coil,height,.09*scoop);
    return {catching:true,side,reach:scoop,load:coil,curl,low};
  }
  const arc=inherited??(start+(peak-start)*Math.sin(Math.min(1,t)*Math.PI*.5)-peak*landing);
  if(launches[f.action]) {
    const wheel=f.action==="skywheel_high_kick",flip=f.action==="roll_high_kick";
    const butterfly=f.action==="butterfly_side_kick",double=f.action==="split_boot_kick";
    const elbow=f.action==="comet_high_elbow";
    const twist=smooth((t-.045)/.86);
    const extend=smooth((t-(flip?.68:.52))/(flip?.32:.48))*(1-smooth((f.age-wind-1)/8));
    // At contact the attacking foot points along the line of travel.
    // A full revolution is left in the transform through recovery.
    const pitch=(flip?2*Math.PI*twist:0)+(elbow?.51:double?-.93:low?.17:-.32)*extend+.24*curl;
    const yaw=side*((wheel||butterfly?2*Math.PI*twist:0)+
      (elbow?.85:low?1.12:.26)*load-(low?.39:elbow?.22:wheel?.24:.15)*extend);
    const roll=side*((butterfly?1.23:wheel?.52:elbow?-.36:.11)*load+
      (low?.35:butterfly?.62:double?.08:wheel?.32:.14)*extend);
    const dip=start?0:.092*Math.sin(Math.PI*smooth(t/.26));
    const height=inherited??(arc+(flip?.18:butterfly?.13:0)*load-.12*curl-(low?.43*extend:0)-dip);
    centre(a,pitch,yaw,roll,height,(elbow?.061:low?.235:.08)*extend);
    return {launch:true,side,elbow,wheel,flip,butterfly,double,low,load,curl,
      reach:extend,tuck:Math.min(1,arc*1.72+load*.74+curl*.72)};
  }
  if(a.rules>=39 && bodyFlight(f.action)) {
    // Bring the ribs through the contact plane on the descent. A normal
    // jumping punch is still rising at wind and would clear the rival.
    const dive=smooth((t-.08)/.92),release=1-smooth((f.age-wind)/12);
    const bank=f.action==="rail_crossbody"?.63:f.action==="rockslide_cross"?-.52:.26;
    const height=(arc*(1-dive)+.19*dive*release)-.075*curl;
    centre(a,1.24*reach+.23*curl,side*(.38*load-.10*reach),side*bank*reach,
      height,.21*dive*release);
    return {reach,side,kick,low,turn,press,load,curl,gather,tuck:Math.min(1,height*1.25+curl*.42)};
  }
  // A tall jumper has to leave the apex earlier for a downward punch.
  // Keep the incoming trajectory and use the same bounded landing curve.
  const downPunch=inherited!=null && (f.action==="hawk_hook" ||
    f.action==="thunder_high_punch" || f.action==="meteor_high_punch");
  const drop=downPunch?Math.min(.42,heightDelta*1.48,inherited*.56)*smooth(t)*(1-landing):0;
  const height=(inherited??(arc-.14*curl-(low?.39*reach:0)-.47*gather))-drop;
  const style=aerialStyle[f.action];
  const pitch=(style?.[0]??(kick?-.26:press?.64:.22))*reach+.31*gather+.23*curl;
  const roll=side*((style?.[1]??(turn?.35:low?.40:.12))*reach-.11*load);
  const spin=f.action==="comet_crescent" || f.action==="eclipse_hook" || f.action==="summit_high_kick";
  const twist=spin?Math.PI*2*smooth((t-.075)/.81):0;
  centre(a,pitch,side*(twist+(style?.[2]??drive)*load-(style?style[2]*.58:turn?.88:drive)*reach),roll,height,
    (kick?.12:press?.05:.14)*reach);
  return {reach,side,kick,low,turn,press,load,curl,gather,
    tuck:Math.min(1,(arc+gather)*1.65+curl*.46), double:style?.[3] || f.action==="runway_kick"};
}
export function airborneLimb(p,bone,side,limb) {
  if(p.launch) {
    const arm=bone==="UpperArm" || bone==="Forearm";
    const top=bone==="UpperArm" || bone==="Thigh";
    const lead=p.side===side,{reach:r,load:u,tuck:t,curl:c}=p;
    let x,y,z;
    if(arm) {
      // Draw in for the flip. The free arm counterbalances a sweeping leg.
      const spread=p.flip?-.14:p.double?.24:p.butterfly?.98:.72;
      x=side*(.25+spread*(u+.62*r));
      y=top?-.66+.58*u-.31*r:.64-.7*u-.62*r;
      z=.36-(p.flip?-.19:.58)*u-(p.low?.16:.88)*r;
      if(p.elbow && lead) {
        x=side*(.22+.61*u-(top?.14:.89)*r);
        y=top?-.6+1.32*u+.29*r:.7-.32*r;
        z=.29+(top?.83:-.64)*r;
      }
    } else {
      const shot=p.elbow?0:lead || p.double?r:0;
      const gather=t*(1-shot);
      x=side*(.14+.23*c+(p.butterfly?.78:.17)*u);
      y=-1+(top?.97:.52)*gather+.24*c;
      z=top?.17+.98*gather+.24*c:-.17-1.12*gather;
      if(p.butterfly && !lead)z-=1.49*(u+r);
      if(p.elbow && !lead)z-=1.14*r;
      const up=p.double?-1.02:p.low?-.24:p.wheel?.33:p.flip?.24:-.16;
      y+=(up-y)*shot;
      z+=((p.double?.72:1.26)-z)*shot;
    }
    const weight=Math.min(1,Math.max(t,r,u,c));
    return limb.map((v,i)=>v+([x,y,z][i]-v)*weight);
  }
  if(p.catching) {
    const arm=bone==="UpperArm" || bone==="Forearm";
    const open=p.load*(1-p.reach), bend=p.load+(side===p.side?.42:.16)*p.curl;
    const aim=arm ? [side*(.29+open*.78-.17*p.reach),p.low?-.38:.13,.46+.57*p.reach] :
      [side*.21,-1+.43*bend,bone==="Thigh"?.18+.75*bend:-.12-.96*bend];
    const weight=Math.min(1,p.load+p.reach+.56*p.curl);
    return limb.map((v,i)=>v+(aim[i]-v)*weight);
  }
  const lead=p.side===side;
  const shot=(lead || p.double || p.press)?p.reach:0;
  const arm=bone==="UpperArm" || bone==="Forearm";
  const upper=bone==="UpperArm" || bone==="Thigh";
  const amount=Math.min(1,Math.max(shot,p.tuck,p.load,p.curl,p.gather,p.reach));
  let x,y,z;
  if(arm) {
    const punch=p.kick?0:shot;
    const balance=p.kick || !lead;
    x=side*(.25+(balance?.56*p.reach:0)+(p.turn?.41*p.load:0));
    y=upper?-.62+.5*punch:.74-.86*punch;
    z=.3+1.12*punch-(balance?.69*p.reach:.34*p.load);
    if(p.press){x=side*.72;y=-.09;z=.88;}
  } else {
    const kick=p.kick?shot:0;
    const knee=(lead?.68:1)*p.tuck;
    x=side*(.13+.24*p.curl+(p.turn?.44*p.load:0));
    y=upper?-1+.71*knee+.23*p.curl:-1+.46*knee;
    z=upper?.14+.84*knee+.31*p.curl:-.23-1.14*knee;
    y+=( (p.low?-.22:p.turn?.51:.04)-y)*kick;
    z+=(1.29-z)*kick;
    if(p.press){z-=.63*p.reach;y+=.35*p.reach;}
  }
  return limb.map((v,i)=>v+([x,y,z][i]-v)*amount);
}
