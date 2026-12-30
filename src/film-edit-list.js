// src/film-edit-list.js
// A portable edit decision list for recorded exhibition highlights, not a video file.
import {makeHighlightClip,highlightFrame,highlightTickCost,exhibitionLink} from "./highlight-desk.js";
const round=n=>Math.round(n*1000)/1000;
export function filmEditList({marks,recordedThrough,href,card,cinematic=true}){
  if(!Number.isSafeInteger(recordedThrough)||recordedThrough<0||recordedThrough>21600||
     !Array.isArray(marks)||!card||!Array.isArray(card.ids)||card.ids.length!==2)
    throw new TypeError("Invalid recorded exhibition");
  const clips=[];
  let cursor=0;
  // Admit recorded intervals before ranking so malformed rows cannot consume the clip budget.
  const admitted=marks.map(mark=>makeHighlightClip(mark,recordedThrough)).filter(Boolean);
  for(const clip of admitted.sort((a,b)=>a.tick-b.tick||b.score-a.score)){
    // Count emitted clips, not candidates rejected by the nonoverlap rule.
    if(clips.length>=18)break;
    const start=Math.max(clip.start,clips.at(-1)?.sourceOut??0);
    if(start>clip.tick||start>=clip.end)continue;
    // A film clip must reconstruct its original recorded highlight, not a tick-only fallback.
    const replay=exhibitionLink(href,clip.tick,clip);
    if(!replay.searchParams.has("highlight"))continue;
    const shots=[];
    let elapsed=0,previous;
    for(let tick=start;tick<clip.end;tick++){
      const frame=highlightFrame(clip,tick,cinematic),angle=frame.shot?.reviewAngle??null;
      const key=frame.phase+":"+angle;
      if(key!==previous){shots.push({tick,phase:frame.phase,angle,editSeconds:round(cursor+elapsed)});previous=key;}
      elapsed+=highlightTickCost(clip,tick,cinematic)/60;
    }
    clips.push({label:clip.label,kind:clip.kind,sourceIn:start,contact:clip.tick,sourceOut:clip.end,
      editInSeconds:round(cursor),editOutSeconds:round(cursor+elapsed),shots,
      replay:replay.href});
    cursor+=elapsed;
  }
  return {schema:1,type:"frwf2-exhibition-edit-list",timebase:60,recordedThrough,cinematic,
    card:{ids:[...card.ids],rules:card.rules,seed:card.seed,venue:card.venue,format:card.format,
      strategy:card.strategy??"classic"},durationSeconds:round(cursor),clips};
}
