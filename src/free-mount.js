import {stampSurfaceImpact} from "./surface-impact.js";
// Opt-in local practice only. Never select this from a saved match, room or replay.
export const freeMountLesson=Object.freeze({
  id:"free-mount",title:"Open mat practice",drill:"mat",
  line:"Guard + Punch to mount · Punch, Body Hook, Smack, Elbow or Headbutt · Grab for hold · Dodge to dismount",
  script:Object.freeze({})
});
export function freeMountCue(m,seat=0,defending=seat===1) {
  const p=m.players[seat],g=p?.matPlay;
  if(defending) {
    if(p?.mode!=="grounded" || g?.id!=="mount")return "Defend the mount · Hold Guard or Dodge the approach";
    if(g.bridge)return "Reversal landed · Getting back up";
    if(p.stamina<4)return "Low stamina · Watch the contact";
    if(p.stamina<6)return "Hold Guard · Too tired to escape";
    if(freeMountReversalOpen(p,g,p.age+1))return "Reversal opening · Guard + Grab";
    if(g.freeHold)return "Mat hold · Grab or Dodge to escape";
    if(g.freeStrike)return "Strike coming · Hold Guard";
    return "Escape opening · Grab or Dodge";
  }
  if(p?.mode!=="mat" || g?.id!=="mount")return "Hold Guard + Punch to mount beside your downed partner";
  if(g.bridge)return "Mount reversed · Recovering";
  if(!g.freestyle)return "Mounting · Wait for contact";
  if(g.freeHold)return "Mat hold · Grab to release · Dodge to dismount";
  if(g.freeStrike)return "Strike committed · Time the next tap";
  return "Punch · Kick: Body hook · Smack · Elbow · Headbutt · Grab to hold · Dodge to dismount";
}
const cadence=13, staminaPerStrike=4, holdCost=9;
export function freeMountReversalOpen(p,g,next) {
  const after=next-g.impact;
  return p.mode==="grounded" && g.freestyle && g.landed && !g.bridge && !g.evade &&
    (g.freeCount??0)>0 && g.block && p.stamina>=9 && after>=3 && after<=10;
}
export function advanceFreeMount(m,f,p,g,cmd,defense,life) {
  const {release,terminal,damage,emit,receipt}=life;
  const t=f.age;
  const note=(actor,command,status,reason,move)=>receipt(actor,command,status,reason,{move,actionInstance:actor.actionInstance});
  const leave=(defended=false)=>release(defended);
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
  const active=g.freeStrike,held=g.freeHold,until=active?.at??Infinity;
  const reversal=defense.act==="grapple" && defense.guard;
  if(reversal)note(p,defense,"rejected",p.stamina<9?"stamina":"timing","bridge_escape");
  const escape=!reversal && ["dodge","grapple","action"].includes(defense.act);
  if(escape && p.stamina>=6 && (held || until-t>4)) {
    p.stamina-=6;
    note(p,defense,"started",undefined,held?"mount-hold-escape":"mount-escape");
    if(active)note(f,active.press,"canceled","escaped",active.move);
    leave(true);
    return;
  }
  if(held && t>held.at && (t-held.at)%18===0) {
    const pressure=(held.pressure??0)+(defense.guard?1:2);
    p.stamina=Math.max(0,p.stamina-(defense.guard?1:2));
    g.freeHold={...held,pressure:Math.min(16,pressure)};
  }
  if(t%45===0)f.stamina=Math.max(0,f.stamina-(held?3:1));
  if(f.stamina<=0){
    if(active)note(f,active.press,"canceled","stamina",active.move);
    emit(m,"release",f,p,"Out of stamina · Dismounted").mat=true;
    leave();
    return;
  }
  if(cmd.act==="grapple"){
    if(!held && (active || t<(g.freeReady??0) || f.stamina<holdCost))
      note(f,cmd,"rejected",f.stamina<holdCost?"stamina":"busy","mount-hold");
    else{
      if(!held)f.stamina-=holdCost;
      g.freeHold=held?null:{at:t};
      note(f,cmd,"started",undefined,held?"mount-release-hold":"mount-hold");
      Object.assign(emit(m,held?"release":"grip",f,p,held?"Hold released":"Mat hold"),{mat:true});
    }
  }
  if(["punch","smack","kick","slam","headbutt"].includes(cmd.act)){
    const brow=cmd.act==="headbutt",elbow=cmd.act==="slam",body=cmd.act==="kick"||elbow;
    const smack=(cmd.requestedAct??cmd.act)==="smack";
    const cost=brow?9:elbow?8:staminaPerStrike+(body||smack?1:0);
    const side=(g.freeCount??0)%2?-g.side:g.side;
    const move=brow?"mat_headbutt":elbow?"mat_elbow":body?"mat_body_hook":smack?"mat_smack":side<0?"mat_left":"mat_right";
    if(held || active || t<(g.freeReady??0) || f.stamina<cost)
      note(f,cmd,"rejected",f.stamina<cost?"stamina":held?"hold-active":"busy",move);
    else{
      f.stamina-=cost;
      g.freeReady=t+(brow?24:elbow?21:cadence);
      g.freeStrike={at:t+(brow?12:elbow?10:6),press:cmd,move,body,side,smack,...(elbow?{elbow:true}:{}),...(brow?{brow:true}:{})};
      note(f,cmd,"queued","mount",move);
    }
  }
  if(active && t>=active.at){
    const guard=defense.guard && p.stamina>=4;
    const before=p.hp,zone=active.body?"body":"head";
    if(guard){p.stamina-=4;p.blocks++;}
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
