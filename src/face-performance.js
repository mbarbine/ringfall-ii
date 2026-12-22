// src/face-performance.js
// Rest-relative controls. Signed corners and brows allow a frown or a soft arch.
// Each row is [lip corners, cheek lift, lip separation, brow lift, lid squeeze].
const shapes = {
  welcome:    [.94, .91, .60, .42, .12],
  delighted:  [1,   .99, .85, .60, .19],
  playful:    [.89, .80, .51, .68, .10],
  beaming:    [.99, .94, .69, .21, .25],
  confident:  [.83, .78, .45, .20, .09],

  resolve:    [-.16, .15, .04, -.58, .18],
  exertion:   [-.23, .31, .49, -.72, .34],
  flinch:     [-.56, .57, .57, -.44, .81],
  winded:     [-.20, .15, .65, .17, .29],
  challenge:  [.52, .40, .64, -.22, .17],

  triumph:    [.96, .95, .92, .34, .26],
  relief:     [.66, .60, .43, .46, .39],
  pride:      [.73, .66, .19, .19, .10],
  disbelief:  [.43, .49, .73, .98, .02],
  roar:       [.35, .60, 1,  -.66, .25],
  exhausted:  [.46, .51, .57, .20, .48],
  defiance:   [.54, .55, .31, -.60, .27],

  stunned:    [-.26, .14, .55, .81, .05],
  frustration:[-.68, .40, .24, -.80, .41],
  rueful:     [-.48, .28, .09, .33, .32],
  aching:     [-.71, .59, .40, -.42, .72],
  spent:      [-.39, .19, .68, .05, .59],
  dazed:      [-.25, .13, .38, .10, .85],

  uncertain:  [-.21, .24, .26, .74, .13],
  resigned:   [-.42, .25, .39, .22, .42],
};
export const families = Object.freeze(Object.keys(shapes));
const entrances=families.slice(0,5);
export const deliveries = ['steady', 'bright eyes', 'one-sided', 'exhale'];
const clamp = (x,low=0,high=1)=>Math.max(low,Math.min(x,high));
const ease = x=>{const u=clamp(x);return u*u*(3-2*u);};

// 5 strengths × 4 deliveries × 2 lead sides. Stable family-local ordinals
// make each study reproducible without loading a catalogue in the game.
export function faceRecipe(family,variant) {
  if(!Object.hasOwn(shapes,family)||!Number.isInteger(variant)||variant<0||variant>=40)
    throw new RangeError('Unknown expression');
  const [corner,cheek,part,brow,lid]=shapes[family];
  const strength=variant%5, delivery=Math.floor(variant/5)%4;
  const side=variant<20?-1:1;
  const gain=.64+.09*strength;
  return {
    family,variant,
    corner:corner*gain, cheek:cheek*gain,
    part:clamp(part*gain+[0,.03,-.08,.18][delivery]),
    brow:clamp(brow*gain+[0,.26,.08,-.14][delivery],-1),
    lid:clamp(lid*gain+[0,-.06,.10,.05][delivery]),
    bias:side*gain*[.055,.10,.26,.075][delivery]
  };
}

function pick(seed,id,slot,finish) {
  let n=(seed^Math.imul(slot+1,0x9e3779b1)^Math.imul(finish,0x85ebca6b))>>>0;
  for(let i=0;i<id.length;i++)n=Math.imul(n^id.charCodeAt(i),16777619);
  n=Math.imul(n^(n>>>16),0x7feb352d);
  return (n^(n>>>15))>>>0;
}

