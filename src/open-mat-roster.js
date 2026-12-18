import {roster} from "./league.js";

// Exhibition rights and match unlocks are unaffected. Only the local Gym
// offers a practice preview of every built-in catalog entry.
export const openMatRoster=Object.freeze(roster.map(({id,name})=>Object.freeze({id,name})));
const catalog=new Set(openMatRoster.map(wrestler=>wrestler.id));
export function normalizeOpenMatCast(top,bottom) {
  return [catalog.has(top)?top:"chad",catalog.has(bottom)?bottom:"dale"];
}
