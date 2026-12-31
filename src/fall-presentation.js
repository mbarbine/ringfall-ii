// src/fall-presentation.js
// Only the authority's cleared fall record may select the directional pose.
export function clearedCollapsePlan(f){
  const hit=f.reaction,plan=f.downStrikeFall,collapse=hit?.collapse;
  if(!Number.isSafeInteger(f.rules)||f.rules<39||f.mode!=="down"||f.landed||f.matPlay||f.cornerLanding||
     plan?.kind!=="fall"||!collapse?.fall||!Number.isSafeInteger(hit.t)||hit.t<0||
     f.actionStartedAt!==hit.t)return null;
  // A reaction alone is not proof that the floor lane was accepted.
  if((collapse.direction!=="forward"&&collapse.direction!=="backward"&&collapse.direction!=="side")||
     plan.direction!==collapse.direction||!Number.isFinite(collapse.axis)||plan.axis!==collapse.axis)return null;
  return collapse;
}

// A recorded settling window owns the entire fall, including its endpoint.
// The older presentation fallback must not re-enter once that window ends.
export function allowsDirectionalFallback(f,k){
  return !k.strikePlan&&!f.cornerLanding;
}