function ending(result,f,condition,roll) {
  if(result.winner==null)return roll%2?'uncertain':'resigned';
  const won=result.team!=null?f.slot%2===result.team:result.winner===f.slot;
  const tired=condition.reserve<.25||f.hp<38||result.tick>60*150;
  const hurt=condition.regions.head>.55||f.hp<45;
  const knockout=/knockout|ten-count/i.test(result.method);
  if(won){
    if(tired||hurt)return ['relief','exhausted','disbelief','defiance','triumph'][roll%5];
    if(knockout)return ['roar','pride','defiance'][roll%3];
    if(result.method==='Submission')return ['relief','pride','roar'][roll%3];
    return ['triumph','disbelief','pride','roar','relief'][roll%5];
  }
  if(knockout||f.mode==='out')return 'dazed';
  if(hurt||result.method==='Submission')return roll%2?'aching':'spent';
  return tired?['spent','rueful','frustration'][roll%3]:['stunned','frustration','rueful'][roll%3];
}

// Two rematches can land on the same study. Vary the final breath, brow
// and leading corner independently without adding a draw to the simulation.
function finishDetails(cue,n){
  const breath=(n&1023)/1023-.5;
  const brow=((n>>>10)&1023)/1023-.5;
  const lead=(n>>>20)/4095-.5;
  cue.part=clamp(cue.part+.20*breath);
  cue.lid=clamp(cue.lid-.12*brow);
  cue.brow=clamp(cue.brow+.22*brow,-1);
  cue.bias*=1+.64*lead;
  return cue;
}

// Read only the current sample. Never consume a match RNG draw or accumulate
// state across frames. A seek and a paused result must give the same face.
export function facePerformance(m,f,condition,reduced=false) {
  if(!m||!(m.version>=39)||m.showground||f.exploring||m.options?.mode==='training')return null;
  const end=m.result;
  const n=pick(m.options?.seed,f.id,f.slot,end?.tick??0);
  const roll=Math.floor(n/40);
  let family,weight=1,variant=n%40;
  if(end){
    family=ending(end,f,condition,roll);
    if(!reduced&&m.showcase!=null&&Number.isFinite(end.tick)){
      const age=m.tick-end.tick;
      const rise=32+(n>>>28);
      weight=ease((age-4)/rise)*(1-.12*ease((age-86)/50));
    }
  }else{
    const age=m.atBell?0:m.tick;
    const greeting=f.salute&&!f.salute.winning;
    // Ease out over the first six frames of commitment. A released guard
    // must not restart the welcome, nor can a fresh strike inherit a grin.
    let welcome=greeting?1:age<96?1-ease((age-34)/62):0;
    if(welcome&&!greeting){
      for(const p of m.players){
        if(p.reaction||p.eliminated||p.actionInstance>1){welcome=0;break;}
        const started=Math.min(p.lastGuard??Infinity,p.actionInstance?p.actionStartedAt:Infinity);
        if(Number.isFinite(started))welcome*=1-ease((age-started+1)/6);
        else if(p.mode!=='ready'||p.guard){welcome=0;break;}
      }
    }
    if(welcome>0){
      // Rotate the welcome across seats, even when the same character
      // appears twice. Each keeps its own strength, side and delivery.
      const lead=f.slot===0?roll:Math.floor(pick(m.options?.seed,m.players[0].id,0,0)/40);
      family=entrances[(lead+f.slot)%entrances.length];
      // The quietest entrance still needs to read clearly at ring distance.
      variant=variant-variant%5+3+variant%2;
      weight=welcome;
    }else{
      const since=m.tick-(f.reaction?.t??-Infinity);
      if(since>=0&&since<29){
        family='flinch';weight=Math.sin(Math.PI*Math.sqrt(since/29))**2;
      }else if(f.mode==='taunt'||['attack','throw','grip','lock','carrier','mat','cover'].includes(f.mode)){
        family=f.mode==='taunt'?'challenge':'exertion';
        weight=Math.sin(Math.PI*clamp(f.age/Math.max(1,f.duration)))**2;
      }else if(f.guard){
        family='resolve';weight=.75;
      }else if(condition.breath>.01&&f.mode==='ready'){
        family='winded';weight=condition.breath*(reduced ? .55 : .52+.22*Math.sin(m.tick*.098+f.slot*1.63));
      }else return null;
    }
  }
  const cue=faceRecipe(family,variant);
  cue.weight=weight;
  return end?finishDetails(cue,n):cue;
}
