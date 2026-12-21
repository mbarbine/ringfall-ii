// src/grip-policy.js
// Recorded on fresh match cards. A successful tie pays once, at entry.
export const gripPolicy="entry-only-v5";
export const ropeControl=m=>m.version>=39 && m.options?.gripPolicy===gripPolicy && m.options.mode==="singles";
const rearPolicy=m=>m.options?.gripPolicy===gripPolicy || m.options?.gripPolicy==="entry-only-v4";
export const rearControl=m=>m.version>=39 && rearPolicy(m);
const linkedPolicy=m=>rearPolicy(m) || m.options?.gripPolicy==="entry-only-v3";
export const linkedClinch=m=>m.version>=39 && linkedPolicy(m);
export const carryTransfer=m=>linkedPolicy(m)||m.options?.gripPolicy==="entry-only-v2";
export const entryOnly=m=>carryTransfer(m)||m.options?.gripPolicy==="entry-only-v1";
export const liftPending=(m,f)=>carryTransfer(m) && f.commit?.act==="prop" && engaged(m,f);
export function engaged(m,f,p=m.players?.[f?.target]){
 return entryOnly(m)&&f?.mode==="grip"&&p?.mode==="held"&&
  f.target===p.slot&&p.target===f.slot&&!f.eliminated&&!p.eliminated&&f.outside===p.outside;
}
export function gripSelection(m,f,p){
 return engaged(m,f,p)?{...f,stamina:100}:f;
}
