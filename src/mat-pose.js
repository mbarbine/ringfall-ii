// src/mat-pose.js
// Pelvis-relative arcs keep short and tall builds on the same canvas.
// Solve the wrists only after the receiving skeleton has reached its pose.
import {Vector3,Quaternion} from "three";
import {mountedTiming} from "./free-mount.js";
import {actions,blows,clearsMatContact} from "./mat-exchange.js";
import {sentonRecoverySupport,supportHeight} from "./senton-recovery-support.js";
import {smooth} from "./motion.js";
import {solveChain,aimAt} from "./contact.js";
import {fitKnee} from "./knee-hinge.js";
import {patches} from "./contact-patches.js";
import {cupHand} from "./grip-fit.js";
import {groundStrikes} from "./ground-strikes.js";
import {groundPose} from "./local-ground-stomp.js";
import {clearsDrop} from "./ground-roll.js";
import {groundContactResponse,groundFollow} from "./ground-contact-response.js";

const v=new Vector3(),pole=new Vector3(),mark=new Vector3(),q=new Quaternion();
const dragBoot=new Quaternion();
const mountFloor={tip:0,bend:0};
const pulse=(x,w)=>Math.abs(x)<w ? .5+.5*Math.cos(Math.PI*x/w) : 0;

function anchor(a,height,z,tilt,bank,turn=0) {
  const h=a.hipBind.y;
  a.pivot.rotation.set(tilt,turn,bank,"YXZ");
  v.copy(a.hipBind).applyQuaternion(a.pivot.quaternion);
  a.pivot.position.set(-v.x,h*height-v.y,z-v.z);
  a.pivot.rotation.reorder("XYZ");
}
// Pivot in local space without sweeping the hips across the mat.
function rotateAboutHips(actor,axis,angle){
  const pivot=actor.pivot;
  pivot.position.add(v.copy(actor.hipBind).applyQuaternion(pivot.quaternion));
  pivot.rotateOnAxis(axis,angle);
  pivot.position.sub(v.copy(actor.hipBind).applyQuaternion(pivot.quaternion));
}
const spineAxis=new Vector3(0,1,0),bankAxis=new Vector3(0,0,1);

