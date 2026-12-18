// Local Gym partner only. The policy reads visible match state, never player input.
const attackPause=20;
export function openMatSeat(mode) {
  return mode==="defend"?1:0;
}

export function openMatPartner(m,mode) {
  if(m?.version!==39 || m.options?.mode!=="training" || m.options.drill!=="mat" ||
     m.players.length!==2 || m.phase!=="live")return {};
  const [rider,defender]=m.players;
  const g=rider.matPlay;
  if(mode==="defend") {
    if(rider.mode==="ready" && defender.mode==="down" && !defender.wake &&
       m.tick>=(defender.matSafeUntil??0))return {act:"punch",guard:true};
    if(rider.mode!=="mat" || g?.id!=="mount" || !g.landed || g.evade || g.freeStrike || g.freeHold)
      return {};
    const next=Math.floor(rider.age)+1;
    const sinceContact=next-(g.impact??25);
    if(sinceContact>=attackPause && next>=(g.freeReady??0) && rider.stamina>=7)
      return {act:(g.freeCount??0)%2===0?"punch":"kick"};
    return {};
  }
  if(rider.mode!=="mat" || defender.mode!=="grounded" || g?.id!=="mount" || !g.landed || g.evade)
    return {};
  if(mode==="guard")return defender.stamina>=4?{guard:true}:{};
  if(mode==="escape") {
    const next=Math.floor(rider.age)+1;
    const quiet=(g.freeStrike?.at??Infinity)-next>4;
    if(defender.stamina>=6&&(g.freeHold || quiet && next-(g.impact??25)>=24))return {act:"grapple"};
  }
  return {};
}
