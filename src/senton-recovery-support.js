// Senton recovery contacts are selected from recorded state, not render history.
const unit=n=>Math.max(0,Math.min(1,n));
const ease=n=>{const t=unit(n);return t*t*(3-2*t);};
const window=(age,a,b,c,d)=>ease((age-a)/(b-a))*(1-ease((age-c)/(d-c)));

export function sentonRecoverySupport(rules,f,lead) {
 const g=f.matPlay;
 if(rules<39 || f.mode!=="mat" || f.action!=="senton" ||
     g?.landed!==true || g.evade || !Number.isFinite(g.impact))return null;
 const t=f.age-g.impact;
 const lag=lead?0:4;
 // Catch the weight with one hand first; the other joins, then its boot
 // plants late enough to let the lead leg take the load.
 const hand=window(t-lag,5,12,17,25);
 const boot=window(t-lag,12,20,30,37);
 if(!hand&&!boot)return null;
 return {hand,boot};
}

export function supportHeight(authored,floor,weight) {
 return weight===0?authored:weight===1?floor:authored+(floor-authored)*weight;
}