// Only a recorded pressure debit can move either skeleton. Fade the
// remaining load through a voluntary release, including a same-tick release.
export function holdResponse(g,t,reduced){
  const hold=g.freeHold??g.freeRelease;
  if(!hold || g.bridge || g.evade || !Number.isFinite(hold.loadedAt))return 0;
  const age=t-hold.loadedAt;
  if(age<=0 || age>=12)return 0;
  const release=g.freeHold?1:1-smooth((t-hold.at)/9);
  return smooth(age/3)*(1-smooth((age-3)/9))*release*(hold.braced ? .48 : 1)*(reduced ? .28 : 1);
}
export function matMotion(a,f) {
  const g=f.matPlay,t=f.age,id=g.id,impact=actions[id].contact;
  const lag=t-impact;
  const pull=id==="pull_out"||id==="leg_drag",drag=id==="hair_drag",hold=pull||drag;
  const active=smooth(t/impact),rest=smooth((t-f.duration+26)/26);
  const weight=active*(1-(hold?smooth((t-f.duration+9)/9):rest));
  // Keep the last follow-through visible if the next button was tapped
  // immediately. Only switch arms when the new wind-up actually starts.
  const free=g.freestyle,held=!!g.freeHold,last=g.impacts?.at(-1);
  const beat=free?g.freeStrike?.at??g.impact:
    a.rules>=28 && g.queued && t<g.queued-9?g.impact:g.queued??g.impact;
  const body=free?g.freeStrike?.body??last?.body:beat===g.queued?g.body:last?.body;
  const smack=free&&(g.freeStrike?.smack??last?.smack);
  const elbow=free&&(g.freeStrike?!!g.freeStrike.elbow:!!last?.elbow);
  const brow=free&&(g.freeStrike?!!g.freeStrike.brow:!!last?.brow);
  const load=free?holdResponse(g,t,a.reducedMotion):0;
  const bridge=g.bridge?(t-g.bridge.t)/27:0;
  // These presentation beats are derived from authority age; they never
  // advance the match or depend on render cadence.
  const bridgeAge=(free || a.rules>=39) && g.bridge ? t-g.bridge.t : -1;
  const bridgeLift=bridgeAge>=0?smooth((bridgeAge-2)/7)*(1-smooth((bridgeAge-11)/9)):0;
  const bridgeCatch=bridgeAge>=0?smooth((bridgeAge-8)/6)*(1-smooth((bridgeAge-18)/8)):0;
  const contact=a.rules>=39?groundContactResponse(g,t,impact,true):null;
  const legacyGuard=free && !g.bridge && last?.block && last.t===g.impact &&
    t>=last.t && t-last.t<8 ? pulse(t-last.t,8) : 0;
  // Keep the attacking hand fit continuous at its actual blocked contact.
  const guardImpact=a.rules>=39 && !g.bridge
    ?Math.max(legacyGuard,contact?.screen??0):legacyGuard;
  const arch=g.bridge?Math.sin(Math.PI*smooth((t-g.bridge.t)/17)):0;
  // The local strike is only committed 6/10/12 ticks ahead of contact.
  // Start its gather at zero, then return to the post by the next legal tap.
  let punch=0;
  if(free && (g.freeStrike||g.freeCount)){
    const {windup,recovery}=mountedTiming(brow,elbow);
    punch=pulse(t-beat,t<beat?windup:recovery);
  }else if(!free && id==="mount" && blows.includes(beat))punch=pulse(t-beat,9);
  const side=free?g.freeStrike?.side??last?.side??g.side:beat===66?-g.side:g.side;
  const accent=g.finale && t>=g.finale?1.42:1;
  const shock=t>=g.impact?accent*Math.exp(-(t-g.impact)/7)*Math.sin((t-g.impact)*.46):0;
  const turn=g.evade && (a.rules<39||a.reducedMotion||!clearsDrop(g))
    ? g.roll*Math.sin(Math.PI*smooth((t-g.evade)/22)) : 0;
  if(f.mode==="grounded") {
    const tug=drag?smooth((t-9)/13)*(1-smooth((t-55)/18)):0;
    const slide=id==="pull_out"?smooth((t-35)/19):0;
    if(id==="pull_out")a.root.position.y=-.67*slide;
    const dip=Math.sin(Math.PI*slide);
    const bob=.025*Math.sin(t*.37)*tug;
    const mountContact=free && id==="mount" && g.freeCount && last?.t===g.impact ? last : null;
    // Guard absorbs the strike in the arms; a clean head or body contact
    // keeps a separate receiver recoil, sampled by recorded contact age.
    const modern=a.rules>=39;
    const follow=groundFollow(contact,a.mass,f.outside,a.reducedMotion,f.damageMap);
    const responseScale=contact?.blocked ? .68 : a.reducedMotion ? .22 : .52;
    const response=modern?(contact?.shock??0)*responseScale:mountContact?.block ? .38*shock : shock;
    const responseSide=modern?(contact?.side??g.side):mountContact?.side??g.side;
    const across=modern?responseSide*(follow?.roll??0)*.53:mountContact && !mountContact.block && !mountContact.body ?
      responseSide*response*(mountContact.smack ? .37 : .26) : 0;
    const torso=modern?(follow?.fold??0):mountContact && !mountContact.block && mountContact.body ? response : 0;
    // Roll around the prone spine. A world yaw here swings the head back
    // across the attacking limb even when the pelvis has cleared the strike.
    const rollAxis=turn && groundStrikes[id] ? turn : 0;
    const bank=.12*responseSide*response+.15*tug+across;
    const axial=modern && id==="elbow_drop" && !g.evade;
    anchor(a,.152+.105*response+.078*Math.abs(turn)+.05*tug+bob+.12*dip+.032*torso,
      -a.hipBind.y*.998+.12*tug,-Math.PI/2+.62*tug+.22*dip+.12*response+.14*torso,
      axial?0:bank,(turn-rollAxis)*1.32+(axial?0:.44*across));
    const rollAngle=axial?bank:rollAxis*1.32;
    if(rollAngle)rotateAboutHips(a,spineAxis,rollAngle);
    if(load){
      a.pivot.rotation.z+=.085*load*g.side;
      a.pivot.position.y-=.014*load;
    }
    if(arch) {
      a.pivot.position.y+=.176*arch;
      a.pivot.rotation.z+=.14*g.bridge.side*arch;
      if(bridgeAge>=0) {
        a.pivot.position.y+=.065*bridgeLift;
        a.pivot.rotation.z+=.16*g.bridge.side*bridgeCatch;
        a.pivot.rotation.y+=.18*g.bridge.side*bridgeCatch;
      }
    }
    const stand=g.bridge?smooth((bridge-.15)/.85):g.rise?smooth((t-45)/(f.duration-45)):0;
    if(stand){
      const knee=Math.sin(Math.PI*stand);
      a.pivot.position.lerp(v.set(0,-.085-.19*knee,0),stand);
      a.pivot.rotation.x+=(.14+.3*knee-a.pivot.rotation.x)*stand;
      a.pivot.rotation.z*=1-stand;
    }
    if(a.hairMotion && drag)a.hairMotion.value.y-=.135*tug;
    return {receiver:true,load,follow,shock:response,tug,turn,dip,side:modern?responseSide:mountContact?responseSide:side,stand,arch,bridgeLift,bridgeCatch,guardImpact,body:modern?(contact?.body??false):g.impacts?.at(-1)?.body};
  }
  const gather=pulse(t-5,5);
  const air=smooth((t-6)/(impact-6));
  const arc=4*air*(1-air);
  const plant=smooth((t-7)/(impact-7))*(1-rest);
  const rebound=lag>=0?Math.exp(-lag/7)*Math.sin(.54*lag):0;
  const lift=g.landed===false?0:1;
  const locomotion=hold?Math.sin(Math.PI*smooth((t-impact)/(f.duration-impact-9))):0;
  let height=1-.24*gather, pitch=.12+.22*gather, roll=0, yaw=0, z=0;
  const groundBeat=groundPose(id,t,impact,f.duration);
  if(groundBeat){
    const {kind,load,height,pitch,bank}=groundBeat;
    if(kind==="double"||kind==="hammer"){
      const turn=kind==="double"?0:side*(.36*load-.56*groundBeat.reach);
      anchor(a,height,.085*groundBeat.sink,pitch,side*bank,turn);
    }else if(kind==="heel")anchor(a,height,-.05*load,pitch,-side*bank,side*(.24*load-.33*groundBeat.reach));
    else if(kind==="stomp")anchor(a,1-.09*load,-.035*load,.10+.15*load,-side*.10*load,side*.06*load);
    else anchor(a,height,(kind==="seat"?-.12:.08)*load,pitch,side*bank,side*.12*load);
    return {groundBeat,side,guardImpact};
  }
  if(hold) {
    const lower=id==="leg_drag"?1-.43*locomotion:pull?smooth((t-30)/20):0;
    height=1-weight*(pull?.30+.16*lower+.08*locomotion:.4+.09*locomotion);
    pitch=.14+weight*(pull?.45+.43*lower:.73)-(pull?.12:.33)*locomotion;
    yaw=.12*weight*Math.sin(t*.23);
    z=(id==="leg_drag"?-.078:-.13)*weight;
  } else {
    const sink=.075*rebound;
    if(id==="senton") {
      // Three quarters of a front rotation places the back on the chest.
      // Complete the turn through a seat as the hands support the rise.
      const rollThrough=smooth((t-6)/(impact-8));
      const post=smooth((lag-5)/14)*(1-rest);
      const landed=smooth((t-21)/15)*(1-rest);
      pitch=.12*(1-rollThrough)+Math.PI*1.5*rollThrough+1.09*post+.48*post*post+
        .47*Math.PI*rest+.19*post*(1-post);
      height+=.87*arc-(.82-.25*lift)*landed-sink+.14*post;
      roll=side*(.19*arc+.21*post);
      yaw=side*(g.flank?.67:.18)*arc;
      z=.16*post;
    } else if(id==="elbow_drop") {
      roll=-side*1.13*plant;
      pitch+=.38*plant;
      yaw=-side*.52*plant;
      height+=.61*arc-(.78-.15*lift)*plant-sink;
    } else if(id==="leg_drop") {
      height+=.77*arc-(.83-.04*lift)*plant-sink;
      pitch-=.4*plant;
      yaw=-.19*side*plant;
      z=.12*plant;
    } else if(id==="head_plunge") {
      height+=.79*arc-(.79-.13*lift)*plant-sink;
      pitch+=1.39*plant;
      if(a.rules>=23) {
        // Cushion the landing, then push back up through both palms.
        const liftOff=smooth((lag-6)/20)*plant;
        height+=.068*plant+.115*liftOff;
        pitch-=.32*liftOff;
        roll+=side*.082*liftOff;
      }
      roll=.19*side*plant;
      z=.05*plant;
    } else {
      height+=.49*arc-(.65-.14*lift)*plant-sink-.09*punch;
      pitch+=.4*plant+(body?.30:.44)*punch;
      yaw=-(body?.65:.42)*punch*side;
      if(body)roll+=side*.15*punch;
      // Drop the striking shoulder over the ribs rather than rotating it
      // away. A folded elbow has only the upper arm's reach.
      if(elbow){height-=.06*punch;pitch+=.46*punch;yaw+=side*.56*punch;roll-=side*.65*punch;}
      if(brow){height-=.16*punch;pitch+=.34*punch;yaw+=side*.36*punch;roll-=side*.07*punch;}
      // The guard returns a short load through the striking shoulder.
      // Never offset the contact target itself, or drive an unconfirmed hit.
      if(free && guardImpact && g.freeCount && !g.freeStrike && !a.reducedMotion){
        const recoil=guardImpact*smooth((t-g.impact)/3)*(brow||elbow?1:.72);
        pitch-=.11*recoil;
        yaw+=side*.09*recoil;
        height+=.023*recoil;
      }
      // A clean change of level comes over the top on the third beat.
      if(!free && a.rules>=31 && beat===87 && g.impacts?.length>=3 &&
          !g.impacts[1].block && !g.impacts[2].block &&
          !!g.impacts[1].body===!!body && !!g.impacts[2].body!==!!body) {
        const draw=pulse(t-80,7),follow=pulse(t-90,7);
        pitch+=.16*follow-.18*draw;
        yaw+=side*(.35*draw-.27*follow);
        roll+=side*(.16*follow-.14*draw);
      }
      if(g.bridge) {
        height+=.21*arch;
        pitch-=.36*arch;
        roll-=g.bridge.side*.38*arch;
        height+=.055*bridgeLift-.19*bridgeCatch;
        pitch+=.29*bridgeCatch;
        roll-=g.bridge.side*.24*bridgeCatch;
        yaw-=g.bridge.side*.22*bridgeCatch;
      }
    }
  }
  const release=g.freeRelease;
  const easeOut=release?smooth(release.heldFor/9)*(1-smooth((t-release.at)/9)):0;
  const holdLean=Math.max(held?smooth((t-g.freeHold.at)/9):0,easeOut)*(1-punch);
  if(holdLean)anchor(a,height-(.035+.043*load)*holdLean,z,pitch+(.11+.13*load)*holdLean,roll+side*.08*load,yaw);
  else anchor(a,height,z,pitch,roll,yaw);
  return {plant,arc,weight,hold,side,punch,locomotion,body,arch,smack,elbow,brow,holdLean,bridgeLift,bridgeCatch,guardImpact};
}

