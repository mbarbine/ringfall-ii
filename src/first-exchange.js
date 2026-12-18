// A private local gym lesson. Progress is derived from the same authoritative
// match events as a normal bout; it never edits health, timing, moves or results.
export const firstExchangeLesson=Object.freeze({
  id:"first-exchange",title:"First exchange",line:"Move · Land a strike · Guard · Grab",
  hint:"Practice one exchange at a time.",opening:"pocket",script:Object.freeze({}),
});

const steps=Object.freeze([
  "Move with the stick, WASD, or arrow keys.",
  "Step within reach and land a Punch or Kick.",
  "Hold Guard in reach. Your partner will throw a punch after a beat.",
  "Get close and tap Grab to secure a tie-up.",
  "First exchange complete. Replay it or start a Quick match.",
]);
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export function createFirstExchange(match) {
  const {x,z}=match.players[0];
  return {step:0,origin:{x,z},serial:match.serial,nextReply:Infinity};
}

export function firstExchangeCue(lesson) {
  return {label:steps[lesson.step],complete:lesson.step===steps.length-1};
}

export function firstExchangePartner(lesson,match) {
  const [player,partner]=match.players;
  if(lesson.step!==2 || match.phase!=="live" || match.tick<lesson.nextReply ||
     partner.mode!=="ready" || player.mode==="stun" || range(player,partner)>1.25) return {};
  lesson.nextReply=match.tick+125;
  return {act:"punch"};
}

export function observeFirstExchange(lesson, match, input={}) {
  const [player]=match.players;
  const fresh=match.events.filter(event=>event.n>lesson.serial);
  lesson.serial=match.serial;
  const hit=fresh.some(event=>event.outcome==="hit"&&event.attacker===0&&event.defender===1&&
    ["punch","kick"].includes(event.type));
  const guard=fresh.some(event=>event.outcome==="block"&&event.attacker===1&&event.defender===0&&!event.brokenGuard);
  const grab=fresh.some(event=>event.type==="grip"&&event.slot===0&&event.target===1);
  const move=(input.x||input.z)&&range(player,lesson.origin)>=.18;
  const advanced=[move,hit,guard,grab,false][lesson.step];
  if(!advanced)return false;
  lesson.step++;
  if(lesson.step===2)lesson.nextReply=match.tick+48;
  return true;
}
