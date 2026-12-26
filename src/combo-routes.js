// Presentation only: show the shortest affordable recipe for each distinct
// next button after a confirmed hit on the same standing target.
import {comboMayContinue,extensionRecipes} from "./modern-combo-catalog.js";
const standing=new Set(["stun","ready","taunt","attack"]);
const names={P:"Punch",K:"Kick"};

export function playableComboRoutes(m,f,p,recipes,moves,inStride,eligibleImmediateExtension) {
  const combo=f.combo,prefix=combo?.code;
  if(!p||f.eliminated||p.eliminated||!prefix||!comboMayContinue(recipes,prefix)||m.tick>combo.until||
    p.slot!==combo.target||f.outside!==p.outside||!standing.has(p.mode)||
    f.pendingPresses?.length||f.buffer||f.guard||f.flight||f.airFrom||inStride(f)||f.groundPress||
    !["ready","attack"].includes(f.mode)||f.mode==="attack"&&!f.confirmed)return;

  const byNext=new Map();
  for(const [code,recipe] of Object.entries(recipes)) {
    if(!code.startsWith(prefix))continue;
    const steps=code.slice(prefix.length);
    if(!/^[PK]+$/.test(steps))continue;
    const cost=moves[recipe.move]?.staminaCost;
    if(!Number.isFinite(cost)||f.stamina<cost)continue;
    // A single remaining local extension must be eligible under the same
    // neutral-input selector as authority, not just affordable by nominal cost.
    // Keep ordinary, archived and longer prospective routes unchanged.
    if(steps.length===1&&extensionRecipes[code]===recipe&&eligibleImmediateExtension&&
      !eligibleImmediateExtension(code,recipe))continue;
    const next=steps[0],old=byNext.get(next);
    if(!old||steps.length<old.steps.length)
      byNext.set(next,{next,steps,code,name:recipe.name});
  }
  const choices=[...byNext.values()].sort((a,b)=>a.steps.length-b.steps.length||a.next.localeCompare(b.next));
  if(!choices.length)return;
  const cue=choices.map(choice=>choice.steps.split("").map(step=>choices.length===1?names[step]:step).join(" › ")+" · "+choice.name).join("  /  ");
  return {next:choices[0].next,choices,cue};
}
