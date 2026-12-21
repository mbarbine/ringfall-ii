import {signatureCue} from './signature-cue.js';
import {bufferedLanding} from "./carry-release.js";
import {moves} from "./league.js";
import {engaged,liftPending,ropeControl} from "./grip-policy.js";
import {gripControlLabels} from "./grip-control-labels.js";
// Presentation only: these are existing command bindings, not new commands.
export function gripActionGuide(match, fighter, venue, keys, touch=false, grabThrows=false) {
  if(match?.phase!=="live" || match.version<39 || match.result || match.intermission ||
     match.pin || match.lock || match.standCount || fighter?.mode!=="grip" ||
     fighter.tieFinish)return "";
  const held=match.players[fighter.target];
  const labels=gripControlLabels(match,fighter,keys,touch,grabThrows);
  if(!labels)return "";
  const binding=(act,fallback,pad)=>{
    const key=Object.keys(keys).find(k=>keys[k]===act)??fallback;
    return [key?.replace(/^(Key|Digit)/,""),pad].filter(Boolean).join(" / ");
  };
  const grab=binding("grapple","KeyL","X"), action=binding("action","KeyE","Y");
  const throwKey=binding("throw",null,"RB+View"), dodge=binding("dodge",null,"LB");
  const slam=binding("slam",keys.KeyN&&keys.KeyN!=="slam"?null:"KeyN","RB+↓");
  const corner=binding("corner",null,"LT");
  const linked=engaged(match,fighter,held);
  const whip=venue?.ring && !fighter.outside && (linked||fighter.stamina>=8);
  const submission=fighter.rear && match.players.length===2 &&
    match.options.format!=="brawl" && !fighter.outside && (linked||fighter.stamina>=10);
  const cornerChoice=match.options.mode==="royale"?"Over ropes (Corner)":"Corner";
  if(linked){
    const queue=(fighter.pendingPresses??[]).map(r=>r.command);
    const pending=fighter.commit??queue[0];
    const time=Math.max(0,fighter.duration-fighter.age)/60;
    const finish=signatureCue(match,fighter);
    const name=command=>finish && !command.guard && (command.requestedAct??command.act)==="action"?
      finish.displayName:fighter.rear && command.releaseCall && moves[command.releaseCall]?moves[command.releaseCall].displayName:({slam:"Slam",throw:"Throw",fly:"Fly",action:"Action",
      punch:"Punch",kick:"Knee",smack:"Smack",kung:"Kung",headbutt:"Headbutt",corner:"Corner",prop:"Lift"})[command.requestedAct??command.act]??"Move";
    if(liftPending(match,fighter)){
      const lane=bufferedLanding(fighter,queue[0]);
      const label=lane?moves[lane.id].displayName:"Punch, Kick, Grab, Action or Slam";
      return "QUEUED · Lift → "+label+" · Guard cancels";
    }
    if(pending){
      const list=fighter.commit?[fighter.commit,...queue]:queue;
      return "QUEUED · "+list.slice(0,3).map(name).join(" → ")+(list.length>3?" +"+(list.length-3):"")+" · Guard cancels";
    }
    const release=finish&&!fighter.guard?
      (touch?"Finish":action)+" · "+finish.displayName+" · "+labels.release:labels.release;
    const link=fighter.inside??(fighter.insideLink?.until>=match.tick?fighter.insideLink:null);
    const position=fighter.rear?"REAR":link?"INSIDE "+Math.min(3,link.chain)+"/3":"GRIP";
    const ropes=whip && ropeControl(match) && !fighter.rear && !fighter.inside?
      (touch?"Hold Guard for Irish whip":"Run + Grab for Irish whip"):"";
    const extra=fighter.gripLink==="inside"?"Chain finish ready · Throw or Slam":fighter.rear?"Throw · Neutral German · Forward Nelson · Side Olympic"+(submission?" · Guard + Action for hold":""):"Punch or Kick inside";
    return [position+" · "+time.toFixed(1)+"s · "+release,
      fighter.inside?.outcome==="block"?"Blocked · Watch for a reversal":extra+(whip?" · "+cornerChoice+" "+(touch?"in More":corner):""),[labels.lift,ropes].filter(Boolean).join(" · ")].filter(Boolean).join("\n");
  }
  if(fighter.commit)return "RELEASE QUEUED · "+(fighter.commit.act==="slam"?"Slam":fighter.commit.act==="throw"?"Throw":"Action")+" · Hold position";
  return [
    fighter.rear?"REAR GRIP · Steer for a different release":"FRONT GRIP · Steer to choose the throw",
    touch?"More → Throw  ·  Slam for power":`Throw ${throwKey}  ·  Slam ${slam}`,
    whip ? (touch?`Ropes: push stick to edge + Grab  ·  More → ${cornerChoice}`:`Ropes: steer + Shift / L3 + Grab (${grab})  ·  ${cornerChoice} ${corner}`) : "",
    fighter.rear ? (submission ? (touch?"Guard + Action: submission":`Guard + Action (${action}): submission`) : "") :
      (touch?"Guard + Action: takedown  ·  More → Dodge: switch behind":`Guard + Action (${action}): takedown  ·  Dodge ${dodge}: switch behind`),
  ].filter(Boolean).join("\n");
}