export function matLimbs(actor,f,partner,other) {
  const pose=actor.matBeat;
  if(!pose||!partner)return;
  // A late roll can still be caught. Keep the fitted contact for that
  // beat, then release it promptly as the defender continues across the mat.
  const roll=f.matPlay.evade, strike=groundStrikes[f.action];
  const clear=roll && (!strike || (f.matPlay.landed==null
    ?clearsMatContact(strike.contact-roll):!f.matPlay.landed));
  const dropping=actor.rules>=39 && f.action==="elbow_drop";
  const fitWeight=clear?0:(pose.groundBeat?.fit??0)*(roll?1-smooth((f.age-strike.contact)/3):1);
  if(actor.rules>=39 && !pose.receiver && !clear)fitMatLoad(actor,f,partner,pose,fitWeight);
  const {receiver,side,punch,hold,arc,plant,weight,shock}=pose;
  if(punch && (pose.brow || pose.elbow))
    fitMountedLoad(actor,f,partner,other,pose);
  const t=f.age,id=f.action, pull=id==="pull_out"||id==="leg_drag",drag=id==="hair_drag";
  actor.root.getWorldQuaternion(q);
  const aim=(chain,x,y,z,px,py,pz,mix=1,target=null,surface=null)=>{
    v.set(x,y,z);
    if(target) v.applyQuaternion(q).add(target);
    else actor.root.localToWorld(v);
    v.lerp(chain.tip.getWorldPosition(mark),1-mix);
    pole.set(px,py,pz).applyQuaternion(q);
    solveChain(chain,v,pole,surface);
  };
  for(const c of actor.contacts) {
    const s=c.side,leg=c.leg,arm=c.arm,lead=s===side;
    if(receiver) {
      const guard=f.guard||(f.matPlay.block&&t-f.matPlay.impact<10)?1:.32;
      const follow=pose.follow;
      const shield=(follow?.protect??0)*(lead?.65:1);
      const brace=drag?pose.tug:id==="mount"?Math.min(1,guard+.34*(pose.load??0)):Math.max(0,shock)*.85;
      const heel=pose.load ? pose.load*(lead ? .075 : .032) : follow?(lead?follow.near:follow.far):Math.max(0,shock)*(lead?.24:.13);
      const lift=id==="leg_drag"?.29*smooth((t-34)/12)*(1-smooth((t-60)/12)):pull?.19*smooth(t/17)*(1-smooth((t-40)/19)):0;
      aim(leg,s*(.18+.09*shock),.114+lift+heel,
        -.056-.12*brace-.11*pose.dip-.5*heel,s*.18,1,.14);
      const up=pose.stand??0;
      aim(arm,s*(.46-.31*brace-.16*up-.16*shield),.12+.26*brace+.17*Math.abs(shock)+.39*pose.tug+up*1.13+.23*shield,
        -1.07-.4*brace+1.28*up-.24*shield,s,.28,.35);
      // Raise the correct forearm over the committed target before the
      // block tick. Switching from the preceding hit at contact snaps both rigs.
      const incoming=f.matPlay.freeStrike;
      const protect=incoming && f.guard && f.stamina>=4 ? partner.matBeat?.punch??0 : 0;
      const incomingMat=dropping?actions.elbow_drop:groundStrikes[id];
      const braceMat=incomingMat && !clear && f.guard && f.stamina>=4
        ?smooth((t-incomingMat.contact+9)/8)*(1-smooth((t-incomingMat.contact)/6)):0;
      const cover=Math.max(pose.guardImpact,protect,braceMat);
      if(dropping)pose.guardAnticipation=braceMat;
      if(cover) {
        const screen=s===-(protect?incoming.side:side)?1:.54;
        const body=incomingMat?dropping||incomingMat.zone==="body":protect?incoming.body:pose.body;
        if(incomingMat){
          // Close both forearms over the fitted rib cage or brow before impact.
          (body?actor.bones.chest:actor.bones.head).getWorldPosition(markTarget);
          if(dropping){
            aim(arm,s*.018,chestDepth(actor)+.054,.025,s,.35,.16,cover,markTarget);
          }else aim(arm,s*.07,body?.23:.20,body?.06:.04,s,.35,.16,cover,markTarget);
        }else aim(arm,s*(body?.28:.22),body?.40:.48,
          body?-1.18:-1.38,s,.38,.37,screen*cover);
      }
      if(partner.matBeat?.brow && partner.matBeat.punch && !f.matPlay.bridge &&
          (f.matPlay.freeStrike?f.guard && f.stamina>=4:f.matPlay.block)){
        actor.bones.head.getWorldPosition(markTarget);
        aim(arm,s*.06,.17,.02,s,.28,.35,partner.matBeat.punch,markTarget);
      }
      if(pose.bridgeLift || pose.bridgeCatch) {
        const catchSide=s===(f.matPlay.bridge?.side??1);
        aim(arm,s*(catchSide?.52:.29),.12+.28*pose.bridgeLift,
          catchSide?-.69:-.98,s,.34,.45,Math.max(pose.bridgeLift*.68,pose.bridgeCatch));
      }
      if(up)aim(leg,s*.20,.111,s*.17,s*.18,.18,1,up);
      continue;
    }
    if(pose.groundBeat){
      const {kind,lift,reach,load}=pose.groundBeat;
      const ankle=c.ankle.y,floor=actor.root.position.y;
      const footFloor={tip:floor+ankle,bend:floor+.12},handFloor={tip:floor+.075,bend:floor+.105};
      const targetBody=()=>{
        partner.bones.chest.getWorldPosition(markTarget);
        const shield=(pose.guardImpact||other?.guard&&other.stamina>=4)&&partner.contacts.find(c=>c.side===-side)?.arm;
        if(shield){shield.lower.getWorldPosition(guardCenter);markTarget.lerp(guardCenter,.75);}
        markTarget.y=Math.max(floor+.16,markTarget.y+.10);
      };
      if(kind==="hammer" || kind==="double"){
        const both=kind==="double",sink=pose.groundBeat.sink;
        aim(leg,s*(.21+.09*sink),ankle,(lead?.24:-.42)*sink,s*.38,.18,1,1,null,footFloor);
        if(!both && !lead){
          // Post the off hand beside the shoulder while the striking arm reloads.
          aim(arm,s*(.33+.13*sink),1.10-.98*sink,.24+.30*sink,s,.22,-.4,1,null,handFloor);
          continue;
        }
        const high=both?1.06+.60*load:1.06+.22*load;
        aim(arm,s*(both?.31-.23*load:.31+.12*load-.32*reach),
          high*(1-reach)+.28*reach,.28+.10*load+.32*reach,s,.22,-.52,1,null,handFloor);
        if(fitWeight){
          const shield=(pose.guardImpact||other?.guard&&other.stamina>=4)&&partner.contacts.find(c=>c.side===-side)?.arm;
          (both?partner.bones.head:partner.bones.chest).getWorldPosition(markTarget);
          if(shield){
            shield.lower.getWorldPosition(guardCenter);
            shield.tip.getWorldPosition(elbowHand);
            markTarget.copy(guardCenter).lerp(elbowHand,.66);
          }
          markTarget.y+=shield?.085:both?.125:.135;
          if(both)markTarget.add(v.set(.073*s,0,0).applyQuaternion(q));
          arm.tip.getWorldPosition(elbowHand).lerp(markTarget,fitWeight);
          pole.set(s,.24,-.54).applyQuaternion(q);
          solveChain(arm,elbowHand,pole,handFloor);
        }
        continue;
      }
      if(kind==="heel"){
        // The league kick animation key also arms standing-kick easing.
        // Preserve this authored ankle trajectory on either side of the mat.
        actor.kickTarget=actor.transition.tick;
        if(lead){
          aim(leg,s*(.18+.19*(load-reach)),ankle+lift,.08+.32*load+.19*reach,s*.45,.25,1,1,null,footFloor);
          if(fitWeight){
            targetBody();
            if(pose.guardImpact||other?.guard&&other.stamina>=4){
              const shield=partner.contacts.find(c=>c.side===-side).arm;
              shield.lower.getWorldPosition(guardCenter);
              shield.tip.getWorldPosition(markTarget).lerp(guardCenter,.32);
              markTarget.y+=.10;
            }
            leg.tip.getWorldPosition(stompTarget).lerp(markTarget,fitWeight);
            pole.set(s*.32,.25,1).applyQuaternion(q);
            solveChain(leg,stompTarget,pole,footFloor);
          }
        }else aim(leg,s*.24,ankle,-.12*load,s*.21,.24,1,1,null,footFloor);
        aim(arm,s*(.31+(lead?.12:.29)*load),1.06+(lead?.32:-.13)*load,.24+(lead?-.25:.14)*load,s,.4,-.42);
        continue;
      }
      if(kind==="roll"){
        aim(leg,s*(.23+.18*load),ankle+lift,.14-.28*load,s*.30,.25,1,1,null,footFloor);
        aim(arm,s*(.32+.12*load),1.02-.75*load,.24+.25*load,s,.42,-.40,1,null,handFloor);
        if(lead&&fitWeight){
          targetBody();arm.lower.getWorldPosition(elbowPoint).lerp(markTarget,fitWeight);
          aimAt(arm.upper,arm.lower,elbowPoint);
          arm.middleFixed=actor.transition.tick;
          arm.upper.getWorldPosition(elbowHand);arm.lower.getWorldPosition(elbowPoint);
          elbowHand.sub(elbowPoint).normalize().multiplyScalar(arm.second*.85).add(elbowPoint);
          elbowHand.y=Math.max(floor+.075,elbowHand.y+.10);
          aimAt(arm.lower,arm.tip,elbowHand);
        }
        continue;
      }
      if(kind==="knee"){
        aim(leg,s*(lead?.16:.26),ankle+lift*(lead?1:.45),lead?.14+.20*reach:-.28*load,s*.30,.14,1,1,null,footFloor);
        if(lead&&fitWeight){
          targetBody();leg.lower.getWorldPosition(stompTarget).lerp(markTarget,fitWeight);
          aimAt(leg.upper,leg.lower,stompTarget);
          leg.middleFixed=actor.transition.tick;
          leg.tip.getWorldPosition(stompTarget);stompTarget.y=Math.max(floor+ankle,stompTarget.y);
          aimAt(leg.lower,leg.tip,stompTarget);
        }
        aim(arm,s*(.32+.17*load),1.02-.47*load,.26+.14*load,s,.42,-.35,1,null,handFloor);
        continue;
      }
      if(lead){
        aim(leg,s*.17,ankle+lift,.08+(kind==="seat"?.83:.56)*reach,s*.25,kind==="seat"?.65:.20,1,1,null,footFloor);
        if(fitWeight){
          targetBody();markTarget.y=Math.max(floor+ankle,markTarget.y);
          leg.tip.getWorldPosition(stompTarget).lerp(markTarget,fitWeight);
          pole.set(s*.22,.24,1).applyQuaternion(q);
          solveChain(leg,stompTarget,pole,footFloor);
        }
      }else aim(leg,s*.23,ankle,kind==="seat"?.35*load:-.16*load,s*.24,.22,1,1,null,footFloor);
      if(kind==="seat")aim(arm,s*(.32+.18*load),1.02-.93*load,.28-.68*load,s,.5,-.35,1,null,handFloor);
      else aim(arm,s*(.32+.15*load),1.02+.20*load,.28-.12*load,s,.5,-.35);
      continue;
    }
    if(hold) {
      const step=Math.max(0,Math.sin((t-15)*.23+s*1.57))*pose.locomotion;
      aim(leg,s*.25,.115+.12*step,.15*s*Math.cos(t*.23)*pose.locomotion,s*.23,0,1);
      if(id==="leg_drag"){
        // The carrier steps back from a squat. Keep each sole level under
        // load even though the torso and the upper legs are deeply flexed.
        fitKnee(actor,c,t,true);
        leg.tip.quaternion.copy(leg.lower.getWorldQuaternion(dragBoot).invert()).multiply(q).multiply(c.footRest);
      }
      const target=pull ? partner.contacts[s>0?0:1].leg.tip : partner.bones.head;
      target.getWorldPosition(markTarget);
      if(drag && partner.headBind){
        partner.bones.head.getWorldQuaternion(headAngle).multiply(partner.headBind);
        // Carry the crown through the roll. Project the crown offset onto
        // the carrier's centre plane so neither hand flips sides mid-pull.
        const lateral=v.set(s,0,0).applyQuaternion(q);
        const crown=mark.set(0,.081,-.014).applyQuaternion(headAngle);
        crown.addScaledVector(lateral,-crown.dot(lateral));
        markTarget.add(crown).addScaledVector(lateral,.075);
        aim(arm,0,.013,0,s,-.66,-.42,weight,markTarget);
        cupHand(actor,s>0?1:0,weight,target.getWorldPosition(mark));
      }else aim(arm,pull?0:s*.087,pull?.025:.081,pull?0:-.015,s,-.66,-.42,weight,markTarget);
    } else {
      if(id==="senton") {
        const curl=pulse(t-21,14),extend=smooth((t-24)/12);
        const sit=smooth((t-41)/15);
        const end=smooth((t-f.duration+25)/25);
        const theta=1.5*Math.PI*smooth((t-6)/28);
        const high=1+.87*arc-.57*smooth((t-21)/15);
        const legY=-.85+.67*curl,legZ=.18+.38*curl;
        const y=high+legY*Math.cos(theta)-legZ*Math.sin(theta);
        const z=legZ*Math.cos(theta)+legY*Math.sin(theta);
        const support=sentonRecoverySupport(actor.rules,f,lead);
        const hand=support?.hand??0,boot=support?.boot??0;
        const ankle=c.ankle.y,floor=actor.root.position.y;
        const legY0=Math.max(.114,y*(1-extend)+(.42-.29*sit)*extend);
        const armY0=Math.max(.11,high+.51*Math.cos(theta)-.41*curl-.26*sit);
        aim(leg,s*(.19+.11*curl),supportHeight(legY0,ankle,boot),
          z*(1-extend)+.84*extend,s*.18,-Math.sin(theta),Math.cos(theta),
          Math.max(1-end,boot),null,boot?{tip:floor+ankle,bend:floor+.10}:null);
        aim(arm,s*(.29+.31*extend),supportHeight(armY0,.076,hand),
          .24+.42*Math.sin(theta)-.73*extend,s,.23,-.61,
          Math.max(Math.min(1,arc+plant),hand),null,hand?{tip:floor+.076,bend:floor+.10}:null);
        continue;
      }
      const k=Math.min(1,arc+plant),mount=id==="mount",legDrop=id==="leg_drop";
      const back=id==="head_plunge";
      const z=legDrop?(lead?.99:.55):back?-.83:mount?-.42:-.33;
      const width=mount?.39:legDrop?lead?.03:.55:lead?.27:.46;
      // Keep both mounted variations above the canvas. Use the
      // existing length-preserving knee swivel only once the mount lands.
      const constrained=mount && actor.rules>=39 && f.matPlay.landed && !f.matPlay.bridge;
      if(constrained){
        mountFloor.tip=actor.root.position.y+c.ankle.y;
        // Leave room for the skinned knee shell, not just its joint center.
        mountFloor.bend=actor.root.position.y+.125;
      }
      aim(leg,s*width,c.ankle.y+arc*(lead?.89:.62)+(legDrop&&lead?.21:.02)*plant,
        z*plant-.22*arc,s*.32,legDrop?1:-.5,back?-.43:1,1,null,constrained?mountFloor:null);
      if(legDrop && lead && pose.shinFit){
        partner.bones.chest.getWorldPosition(markTarget);
        markTarget.lerp(partner.bones.pelvis.getWorldPosition(guardCenter),.29);
        // Carry the heel beyond the ribs so the calf, rather than the boot, lands first.
        markTarget.add(v.set(0,0,.22).applyQuaternion(q));
        markTarget.y+=.22;
        leg.tip.getWorldPosition(stompTarget).lerp(markTarget,pose.shinFit);
        pole.set(s*.14,1,.1).applyQuaternion(q);
        solveChain(leg,stompTarget,pole);
      }
      // Both arms start from the same fitted support every tick. Without
      // this base the hand switch blends from an unrelated standing pose.
      const seated=mount && f.matPlay.freestyle && !f.matPlay.bridge;
      if(seated){
        const settle=smooth((t-actions.mount.contact)/7);
        const raised=s===f.matPlay.side?1:0;
        const post=(!lead && !pose.brow)?punch:0;
        const y=.21+.57*raised+(.33-.57*raised)*settle-.33*post;
        const z=.44-.34*raised+(.34*raised-.16)*settle+.16*post;
        aim(arm,s*.33,y,z,s,.5,-.45,k);
      }
      if(mount&&pose.holdLean) {
        partner.bones.chest.getWorldPosition(markTarget);
        aim(arm,s*.24,.16,-.07,s,.6,-.35,pose.holdLean,markTarget);
      }
      if(mount&&punch&&pose.brow) {
        // Both hands brace the mat while the upper body performs the beat.
        // Do not reuse the punching-arm trajectory or change the match clock.
        const floor=actor.root.position.y;
        aim(arm,s*.43,.09,.31,s,.46,-.36,punch,null,{tip:floor+.075,bend:floor+.105});
      } else if(mount&&lead&&punch&&pose.elbow) {
        // Fold the forearm instead of driving a fist toward the chest.
        arm.tip.getWorldPosition(elbowHand);
        arm.lower.getWorldPosition(elbowPoint).lerp(loadTarget,punch);
        arm.middleFixed=actor.transition.tick;
        aimAt(arm.upper,arm.lower,elbowPoint);
        arm.lower.getWorldPosition(elbowPoint);
        arm.upper.getWorldPosition(markTarget);
        markTarget.sub(elbowPoint).normalize().multiplyScalar(arm.second*.82).add(elbowPoint);
        markTarget.add(v.set(.10*s,.13,-.09).applyQuaternion(q));
        elbowHand.lerp(markTarget,punch);
        aimAt(arm.lower,arm.tip,elbowHand);
      } else if(mount&&lead&&punch) {
        const active=f.matPlay.freestyle ? f.matPlay.freeStrike :
          f.matPlay.queued ? {at:f.matPlay.queued} : null;
        const covering=active && other?.guard && other.stamina>=4 &&
          t<active.at ? smooth((t-active.at+6)/6) : pose.guardImpact;
        const screen=covering && partner.contacts.find(c=>c.side===-side)?.arm;
        if(screen) {
          // The receiver's limbs are already solved. Meet the exposed
          // forearm, not the head hidden behind it.
          screen.tip.getWorldPosition(markTarget);
          markTarget.lerp(screen.lower.getWorldPosition(guardElbow),.36);
          guardCenter.copy(markTarget).add(v.set(0,.06,0).applyQuaternion(q));
          if(pose.body)partner.bones.chest.getWorldPosition(markTarget);
          else partner.bones.head.getWorldPosition(markTarget);
          markTarget.add(v.set(pose.body?.115*s:(pose.smack?.16:.045)*s,
            pose.body?.11:.12,pose.body?-.055:pose.smack?.055:0).applyQuaternion(q));
          markTarget.lerp(guardCenter,covering);
          aim(arm,0,0,0,s,.4,-.3,punch,markTarget);
        } else if(pose.body) {
          partner.bones.chest.getWorldPosition(markTarget);
          aim(arm,.115*s,.11,-.055,s,.24,-.61,punch,markTarget);
        } else {
          partner.bones.head.getWorldPosition(markTarget);
          aim(arm,(pose.smack?.16:.045)*s,.12,pose.smack?.055:0,s,.4,-.3,punch,markTarget);
        }
      } else if(mount && pose.bridgeCatch) {
        aim(arm,s*(.43+.25*pose.bridgeCatch),.13,.16+s*.12,s,.48,-.33,pose.bridgeCatch);
      } else if(seated) {
        continue;
      } else if(mount) {
        aim(arm,s*(.33+.27*pose.arch),(lead?.78:.21)+.25*pose.arch,lead?.1:.44,s,.5,-.45,k);
      } else if(back && actor.rules>=23) {
        aim(arm,s*(.40+.27*arc),.082+1.33*arc,.47+.12*arc,s,.54,-.45,k);
      } else if(id==="elbow_drop") {
        if(actor.rules>=39 && !lead){
          // Counterbalance outside the rib cage as the lead shoulder drops.
          aim(arm,s*.51,.34+.45*arc,.26,s*.85,-.24,-.52,k);
        }else aim(arm,s*.24,lead?.55:.21,lead?.49:.05,s*.2,-1,.55,k);
        if(lead && pose.elbowFit){
          arm.lower.getWorldPosition(elbowPoint).lerp(loadTarget,pose.elbowFit);
          // A straight blend to the resting arm cuts back through the ribs.
          const lift=4*pose.elbowFit*(1-pose.elbowFit);
          elbowPoint.y+=lift*(t<actions.elbow_drop.contact ? .13 : .22);
          arm.tip.getWorldPosition(elbowHand);
          aimAt(arm.upper,arm.lower,elbowPoint);
          aimAt(arm.lower,arm.tip,elbowHand);
          arm.middleFixed=actor.transition.tick;
        }
      } else {
        aim(arm,s*(.43+.28*arc),.13+1.31*arc,back?.62:-.28,s,.41,-.32,k);
      }
    }
  }
}
const markTarget=new Vector3(),guardElbow=new Vector3(),guardCenter=new Vector3(),headAngle=new Quaternion(),elbowPoint=new Vector3(),elbowHand=new Vector3(),stompTarget=new Vector3();

