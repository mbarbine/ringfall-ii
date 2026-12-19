// Fit a low-kick check to the middle of the defender's raised shin, not
// to the knee, which is the origin of the rendered Shin bone.
export function checkedShinTarget(out,scratch,chain,{rules,kick,guarded,zone}) {
 if(rules<39 || !kick || !guarded || zone!=="leg" || !chain?.lower || !chain.tip)return false;
 chain.lower.getWorldPosition(out);
 chain.tip.getWorldPosition(scratch);
 out.lerp(scratch,.38);
 return true;
}
