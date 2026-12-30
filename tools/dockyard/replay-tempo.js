// tools/dockyard/replay-tempo.js
// Charge display time to original ticks. The verified event stays on screen
// for four frame intervals even when several ticks are due at a slow paint.
const HOLD=3,SHOULDER=10;
function exchangeCost(distance){
  const x=Math.min(1,Math.max(0,(SHOULDER-distance)/(SHOULDER-HOLD)));
  return 1+3*x*x*(3-2*x);
}
export function exchangeTempo({start,end},rows){
  const costs=new Float64Array(end-start+1).fill(1);
  for(const {tick} of rows){
    if(!Number.isInteger(tick)||tick<start||tick>end)continue;
    for(let at=Math.max(start,tick-SHOULDER);at<=Math.min(end,tick+SHOULDER);at++){
      // Overlapping exchanges share the slower ease. Never compound rates.
      costs[at-start]=Math.max(costs[at-start],exchangeCost(Math.abs(at-tick)));
    }
  }
  return {start,end,costs};
}

export function advanceReview(tempo,tick,credit,elapsed,rate,reduced){
  const focus=rate==='exchanges'&&!reduced;
  const fixed=[1,.5,.25,.125].includes(Number(rate))?1/Number(rate):1;
  const cost=()=>focus?tempo.costs[tick-tempo.start]:fixed;
  // Accumulate display time, not simulation ticks. Reprice each boundary
  // crossed by the same paint and discard long background stalls.
  credit+=Number.isFinite(elapsed)?Math.max(0,Math.min(50,elapsed))*.06:0;
  while(tick<tempo.end&&credit>=cost()){
    credit-=cost();
    tick++;
  }
  return {tick,credit:tick===tempo.end?0:credit,rate:1/cost()};
}

export function exchangeChapters(row,{start,end}){
  const phases=[
    ['Start',row.startTick],
    ['Resolved',row.tick],
    ['P'+(row.attacker+1)+' ready',row.recoveryTick],
    ['P'+(row.defender+1)+' ready',row.defenderReadyTick],
  ].filter(([,at])=>Number.isInteger(at)&&at>=start&&at<=end)
    .sort((a,b)=>a[1]-b[1]);
  // A throw can resolve as its attacker returns to ready. One destination
  // gets one button and one aria-current marker, retaining both observations.
  const chapters=[];
  for(const [label,tick] of phases){
    const previous=chapters.at(-1);
    if(previous?.[1]===tick)previous[0]+=' + '+label;
    else chapters.push([label,tick]);
  }
  return chapters;
}

// Rehearsal and alternate takes use their own independently observed beat.
// An explicit slow selection has priority over the cinematic camera edit.
export function rehearsalRate(value,beat,tick,reduced,cameraRate=1){
  if(value==='exchanges')return reduced?1:1/exchangeCost(Math.abs(tick-beat));
  const fixed=Number(value);
  if([.125,.25,.5,1.5,2].includes(fixed))return fixed;
  return reduced?1:cameraRate;
}
