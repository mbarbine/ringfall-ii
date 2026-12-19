// src/pair-recovery.js
// Only invalid reciprocal ownership is repaired; never interrupt a valid pair.
const counterparts={grip:"held",held:"grip",throw:"thrown",thrown:"throw",carrier:"carried",carried:"carrier"};
export function orphanedPairs(players){
 const result=[];
 for(const fighter of players){
  const mode=counterparts[fighter.mode];if(!mode||fighter.eliminated)continue;
  const partner=players[fighter.target];
  if(!partner||partner===fighter||partner.eliminated||partner.mode!==mode||partner.target!==fighter.slot)
    result.push({fighter,partner:partner&&partner!==fighter?partner:null});
 }
 return result;
}
