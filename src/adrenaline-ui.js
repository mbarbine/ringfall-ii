// src/adrenaline-ui.js
// Keep optional match tuning off the landing page and announce immunity visibly.
import {adrenalineDefaults,adrenalineBounds,normalizeAdrenalineTuning,adrenalineStatus} from "./adrenaline.js";

const fields={
  durationSeconds:["Fatigue immunity (seconds)",.5],
  healthThreshold:["Wrestler health at or below (%)",1],
  fatigueThreshold:["Wrestler fatigue at or above (%)",1],
  opponentHealthThreshold:["Opponent health at or above (%)",1],
  triggerWindowSeconds:["Maximum random wait while eligible (seconds)",.1],
};

export function installAdrenalineSettings({document,anchor,settings,persist}){
  settings.adrenaline=normalizeAdrenalineTuning(settings.adrenaline)??{...adrenalineDefaults};
  const panel=document.createElement("details");
  panel.id="adrenaline-settings";
  const summary=document.createElement("summary");
  summary.textContent="Adrenaline boost · match rules";
  const note=document.createElement("p");
  note.textContent="One boost across the match when a tired wrestler is low on health and an opponent is healthy. The opponent’s fatigue does not matter. Fatigue returns when immunity ends; health and hit reactions still apply.";
  const enabledLabel=document.createElement("label");
  enabledLabel.className="effect-choice";
  const enabled=document.createElement("input");
  enabled.type="checkbox";enabled.id="adrenaline-enabled";
  enabledLabel.append(enabled,document.createTextNode(" Enable adrenaline in new matches"));
  panel.append(summary,note,enabledLabel);
  const inputs=new Map();
  for(const [key,[title,step]] of Object.entries(fields)){
    const label=document.createElement("label");
    label.textContent=title;
    const input=document.createElement("input");
    input.type="number";input.id="adrenaline-"+key;input.step=String(step);
    [input.min,input.max]=adrenalineBounds[key].map(String);
    label.append(input);panel.append(label);inputs.set(key,input);
  }
  const scope=document.createElement("p");
  scope.textContent="Applies to new local matches and rooms you host. Ranked matches use the standard rules. Replays, saved matchups, practice and matches already underway keep their booked rules. Pausing a local match pauses the boost.";
  const reset=document.createElement("button");
  reset.type="button";reset.id="adrenaline-reset";reset.textContent="Restore adrenaline defaults";
  panel.append(scope,reset);
  anchor.after(panel);
  function refresh(){
    enabled.checked=settings.adrenaline.enabled;
    for(const [key,input] of inputs){
      input.value=String(settings.adrenaline[key]);input.disabled=!enabled.checked;
    }
  }
  function save(){
    const next={version:1,enabled:enabled.checked};
    for(const [key,input] of inputs)next[key]=input.valueAsNumber;
    settings.adrenaline=normalizeAdrenalineTuning(next);
    persist();refresh();
  }
  enabled.addEventListener("change",save);
  for(const input of inputs.values())input.addEventListener("change",save);
  reset.addEventListener("click",()=>{
    settings.adrenaline={...adrenalineDefaults};persist();refresh();
  });
  refresh();
}

export function attachAdrenalineBadge(box){
  const badge=box.ownerDocument.createElement("span");
  badge.className="adrenaline-badge";badge.hidden=true;
  badge.setAttribute("role","timer");badge.setAttribute("aria-live","off");
  box.querySelector("h3").after(badge);
  return (match,fighter)=>{
    const {active,remainingSeconds}=adrenalineStatus(match,fighter);
    box.classList.toggle("adrenaline-active",active);badge.hidden=!active;
    if(!active)return false;
    const seconds=Math.ceil(remainingSeconds);
    const text="Adrenaline · "+seconds+"s";
    if(badge.textContent!==text){
      badge.textContent=text;
      badge.setAttribute("aria-label","Fatigue immunity: "+seconds+" seconds remaining");
    }
    return true;
  };
}
