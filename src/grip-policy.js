// src/grip-policy.js
// Recorded on fresh match cards. A successful tie pays once, at entry.
export const gripPolicy="entry-only-v2";
export const entryOnly=m=>m.options?.gripPolicy===gripPolicy||m.options?.gripPolicy==="entry-only-v1";
export const liftPending=(m,f)=>m.options?.gripPolicy===gripPolicy && f.commit?.act==="prop" && engaged(m,f);
export function engaged(m,f,p=m.players?.[f?.target]){
 return entryOnly(m)&&f?.mode==="grip"&&p?.mode==="held"&&
  f.target===p.slot&&p.target===f.slot&&!f.eliminated&&!p.eliminated&&f.outside===p.outside;
}
export function gripSelection(m,f,p){
 return engaged(m,f,p)?{...f,stamina:100}:f;
}
