// Rig-space correction for the existing Headbutt. Sample the current pose
// envelope, not the last rendered frame, so a seek has the same target.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const ease=n=>{const t=clamp(n,0,1);return t*t*(3-2*t);};
export function headbuttOffset(v,phase,contact,guarded) {
  const fit=ease((phase-.2)/.4)*(1-ease((phase-1.28)/.67));
  const align=ease((phase-.28)/.42)*(1-ease((phase-1.04)/.66));
  const reset=ease((phase-1)/.57);
  const clearance=guarded?.31:.207+.065*reset;
  const gap=v.z-clearance;
  v.x=contact?clamp(v.x,-.065,.065)*align:0;
  v.y=contact?clamp(v.y,-.13,.15)*align:0;
  v.z=gap<0?Math.max(-.32,gap)*fit:contact?Math.min(.085,gap)*align*(1-reset):0;
  return v;
}
