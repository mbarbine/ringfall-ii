// Detached rules comparison. The normal room and recording path never
// import this profile. Keep the existing guard correction in this trial.

export const whipProfile='paired-queue-v2';

export function outboundGrab(f,target,press){
  // At 60 Hz the outgoing wrestler can travel 5.8/60 m on a tick.
  // Keep a full extra step and the rope threshold clear of a turn. No
  // judgment about a near-rope grab or a deliberate corner or counter.
  const rope=target?.whip;
  return f.rules===39&&f.mode==='stun'&&f.duration===12&&f.age>=0&&f.age+1<f.duration&&
    !f.outside&&!f.eliminated&&!f.commit&&!f.buffer&&!f.pendingPresses?.length&&!f.surge&&
    press.act==='grapple'&&press.run===true&&!press.guard&&!press.cpu&&
    Number.isSafeInteger(press.pressId)&&press.pressId>0&&
    target?.mode==='whipped'&&!target.outside&&!target.eliminated&&target.target===f.slot&&
    !!rope&&!rope.over&&!rope.corner&&
    !rope.returning&&Number.isFinite(rope.remaining)&&rope.remaining>2*5.8/60+.001;
}

// A late queue decision would already have replaced the selected action
// and exposed it to the tactical read. Use the same ownership routine as
// other immediate dispositions, before target selection and policy reads.
export function whipTrialSource(source,name,helper){
  if(name!=='src/simulation.js')return null;
  const binding='    const p=m.options.intentPolicy!=="classic"?selectTarget(m,f,raw):nearest(m,f);';
  if(source.split(binding).length!==2||!source.includes('const raw=normalizeAuthorityInput(')||
     source.indexOf(binding)<source.indexOf('const raw=normalizeAuthorityInput(')||
     source.includes('__outboundGrab'))throw Error('Changed rope selection binding.');
  return 'import {outboundGrab as __outboundGrab} from '+JSON.stringify(helper)+';\n'+
    source.replace(binding,`    if(human&&m.version===39&&m.options.mode==="singles"&&m.players.length===2&&
       !(equipped(m)&&heldPiece(m,f.slot))&&
       __outboundGrab(f,m.players[1-f.slot],raw)&&
       consumeImmediatePress(f,raw,m.tick,()=>true,"rejected","target-changed")){
      raw.act=null;
      delete raw.pressId;
    }
`+binding);
}