// Bring the attacking shoulder or hip within reach before the limb solve.
// The posted foot is fitted separately in root space and stays on the mat.
const socket=new Vector3(),loadTarget=new Vector3(),adjust=new Vector3(),inv=new Quaternion();
const chestDepth=actor=>actor.chestDepth||patches.torso.radius;

function setElbowLoad(actor,partner,pose,arm,elapsed,weight){
  // On contact only the recorded result can claim a block. Before that,
  // follow the forearms that the receiver has actually raised.
  const guard=elapsed<0 ? partner.matBeat?.guardAnticipation??0 : pose.guardImpact;
  const depth=chestDepth(partner),recoil=partner.matBeat?.shock??0;
  // Allow 7 mm for the outer layer around a fitted elbow.
  const pad=Math.max((actor.elbowDepth||0)+.007,patches.forearm.radius*actor.hipBind.y);
  // A short arm on a deeper chest meets the side of the sleeve sooner.
  const sleeve=Math.min(.009,Math.max(0,depth-.20*actor.hipBind.y)*.38);
  loadTarget.y+=depth+pad+sleeve-.014+.027*recoil+.092*guard;
  pose.elbowFit=weight;
  // Keep the shoulder above the elbow while the receiver turns. Take the
  // weight through a hip hinge before using any root-space correction.
  const raise=Math.min(.56,Math.max(0,loadTarget.y+.067-socket.y)*2.08)*weight;
  if(raise){
    rotateAboutHips(actor,bankAxis,pose.side*raise);
    actor.pivot.updateWorldMatrix(true,true);
    arm.upper.getWorldPosition(socket);
  }
}

