// Strict semantic gate before nearest-neighbour search. Features describe
// permitted poses at ONE authority tick. Never advance or retime the game.
// Private takes are compiled locally. No network or shared policy hooks.
const joints=['pelvis','chest','head','leftHand','rightHand','leftFoot','rightFoot'];
const sameAction=(a,b)=>a.slot===b.slot&&a.id===b.id&&a.mode===b.mode&&a.action===b.action&&
  a.age===b.age&&a.duration===b.duration&&a.actionInstance===b.actionInstance&&
  a.target===b.target&&a.outside===b.outside&&a.rear===b.rear&&a.rack===b.rack&&
  a.x===b.x&&a.z===b.z&&a.angle===b.angle&&a.vx===b.vx&&a.vz===b.vz;

export function compatiblePair(a,b){
  return !!a&&!!b&&a.tick===b.tick&&a.version===39&&b.version===39&&
    a.options.mode==='singles'&&b.options.mode==='singles'&&a.options.venue===b.options.venue&&
    a.options.seed===b.options.seed&&a.phase===b.phase&&a.players.length===2&&b.players.length===2&&
    a.players.every((p,i)=>sameAction(p,b.players[i]));
}

export function poseFeatures(players,previous){
  const values=[];
  for(const [i,p] of players.entries()){
    const q=players[1-i],before=previous?.[i]??p;
    values.push(Math.sin(p.angle),Math.cos(p.angle),q.x-p.x,q.z-p.z,
      p.vx,p.vz,p.x+.15*p.vx,p.z+.15*p.vz,p.support===0?1:0,p.support===1?1:0);
    for(const joint of joints)for(let k=0;k<3;k++){
      const v=p.bones[joint][k];
      values.push(v-p.bones.pelvis[k],(v-before.bones[joint][k])*2);
    }
  }
  if(!values.every(Number.isFinite))throw Error('Non-finite movement feature.');
  return Float32Array.from(values);
}

export function takeHolds(take,track){
  const holds=track.comparison.holds.slice();
  if(take.header.scope==='review')holds.push('review only');
  if(take.summary.confidence<.5||take.summary.paired<.8*(take.ep.both+1))holds.push('sparse observations');
  if(!track.metrics.guideActorTicks)holds.push('no movement transferred');
  const hand=track.surfaces.summary.carry;
  if(!hand||hand.afterMaxM>.015||hand.newIntersectionTicks.length)holds.push('carry contact');
  // A synthetic practice calibration may retain the engine's own
  // contact warnings. Never extend that exception to a performer take.
  if(take.header.source==='authorized-video'&&Object.values(track.surfaces.summary).some(s=>
    !s.volume?.after||s.volume.after.buried||s.volume.after.uncertain||s.afterIntersections))
    holds.push('unresolved hand contact');
  if(track.metrics.support.penetrationM>.001)holds.push('boot penetration');
  return holds;
}

export function compilePractice(take,ep,track){
  const {header:h}=take;
  if(ep.reversal||ep.seat!==h.seat||ep.approach!==h.approach||ep.frames.length!==h.count||
     track.frames.length!==h.count||track.variant!=='transfer'||takeHolds(take,track).length||
     ep.frames.some(({match},t)=>!compatiblePair(match,take.ep.frames[t].match)))
    throw Error('Incompatible or held movement.');
  return {id:take.sha256,expires:Date.parse(h.expiresAt),seat:h.seat,approach:h.approach,rigs:track.rigs,
    frames:track.frames.map((frame,t)=>({frame,match:ep.frames[t].match,
      features:poseFeatures(frame.players,track.frames[t-1]?.players)}))};
}

export function matchPractice(library,row,previous,now){
  if(!Number.isFinite(now)||!library.length||library.length>16)return null;
  let best=null,query;
  for(const clip of library){
    const candidate=clip.frames[row.match.tick];
    if(!(clip.expires>now)||!candidate||!compatiblePair(row.match,candidate.match))continue;
    query??=poseFeatures(row.players,previous);
    let cost=0;
    for(let j=0;j<query.length;j++)cost+=(candidate.features[j]-query[j])**2;
    if(Number.isFinite(cost)&&(!best||cost<best.cost||cost===best.cost&&clip.id<best.id))
      best={id:clip.id,cost,rigs:clip.rigs,frame:candidate.frame};
  }
  return best;
}
