import {stampSurfaceImpact} from "./surface-impact.js";
// Opt-in local practice only. Never select this from a saved match, room or replay.
export const freeMountLesson=Object.freeze({
  id:"free-mount",title:"Open mat practice",drill:"mat",
  line:"Guard + Punch to mount · Punch, Body Hook, Smack, Elbow or Headbutt · Grab for hold · Dodge to dismount",
  script:Object.freeze({})
});
// All checks describe the next simulation step, including the maintenance
// cost paid every 45 ticks before a new attack can be accepted.
export const mountCosts=Object.freeze({punch:4,kick:5,smack:5,slam:8,headbutt:9,grapple:9});
const strikeKeys=new Set(["punch","smack","kick","slam","headbutt"]);
const nextStrikeWindow=4;
const hand=Object.freeze({windup:6,recovery:7});
const elbow=Object.freeze({windup:10,recovery:11});
const brow=Object.freeze({windup:12,recovery:12});
export const mountedTiming=(isBrow,isElbow)=>isBrow?brow:isElbow?elbow:hand;
export function recoveryLink(f,g,t){
  return !!(g?.freestyle && g.landed && g.freeCount && !g.freeHold && !g.freeStrike && !g.block &&
    !g.bridge && !g.evade && !f.rideInputs?.length && t<g.freeReady && g.freeReady-t<=nextStrikeWindow);
}
export function mountBudget(f) {
  const g=f.matPlay, next=Math.floor(f.age)+1;
  if(!g?.freestyle || !g.landed || g.bridge || g.evade || g.freeHold ||
      g.freeStrike)return 0;
  if(next<(g.freeReady??0)&&!recoveryLink(f,g,next))return 0;
  const due=Math.max(next,g.freeReady??0);
  return Math.max(0,f.stamina-Math.floor(due/45)+Math.floor((next-1)/45));
}
export function freeEscapeOpen(p,g,next) {
  return p.mode==="grounded" && g.freestyle && g.landed && !g.bridge && !g.evade &&
    p.stamina>=6 && (!!g.freeHold || (g.freeStrike?.at??Infinity)-next>4);
}
export function freeMountCue(m,seat=0,defending=seat===1) {
  const p=m.players[seat],g=p?.matPlay;
  if(defending) {
    if(p?.mode!=="grounded" || g?.id!=="mount")return "Defend the mount · Hold Guard or Dodge the approach";
    if(g.bridge)return "Reversal landed · Getting back up";
    if(!g.landed)return g.evade?"Rolling clear":"Defend the mount · Hold Guard";
    if(p.stamina<4)return "Low stamina · Watch the contact";
    if(p.stamina<6)return "Hold Guard · Too tired to escape";
    if(freeMountReversalOpen(p,g,Math.floor(p.age)+1))return "Reversal opening · Guard + Grab";
    if(g.freeHold)return "Mat hold · Grab or Dodge to escape · Guard softens pressure";
    if(g.freeStrike)return freeEscapeOpen(p,g,Math.floor(p.age)+1)
      ?"Strike coming · Hold Guard or Dodge now":"Strike coming · Hold Guard";
    return "Escape opening · Grab or Dodge";
  }
  if(p?.mode!=="mat" || g?.id!=="mount")return "Hold Guard + Punch to mount beside your downed partner";
  if(g.bridge)return "Mount reversed · Recovering";
  if(!g.freestyle)return "Mounting · Wait for contact";
  if(g.freeHold){
    const pulse=holdPhase(g,p.age);
    return "Mat hold · Grab to release · Dodge to dismount"+(pulse?.remaining<=5?" · Pressure building":
      pulse?.pressure?" · Pressure "+pulse.pressure+"/16":"");
  }
  if(p.rideInputs?.length)return p.rideInputs.map(input=>input.label??(input.body?"Body":"Head")).join(" › ")+" queued · Dodge to dismount";
  if(g.freeStrike)return "Strike committed · Dodge to dismount";
  if(Math.floor(p.age)+1<(g.freeReady??0))return mountBudget(p)>=mountCosts.punch?
    "Queue one strike · Dodge cancels":"Recovering · Dodge to dismount";
  const budget=mountBudget(p);
  if(budget<mountCosts.punch)return "Low stamina · Dodge to dismount";
  if(budget<mountCosts.grapple)return (budget<mountCosts.kick?"Punch":budget<mountCosts.slam?
    "Punch · Body hook · Smack":"Punch · Body hook · Smack · Elbow")+" · Dodge to dismount";
  return "Punch · Kick: Body hook · Smack · Elbow · Headbutt · Grab to hold · Dodge to dismount";
}
const holdCost=mountCosts.grapple;
export function holdPhase(g,age){
  if(!g?.freeHold || g.bridge || g.evade)return;
  const elapsed=Math.max(0,Math.floor(age)-g.freeHold.at);
  return {remaining:18-elapsed%18,pressure:g.freeHold.pressure??0};
}
export function freeMountReversalOpen(p,g,next) {
  const after=next-g.impact;
  return p.mode==="grounded" && g.freestyle && g.landed && !g.bridge && !g.evade &&
    (g.freeCount??0)>0 && g.block && p.stamina>=9 && after>=3 && after<=10;
}
export function advanceFreeMount(m,f,p,g,cmd,defense,life) {
  const {release,terminal,damage,emit,receipt}=life;
  const t=f.age;
  const note=(actor,command,status,reason,move)=>receipt(actor,command,status,reason,{move,actionInstance:actor.actionInstance});
  const cancelTail=reason=>{
    for(const press of f.rideInputs??[])note(f,press,"canceled",reason,"mounted-strike");
    if(f.rideInputs)f.rideInputs.length=0;
  };
  const leave=(defended=false)=>{
    cancelTail(defended?"escaped":"dismounted");
    release(defended);
  };
  g.freestyle=true;
  if(cmd.act==="dodge"){
    if(g.freeStrike)note(f,g.freeStrike.press,"canceled","dismounted",g.freeStrike.move);
    note(f,cmd,"started",undefined,"mount-dismount");
    emit(m,"release",f,p,"Dismounted").mat=true;
    leave();
    return;
  }
  // Pressure buys a response window; a defender who conserves some stamina
  // can always choose an escape between attacks, even while the hold is set.
  const active=g.freeStrike,held=g.freeHold;
  const reversal=defense.act==="grapple" && defense.guard;
  if(reversal)note(p,defense,"rejected",p.stamina<9?"stamina":"timing","bridge_escape");
  const escape=!reversal && ["dodge","grapple","action"].includes(defense.act);
  if(escape && freeEscapeOpen(p,g,t)) {
    p.stamina-=6;
    note(p,defense,"started",undefined,held?"mount-hold-escape":"mount-escape");
    if(active)note(f,active.press,"canceled","escaped",active.move);
    if(cmd.act)note(f,cmd,"rejected","escaped",cmd.act);
    leave(true);
    return;
  }
  if(escape)note(p,defense,"rejected",p.stamina<6?"stamina":"timing","mount-escape");
  if(held && t>held.at && (t-held.at)%18===0) {
    const pressure=(held.pressure??0)+(defense.guard?1:2);
    p.stamina=Math.max(0,p.stamina-(defense.guard?1:2));
    g.freeHold={...held,pressure:Math.min(16,pressure),loadedAt:t,braced:!!defense.guard};
  }
  if(t%45===0)f.stamina=Math.max(0,f.stamina-(held?3:1));
  // A paid strike keeps its wind-up even at zero reserve. Escape,
  // reversal and a deliberate dismount can still interrupt it.
  const paidHold=held && t-held.at<18;
  if(f.stamina<=0 && !active && !paidHold && t>=(g.freeReady??0)){
    emit(m,"release",f,p,"Out of stamina · Dismounted").mat=true;
    leave();
    return;
  }
  // The pounce can own up to three inputs before it lands. Transfer one
  // at a time to the local cadence, keeping the original press identity.
  const ready=!active && !held && t>=(g.freeReady??0);
  if(ready && f.rideInputs?.length) {
    if(!cmd.act)cmd=f.rideInputs.shift();
    else if(["punch","kick","smack","headbutt","slam","grapple"].includes(cmd.act))
      cancelTail("replaced");
  }
  if(g.freeRelease && t-g.freeRelease.at>=9)delete g.freeRelease;
  if(cmd.act==="grapple"){
    if(!held && (active || t<(g.freeReady??0) || f.stamina<holdCost))
      note(f,cmd,"rejected",f.stamina<holdCost?"stamina":"busy","mount-hold");
    else{
      if(!held)f.stamina-=holdCost;
      if(held)g.freeRelease={at:t,heldFor:t-held.at,loadedAt:g.freeHold.loadedAt,braced:g.freeHold.braced};
      g.freeHold=held?null:{at:t};
      note(f,cmd,"started",undefined,held?"mount-release-hold":"mount-hold");
      Object.assign(emit(m,held?"release":"grip",f,p,held?"Hold released":"Mat hold"),{mat:true});
    }
  }
  if(strikeKeys.has(cmd.act)){
    const brow=cmd.act==="headbutt",elbow=cmd.act==="slam",body=cmd.act==="kick"||elbow;
    const smack=(cmd.requestedAct??cmd.act)==="smack";
    const cost=mountCosts[smack?"smack":cmd.act];
    const side=(g.freeCount??0)%2?-g.side:g.side;
    const move=brow?"mat_headbutt":elbow?"mat_elbow":body?"mat_body_hook":smack?"mat_smack":side<0?"mat_left":"mat_right";
    // Give the last four recovery ticks one deliberate follow-up. A block,
    // escape, dismount or already pending pounce tail never creates a link.
    if(recoveryLink(f,g,t) && f.stamina-Math.floor(g.freeReady/45)+Math.floor(t/45)>=cost){
      const label=brow?"Headbutt":elbow?"Elbow":body?"Body":smack?"Smack":"Head";
      f.rideInputs=[{...cmd,body,label}];
      note(f,cmd,"queued","recovery",move);
    }else if(held || active || t<(g.freeReady??0) || f.stamina<cost)
      note(f,cmd,"rejected",f.stamina<cost?"stamina":held?"hold-active":"busy",move);
    else{
      f.stamina-=cost;
      const {windup,recovery}=mountedTiming(brow,elbow);
      g.freeReady=t+windup+recovery;
      g.freeStrike={at:t+windup,press:cmd,move,body,side,smack,...(elbow?{elbow:true}:{}),...(brow?{brow:true}:{})};
      if(!cmd.label)note(f,cmd,"queued","mount",move);
    }
  }
  if(active && t>=active.at){
    const guard=defense.guard && p.stamina>=4;
    const before=p.hp,zone=active.body?"body":"head";
    if(guard){p.stamina-=4;p.blocks++;cancelTail("blocked");}
    else {
      p.hp=Math.max(0,p.hp-damage(m,f,p,{damage:active.brow?11:active.elbow?10:active.body?7:active.smack?5:6},"ground"));
      p.poise=Math.max(0,p.poise-(active.brow?13:active.elbow?12:active.body?8:5));
      f.hits++;
      f.hype=Math.min(100,f.hype+3);
    }
    const impact={mat:true,outcome:guard?"block":"hit",move:active.move,
      attacker:f.slot,defender:p.slot,side:active.side,zone,
      loss:Math.round((before-p.hp)*100)/100,impulse:guard?.36:active.brow?1.02:active.elbow?.95:.67};
    const event=Object.assign(emit(m,guard?"block":"punch",f,p,active.brow?"Mounted headbutt":active.elbow?"Mounted elbow":active.body?"Mounted body shot":active.smack?"Mounted smack":"Mounted punch"),impact);
    stampSurfaceImpact(m,event,p,"ground-strike");
    note(f,active.press,"started",undefined,active.move);
    g.impact=t;g.block=guard;g.freeCount=(g.freeCount??0)+1;
    g.impacts=[...(g.impacts??[]).slice(-7),{t,side:active.side,body:active.body,smack:active.smack,block:guard,...(active.elbow?{elbow:true}:{}),...(active.brow?{brow:true}:{})}];
    g.freeStrike=null;
    if(p.hp<=0){leave();terminal(m,f,p);return;}
  }
  // Remove the scripted endpoint only in this explicit local practice path.
  // Keep a finite pose horizon so the same skeleton can begin its normal reset.
  f.duration=p.duration=Math.max(f.duration,t+32);
  f.matPlay=p.matPlay=g;
}
