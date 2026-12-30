// Entry for one detached paired comparison. The only input is a freshly
// discovered standard command recording. Outputs omit both raw states.
import {createMatch,step,enableOpenRulesExhibition,stepOpenRulesExhibition,currentRules} from '../../src/simulation.js';
import {decisionClock} from './standing-play-clock.mjs';
import {withDirections} from './replay-angle.mjs';

const encode=new TextEncoder();
async function digest(text){
  const bytes=await crypto.subtle.digest('SHA-256',encode.encode(text+'\n'));
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}
export async function integrate({options,local,tape},method){
  if(currentRules!==39||options?.rules!==currentRules||!Array.isArray(tape)||!tape.length||
      tape.length>1024||!tape.every(r=>r.count>=1&&Number.isSafeInteger(r.count)&&r.value?.packet)||
      tape.reduce((sum,r)=>sum+r.count,0)>1024)throw Error('Expected bounded current game input');
  const states=[],decisions=[];
  const start=performance.now();
  withDirections(method,()=>{
    const m=createMatch(options),advance=local?stepOpenRulesExhibition:step;
    if(local)enableOpenRulesExhibition(m);
    for(const row of tape)for(let j=0;j<row.count;j++){
      advance(m,structuredClone(row.value.packet));
      if(m.tick!==states.length+1)throw Error('Unexpected replay tick');
      states.push(JSON.stringify(m));
      decisions.push(JSON.stringify(decisionClock(m)));
    }
  });
  const elapsedMs=performance.now()-start;
  const [a,b]=await Promise.all([Promise.all(states.map(digest)),Promise.all(decisions.map(digest))]);
  return {states:a,decisions:b,elapsedMs};
}