function fitMatLoad(actor,f,partner,pose,fitWeight){
  const id=f.action,kind=pose.groundBeat?.kind;
  if(kind==="hammer" || kind==="double"){
    // A shorter striker needs a deeper hip hinge to land both wrists. Move
    // the pelvis just enough for the less reachable hand, never scale bones.
    const both=kind==="double";
    if(!fitWeight||pose.guardImpact||partner.matBeat?.guardImpact)return;
    (both?partner.bones.head:partner.bones.chest).getWorldPosition(loadTarget);
    loadTarget.y+=both?.125:.135;
    let excess=0;
    for(const {side,arm} of actor.contacts){
      if(!both && side!==pose.side)continue;
      arm.upper.getWorldPosition(socket);
      v.set(both?.073*side:0,0,0).applyQuaternion(actor.root.quaternion).add(loadTarget).sub(socket);
      const over=v.length()-arm.first-arm.second+.015;
      if(over>excess){
        excess=over;
        adjust.copy(v).normalize().multiplyScalar(Math.min(.17,over));
        adjust.y=Math.max(-.09,adjust.y);
      }
    }
    if(excess>0){
      actor.root.getWorldQuaternion(inv).invert();
      actor.pivot.position.addScaledVector(adjust.applyQuaternion(inv),fitWeight);
      actor.pivot.updateWorldMatrix(true,true);
    }
    return;
  }
  if(!kind && id!=="elbow_drop" && id!=="leg_drop")return;
  const elapsed=f.age-actions[id].contact;
  const elbow=id==="elbow_drop";
  const release=elbow?smooth((elapsed-5)/18):smooth((elapsed-1)/8);
  const weight=smooth((elapsed+7)/7)*(1-release);
  if(!weight)return;
  const lead=actor.contacts.find(c=>c.side===pose.side);
  partner.bones.chest.getWorldPosition(loadTarget);
  if(id==="leg_drop"){
    // Set the hip over the receiver before the shin follows through.
    pose.shinFit=weight;
    adjust.set(pose.side*.15,.12,.035).applyQuaternion(actor.root.quaternion);
  }else{
    const arm=kind==="roll"||elbow;
    const chain=arm?lead.arm:lead.leg;
    chain.upper.getWorldPosition(socket);
    if(elbow)setElbowLoad(actor,partner,pose,chain,elapsed,weight);
    else loadTarget.y+=.10;
    const reach=arm||kind==="knee"?chain.first:chain.first+chain.second-.018;
    adjust.subVectors(loadTarget,socket);
    const d=adjust.length();
    if(d<.001)return;
    if(elbow && d<reach) {
      // As the chest recoils under the shoulder, the normal becomes
      // ambiguous. Bias toward the forward bend instead of flipping sides.
      v.set(0,-.65,.76).applyQuaternion(actor.root.quaternion);
      v.multiplyScalar(reach-d).add(adjust).setLength(reach);
      adjust.sub(v).clampLength(0,.205);
    }else adjust.multiplyScalar((d-reach)/d).clampLength(0,kind==="seat"||elbow ? .205 : .125);
    if(elbow)adjust.y=Math.max(adjust.y,Math.min(.075,loadTarget.y+.023-socket.y));
    adjust.y=Math.max(-.065,adjust.y);
  }
  actor.root.getWorldQuaternion(inv).invert();
  actor.pivot.position.addScaledVector(adjust.applyQuaternion(inv),weight);
  actor.pivot.updateWorldMatrix(true,true);
}

