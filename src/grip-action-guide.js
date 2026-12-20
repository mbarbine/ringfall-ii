// Presentation only: these are existing command bindings, not new commands.
export function gripActionGuide(match, fighter, venue, keys, touch=false) {
  if(match?.phase!=="live" || match.version<39 || match.result || match.intermission ||
     match.pin || match.lock || match.standCount || fighter?.mode!=="grip" ||
     fighter.tieFinish)return "";
  const held=match.players[fighter.target];
  if(held?.mode!=="held" || held.target!==fighter.slot || held.outside!==fighter.outside)return "";
  const binding=(act,fallback,pad)=>{
    const key=Object.keys(keys).find(k=>keys[k]===act)??fallback;
    return [key?.replace(/^(Key|Digit)/,""),pad].filter(Boolean).join(" / ");
  };
  const grab=binding("grapple","KeyL","X"), action=binding("action","KeyE","Y");
  const throwKey=binding("throw",null,"RB+View"), dodge=binding("dodge",null,"LB");
  const slam=binding("slam",keys.KeyN&&keys.KeyN!=="slam"?null:"KeyN","RB+↓");
  const corner=binding("corner",null,"LT");
  const whip=venue?.ring && !fighter.outside && fighter.stamina>=8;
  const submission=fighter.rear && match.players.length===2 &&
    match.options.format!=="brawl" && !fighter.outside && fighter.stamina>=10;
  const cornerChoice=match.options.mode==="royale"?"Over ropes (Corner)":"Corner";
  if(fighter.commit)return "RELEASE QUEUED · "+(fighter.commit.act==="slam"?"Slam":fighter.commit.act==="throw"?"Throw":"Action")+" · Hold position";
  return [
    fighter.rear?"REAR GRIP · Steer for a different release":"FRONT GRIP · Steer to choose the throw",
    touch?"More → Throw  ·  Slam for power":`Throw ${throwKey}  ·  Slam ${slam}`,
    whip ? (touch?`Ropes: push stick to edge + Grab  ·  More → ${cornerChoice}`:`Ropes: steer + Shift / L3 + Grab (${grab})  ·  ${cornerChoice} ${corner}`) : "",
    fighter.rear ? (submission ? (touch?"Guard + Action: submission":`Guard + Action (${action}): submission`) : "") :
      (touch?"Guard + Action: takedown  ·  More → Dodge: switch behind":`Guard + Action (${action}): takedown  ·  Dodge ${dodge}: switch behind`),
  ].filter(Boolean).join("\n");
}
