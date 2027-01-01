// src/tag-team.js
// Share eligibility and ordering between the Action prompt and the authority.
export function tagOpportunity(m,f) {
  if(m.options.mode!=="tag" || f.mode!=="ready")return null;
  let best=null, range=1.75;
  for(const mate of m.players){
    if(mate.slot===f.slot || mate.slot%2!==f.slot%2 || mate.eliminated || mate.outside!==f.outside)continue;
    // Breaking the count takes precedence over a nearby tandem opportunity.
    if(m.pin?.defender===mate.slot && m.pin.age>12 && f.stamina>=9 &&
       Math.hypot(f.x-mate.x,f.z-mate.z)<1.9)return {kind:"save",mate};
    if(mate.mode!=="grip" || f.stamina<14 || mate.stamina<6)continue;
    const held=m.players[mate.target];
    if(held?.mode!=="held" || held.target!==mate.slot || held.slot%2===f.slot%2)continue;
    const distance=Math.hypot(f.x-held.x,f.z-held.z);
    if(distance<range){
      best={kind:"tandem",mate,held};
      range=distance;
    }
  }
  return best;
}