// Transfer weight before the leg solve, keeping the knees and boots on the
// original floor. Reach is measured on the loaded rig, not a roster preset.
function fitMountedLoad(actor,f,partner,other,pose){
  const {side,punch,brow,guardImpact}=pose;
  const strike=f.matPlay.freeStrike;
  const covering=strike ? (other?.guard && other.stamina>=4 ? punch : 0) : guardImpact;
  if(brow){
    partner.bones.head.getWorldPosition(loadTarget);
    loadTarget.y+=.205+.125*covering;
    actor.bones.head.getWorldPosition(socket);
    adjust.subVectors(loadTarget,socket).clampLength(0,.25);
  }else{
    const arm=actor.contacts.find(c=>c.side===side)?.arm;
    partner.bones.chest.getWorldPosition(loadTarget);
    loadTarget.add(v.set(.055*side,.135,0).applyQuaternion(actor.root.getWorldQuaternion(q)));
    const shield=covering && partner.contacts.find(c=>c.side===-side)?.arm;
    if(shield){
      shield.tip.getWorldPosition(guardCenter).lerp(shield.lower.getWorldPosition(guardElbow),.36);
      guardCenter.y+=.07;
      loadTarget.lerp(guardCenter,covering);
    }
    if(!arm)return;
    arm.upper.getWorldPosition(socket);
    adjust.subVectors(loadTarget,socket);
    const gap=adjust.length();
    if(gap<.001)return;
    adjust.multiplyScalar((gap-arm.first)/gap).clampLength(0,.155);
  }
  actor.root.getWorldQuaternion(inv).invert();
  actor.pivot.position.addScaledVector(adjust.applyQuaternion(inv),punch*punch);
  actor.pivot.updateWorldMatrix(true,true);
}
