// Private comparison of centered strikes. No branch is selected by a
// player, recording, room or game option. The ordinary wear calculation
// remains the exact baseline, including its strict > 0 test.
export const tolerance=8*Number.EPSILON;
export const policies=Object.freeze(['current','tie','symmetric']);
let experiment;

export function withContactStudy(policy,run){
  if(experiment||!policies.includes(policy))throw Error('Invalid wear comparison');
  const contacts=[];
  experiment={policy,contacts};
  try{
    const value=run();
    if(value?.then)throw Error('Wear comparison must finish within one simulation pass');
    return {value,contacts};
  }finally{experiment=null;}
}

// Called by a single, checked binding in the private ESM build. The outer
// clamp still executes in describeStrikeContact. Legs keep their named side.
export function observeWear(tick,move,zone,side,x,z,facing,left,right,original){
  if(!experiment)throw Error('Missing contact study');
  const {policy,contacts}=experiment;
  const projection=x*Math.cos(facing)-z*Math.sin(facing);
  const centered=zone!=='leg'&&Math.abs(projection)<=tolerance;
  const chosen=!centered||policy==='current'?side:policy==='tie'?1:null;
  const wear=!centered||policy==='current'?original:chosen===null?(left+right)*.5:right*.75+left*.25;
  if(![tick,projection,left,right,wear,original].every(Number.isFinite)||![0,1].includes(side)||
    !Number.isSafeInteger(tick)||tick<1||tick>1024||contacts.length>=2048)
    throw Error('Invalid contact observation');
  contacts.push({tick,move,zone,side,centered,chosen,projection,left,right,wear,original});
  return wear;
}
