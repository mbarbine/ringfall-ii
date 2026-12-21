import { hasReserve } from "./endurance.js";
// Shared timing for the match authority, player cues and replay.
// A fresh tie settles at pose age ten. Preserve a complete response after it.
export const gripTicks=m=>m.version>=32?23:m.version>=26?32:22;
export const lowThrow = id => id === "arm_drag" || id === "takedown";
export const counterOpen = f => f.mode==="held" && f.age>=(f.rear?10:5) && f.age<(f.rear?25:22);
export const counterCost = f => 8+6*(f.switches??0);
export const beatOpen = age => age%42>=20 && age%42<36;
export const controlMoves = {punch:"german_suplex",kick:"full_nelson_slam",grapple:"olympic_slam"};
export const tactic = stats => stats.technique>=90 ? "Mat technician" : stats.speed>=86 ? "Counter striker" : stats.power>=89?"Power wrestler":"All-rounder";

export function holdAdvice(m,f){
  if(m.lock){
    const lock=m.lock,beat=Math.floor(lock.age/42),owner=lock.owner===f.slot;
    const pressed=(owner?lock.attack:lock.escape)===beat;
    const cue=pressed?"Beat taken":beatOpen(lock.age)?(owner?"ACTION NOW":"GRAB NOW"):"Watch the beat";
    return cue+" · "+(owner?(hasReserve(m,m.players[lock.defender])?"Wear them down":"Press for the tap"):"Fight the hold")+" · Pressure "+lock.score+"% · "+(beat+1)+"/6";
  }
  if(f.mode==="held" && m.version>=5){
    if(!counterOpen(f))return (f.rear?"Rear hold":"Tie-up")+" · Watch the counter";
    return f.switches>=2||f.stamina<counterCost(f)?"GRAB NOW · Break free":"GRAB NOW · Guard + Grab to reverse for "+counterCost(f)+" stamina";
  }
  if(f.mode!=="grip")return "";
  if(f.commit)return (m.version>=26 && f.commit.act?"Queued "+f.commit.act:"Release set")+" · "+((Math.max(0,gripTicks(m)-m.tick+f.claspAt))/60).toFixed(1)+"s · Dodge to switch";
  if(m.version>=39) {
    if(f.rear)return f.age<19?"Switching behind · Choose your follow-up":
      "Rear control · Punch or Kick inside · Action or Throw to release"+
      (m.players.length===2&&!f.outside&&m.options.format!=="brawl"&&f.stamina>=10?" · Guard + Action for a hold":"");
    if(f.inside?.outcome==="block")return "Guarded · Watch the counter";
    return (f.inside?"Inside "+Math.min(f.inside.chain,3)+"/3 · ":"Tie-up · ")+
      "Punch or Knee inside · Action, Throw or Slam to finish · Dodge to switch behind";
  }
  if(m.version>=37 && !f.rear && m.options.mode!=="training")
    return f.inside?.outcome==="block"?"Guarded · Watch the counter":
      (f.inside?"Inside "+f.inside.chain+"/5 · ":"")+"Punch or Knee · Slam to throw · Dodge to switch";
  if(m.version>=30 && !f.rear && m.options.mode!=="training" && f.inside)
    return "Inside "+f.inside.chain+"/5 · "+(f.inside.outcome==="block"?"Guarded · Watch the counter":"Punch or Kick · Grab to throw");
  if(f.rear)return f.age<19?"Switching behind · Choose your follow-up":"Rear control · Punch suplex · Kick slam · Grab toss"+
    (m.players.length===2&&!f.outside&&m.options.format!=="brawl"&&f.stamina>=10?" · Guard + Action for a hold":"");
  if(m.version>=30 && !f.gripSpent && m.options.mode!=="training")
    return "Double tap Punch or Kick inside · Grab to throw · Dodge to switch";
  if(m.version>=17 && m.options.mode!=="training" && f.stamina>=12 && !f.gripLink && f.hype<75)
    return "F / R3 Lift · Guard + Punch or Kick inside · Dodge to switch";
  if(m.version>=10 && m.options.mode!=="training" && !f.gripSpent)
    return "Guard + Punch or Kick inside · Dodge to switch · Action to throw";
  if(m.version>=7 && m.options.mode!=="training")return "Guard + Action to trip · Add left or right to arm drag · Dodge to switch";
  return m.options.mode==="training"&&["switch","pressure"].includes(m.options.drill)?"Tie-up · Dodge to switch behind":"";
}
