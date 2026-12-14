// edge/room.js
// Expiry and protocol3 never identified which published authority issued a card.
// Only persisted rules or the still-live authority can resolve a legacy invite.
import {currentRules} from "../src/league.js";

export function roomRules(card,match,latest=currentRules) {
  const supported=rules=>Number.isInteger(rules) && rules>=1 && rules<=latest;
  if(card.rules!=null) {
    if(!supported(card.rules) || (match && match.version!==card.rules))return null;
    return card.rules;
  }
  return supported(match?.version)?match.version:null;
}
