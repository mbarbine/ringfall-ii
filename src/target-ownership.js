// src/target-ownership.js
// Reciprocal combat ownership outlives directional target suggestions.
const paired = new Map([
  ["grip","held"],["held","grip"],["throw","thrown"],["thrown","throw"],
  ["carrier","carried"],["carried","carrier"],["lock","trapped"],["trapped","lock"],
  ["mat","grounded"],["grounded","mat"],["cover","covered"],["covered","cover"],
  ["snare","caught"],["caught","snare"]
]);
const ropeTransit = new Set(["over-rope","apron","climb-in","spilling","ropehang"]);
export function targetCandidate(m,f,p) {
  return !!p && p!==f && p.slot!==f.slot && !p.eliminated &&
    !(m.options.mode==="tag" && p.slot%2===f.slot%2);
}
export function committedOpponent(m,f) {
  const p=m.players[f.target];
  if(!targetCandidate(m,f,p))return null;
  const counterpart=paired.get(f.mode);
  if(counterpart)return p.mode===counterpart && p.target===f.slot?p:null;
  if((f.mode==="attack" || f.mode==="rush") && p.outside===f.outside && !ropeTransit.has(p.mode))return p;
  return null;
}
