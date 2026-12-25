// src/cinematic-quality.js
// Presentation-only Cinematic tier: fidelity ladder, filmic grade values and
// a frame-time governor. Nothing here reads or writes simulation state; the
// governor only ever lowers the *effective* presentation tier beneath the
// player's selected tier, and lower device classes keep their own budgets.
export const QUALITY_LADDER=["performance","auto","cinema","cinematic"];
export const CINEMATIC_PIXELS=12441600; // 1.5x the cinema tier's 8,294,400.
export const CINEMATIC_MIN_DENSITY=1.5;

export function ladderIndex(tier){
  const i=QUALITY_LADDER.indexOf(tier);
  return i<0?1:i; // Unknown values behave as the long-standing Auto tier.
}

// The selected tier is a ceiling, never a promise the device must keep.
// Phones and reduced-motion players resolve Cinematic down to Cinema: the
// tier exists to spend spare desktop headroom, not to tax handhelds.
export function resolveSelectedTier(requested,{phone=false,reducedMotion=false}={}){
  if(requested!=="cinematic")return requested??"auto";
  if(phone||reducedMotion)return "cinema";
  return "cinematic";
}

export function tierPixelCap(tier,budgetCap){
  if(tier==="cinematic")return 3;
  if(tier==="cinema")return 2;
  return budgetCap;
}

// Filmic grade anchored to the Dec 25 reference: warm sun-bleached
// highlights, gentle halation, a vignette and a whisper of grain. Values are
// multipliers against the player's own Film contrast dial (studio.grade),
// so a player who turns the grade down turns the whole treatment down.
export function filmicGrade(tier,studioGrade=1){
  const g=Math.max(0,Math.min(1.5,Number.isFinite(studioGrade)?studioGrade:1));
  if(tier==="cinematic")return {sun:.55*g, grain:.045*g, vignette:.34, glare:1.6*g, targetCap:6220800};
  if(tier==="cinema")return {sun:.25*g, grain:.018*g, vignette:.23, glare:Math.min(1,g), targetCap:4150000};
  return {sun:0, grain:0, vignette:.23, glare:0, targetCap:2360000};
}

// Frame-time governor for the Cinematic tier. It watches an exponential
// moving average of *presentation* frame times (the same dt the frame
// budget already observes — never the simulation clock). Sustained pressure
// steps the effective tier down one rung at a time; recovery is deliberately
// slower than demotion and can never rise above the selected tier, so the
// tier cannot oscillate or make a struggling device choppier than the
// player's previous setting would have.
export class CinematicGovernor{
  constructor(selected="cinematic"){
    this.selected=selected;
    this.effective=selected;
    this.average=1/60;
    this.badFrames=0;
    this.goodFrames=0;
    this.cooldown=0;
    this.enabled=selected==="cinematic";
  }
  reset(selected=this.selected){
    this.selected=selected;
    this.effective=selected;
    this.average=1/60;
    this.badFrames=0;
    this.goodFrames=0;
    this.cooldown=0;
    this.enabled=selected==="cinematic";
    return this.effective;
  }
  // Returns the effective tier after observing one presented frame.
  // dt mirrors observeFrameBudget's contract: non-finite, non-positive and
  // background-suspension samples (>1s) are ignored, never punished.
  observe(dt){
    if(!this.enabled)return this.effective;
    if(!Number.isFinite(dt)||dt<=0||dt>1){this.badFrames=0;return this.effective;}
    const sample=Math.min(dt,.12);
    this.average+=.09*(sample-this.average);
    if(this.cooldown>0)this.cooldown--;
    const atFloor=ladderIndex(this.effective)<=ladderIndex("auto");
    if(this.average>23/1000&&!atFloor){
      this.goodFrames=0;
      if(++this.badFrames>=90&&this.cooldown===0){
        this.effective=QUALITY_LADDER[ladderIndex(this.effective)-1];
        this.badFrames=0;
        this.cooldown=240;
      }
    }else if(this.average<14.5/1000){
      this.badFrames=0;
      const belowSelected=ladderIndex(this.effective)<ladderIndex(this.selected);
      if(belowSelected&&++this.goodFrames>=900&&this.cooldown===0){
        this.effective=QUALITY_LADDER[ladderIndex(this.effective)+1];
        this.goodFrames=0;
        this.cooldown=600;
      }
    }else{
      this.badFrames=0;
      this.goodFrames=0;
    }
    return this.effective;
  }
}
