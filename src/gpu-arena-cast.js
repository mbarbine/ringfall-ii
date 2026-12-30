// Booking is local to this desk. Only established base IDs and designs cross
// the match boundary. Portraits always come from the game's own catalogue.
import {fighters} from "./league.js";
import {design} from "./creations.js";
import {royals,royalRole,royalPortraits} from "./royal-card.js";

export const fallbackPortrait="/archive/tournament-opening.png";
export function arenaSeat(key,draft){
 if(typeof key!=="string")return null;
 const local=key==="custom";
 const royal=Object.hasOwn(royals,key);
 const creation=design(local?draft:royal?royals[key]:null);
 if((local||royal)&&!creation)return null;
 const id=creation?.base??key;
 if(!Object.hasOwn(fighters,id))return null;
 const role=royalRole(creation),fighter=fighters[id];
 const portrait=role?royalPortraits[role]:fighter.portrait;
 return {id,design:creation,local,name:creation?.name??fighter.name,
  url:portrait?.url??fallbackPortrait,position:portrait?.position??"center"};
}

const sameDesign=(a,b)=>a==null?b==null:b!=null&&
 ["name","base","motion","build","color","trim"].every(key=>a[key]===b[key]);

// Compare the fitted actor with the actual live or replay player. Never
// include the creation, kit print or any free-form text in this evidence.
export function fittedCast(actors,match){
 return match.options.ids.map((id,slot)=>{
  const actor=actors[slot],player=match.players[slot],expected=match.options.designs?.[slot];
  const kind=royalRole(actor?.creation)??(actor?.creation?"custom":"roster");
  return {slot,id,kind,matched:actor?.id===id&&player?.id===id&&
   sameDesign(expected,actor.creation)&&sameDesign(expected,player.design)};
 });
}

// Names can be cropped, split or capitalized on boards, apron, ribbons and
// fan signs. Drop all sign content at the source boundary instead of trying
// to replace literal strings. The live scene and its private review stay intact.
const safeArenaFields=["schema","tick","authorityTick","frame","rules","seed","venue","camera",
 "cinema","quality","effectiveQuality","reduced","faces","fog","official","ribbonPaints",
 "boardPaints","apronPaints","frontRow","gallery","render"];
export function diagnosticReport(report,localSeats){
 const {card,presentation}=report;
 const privateSeats=card.ids.map((_,i)=>!!localSeats?.[i]||
  (!!card.designs?.[i]&&!royalRole(card.designs[i])));
 if(!privateSeats.some(Boolean))return report;
 const designs=card.designs.map((d,i)=>privateSeats[i]?null:d);
 const arena=presentation.arena;
 const safe=arena?Object.fromEntries(safeArenaFields.filter(k=>Object.hasOwn(arena,k)).map(k=>[k,arena[k]])):null;
 return {...report,card:{...card,designs},privateSeats,
  error:report.error?"Graphics error":null,fallback:report.fallback?"Renderer fallback":null,
  presentation:presentation.error?{error:"Presentation unavailable",last:presentation.last}:
   {...presentation,arena:safe}};
}
