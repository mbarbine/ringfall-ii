// src/ground-control-preview.js
// A generic Punch/Kick may still start a standing strike. Only advertise a
// specific ground move when this command can actually start that move.
import {actions, previewMatEntry} from "./mat-exchange.js";
import {canOfferGroundLift} from "./object-context-calls.js";

export function groundShortcut(m,f,p,option,id,local=false) {
  if(m.version<39 || option.enabled===false)return option;
  if(previewMatEntry(m,f,p,option.command,local)?.id===id)return option;
  const cost=actions[id].cost;
  return {...option,enabled:false,reason:f.stamina<cost?
    "Needs "+cost+" stamina":"Reposition for a clear landing"};
}

export function groundEntryAdvice(m,f,p,aim) {
  const guard=aim.guard??f.guard;
  const preview=(act,guard)=>previewMatEntry(m,f,p,{...aim,act,guard});
  const elbow=preview("punch",false),leg=preview("kick",false);
  const mount=preview("punch",true),plunge=preview("kick",true);
  const drag=preview("grapple",guard);
  const cues=guard?[
    drag?.rise&&"Grab to stand behind",mount&&"Punch to mount",plunge&&"Kick to plunge",
    !drag?.rise&&drag&&"Grab hair",!mount&&elbow&&"Release Guard for elbow"
  ]:[
    elbow&&"Punch elbow",leg&&"Kick leg",plunge&&"Guard + Kick plunge",
    mount&&"Guard + Punch mount",drag&&"Grab hair"
  ];
  if(preview("drag",false))cues.unshift("Drag both ankles");
  const cue=cues.filter(Boolean).join(" · ")||
    (f.stamina<actions.elbow_drop.cost?"Recover stamina":"Move for a clear landing");
  return {cue,defense:cue,grab:drag?"Drag":"Grab",
    punch:(guard?mount&&"Mount":elbow&&"Elbow")||"Punch",
    kick:(guard?plunge&&"Plunge":leg&&"Leg drop")||"Kick"};
}

// The extra buttons use fixed modifiers (Kung, Smack, Headbutt). Keep the
// early knockdown queue and the active mount's own follow-ups intact.
export function groundRow(m,f,p,aim,local) {
  if(m.version<39 || f.mode!=="ready" || f.groundPress || p?.mode!=="down" ||
     p.age<24 || m.lock || m.pin || m.standCount || m.intermission || m.result)return;
  const preview=(act,guard=false)=>previewMatEntry(m,f,p,{...aim,act,guard});
  const grab=preview("grapple",aim.guard);
  const slam=local&&previewMatEntry(m,f,p,{...aim,act:"slam"},local);
  return [
    preview("kick")?"Leg drop":"—",
    preview("punch",true)?"Mount":"—",
    slam?actions[slam.id].label:canOfferGroundLift(m,f,p,aim)?"Lift bomb":"—",
    preview("drag")?"Leg drag":grab?.id==="pull_out"?"Pull out":grab?.rise?"Stand behind":grab?"Hair drag":"—",
    preview("kick",true)?"Plunge":"—"
  ];
}
