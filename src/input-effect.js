// These accepted controls change an existing move, hold or escape meter.
// The triggering button is not a newly started strike.
export function inputEffect(r){
  if(r?.status!=="started")return "";
  if(r.move==="escape-effort"){
    if(r.reason==="hold-escape")return "Escape timed";
    if(r.reason==="escaped")return "Broke free";
    if(r.reason==="struggle")return "Escape effort";
  }
  if(r.reason==="hold-pressure"&&r.move==="hold-pressure")return "Pressure timed";
  // In a room the trace omits even our own throw lane. The dispatch
  // still identifies the button that made the choice.
  const lane=r.act==="punch"?"sling":r.act==="kick"?"drive":null;
  if(lane&&(r.move==null||r.move===lane)){
    if(r.reason==="release-choice")return "Release chosen";
    if(r.reason==="breakfall-choice")return "Breakfall chosen";
  }
  if(r.reason==="release-canceled"&&r.act==="dodge")return "Landing canceled";
  if(r.move==="mount-cancel"&&r.act==="dodge")return "Mounted follow-up canceled";
  if(r.move==="mount-hold"&&r.act==="grapple")return "Mat hold";
  if(r.move==="mount-release-hold"&&r.act==="grapple")return "Hold released";
  if(r.move==="mount-dismount"&&r.act==="dodge")return "Dismounted";
  if(r.move==="mount-escape"||r.move==="mount-hold-escape")return "Broke free";
  if(r.reason==="chair-counter"&&r.act==="grapple")return "Chair counter";
  if(r.reason==="escape"&&r.act==="dodge"&&r.move==null)return "Slipped free";
  if(r.reason==="surge-approach"&&r.move==="run")return "Approach committed";
  if(r.reason==="pursuit"&&r.move==="pursuit")return "Step committed";
  if(r.reason==="rope-brace"&&r.move==="guard")return "Braced on the ropes";
  return "";
}
