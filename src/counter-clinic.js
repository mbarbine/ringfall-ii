// An optional unranked gym lesson. Its staff use normal inputs; only real
// current-bout events earn credit and no gameplay state is written by the lesson.
export const counterClinicLesson=Object.freeze({
  id:"counter-clinic",title:"Counter clinic",line:"Block · Punch back · Block · Kick back",
  hint:"Guard first. Switch the reply on the second round.",opening:"pocket",script:Object.freeze({}),
});
export const counterWindow=65;
const sequence=["punch","kick"];
const names={punch:"Punch",kick:"Kick"};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function createCounterClinic(match){
  return {round:0,blockAt:null,serial:match.serial,nextSwing:32};
}
export function counterClinicCue(state){
  const next=sequence[state.round];
  if(!next)return {complete:true,label:"Both counters landed. Reset or take them into a Quick match."};
  const label=state.blockAt==null
    ?"Round "+(state.round+1)+"/2 · Hold Guard and block the incoming punch."
    :"Round "+(state.round+1)+"/2 · Opening! Release Guard and land "+names[next]+".";
  return {complete:false,label};
}
export function counterClinicPartner(state,match){
  const [player,partner]=match.players;
  if(state.round>=sequence.length || state.blockAt!=null || match.phase!=="live" ||
     match.tick<state.nextSwing || partner.mode!=="ready")return {};
  const span=distance(player,partner);
  if(span>1.19)return {x:(player.x-partner.x)/span*.6,z:(player.z-partner.z)/span*.6};
  if(player.mode==="stun")return {};
  state.nextSwing=match.tick+115;
  return {act:"punch"};
}
export function observeCounterClinic(state,match){
  if(state.round>=sequence.length)return false;
  const fresh=match.events.filter(e=>e.n>state.serial);
  state.serial=match.serial;
  let changed=false;
  for(const event of fresh){
    if(state.blockAt==null && event.attacker===1 && event.defender===0 &&
       event.outcome==="block" && !event.brokenGuard){
      state.blockAt=event.t;
      changed=true;
    }else if(state.blockAt!=null && event.t>state.blockAt &&
             event.t-state.blockAt<=counterWindow && event.attacker===0 &&
             event.defender===1 && event.outcome==="hit" && event.type===sequence[state.round]){
      state.round++;
      state.blockAt=null;
      state.nextSwing=match.tick+55;
      changed=true;
      if(state.round>=sequence.length)break;
    }
  }
  if(state.blockAt!=null && match.tick-state.blockAt>counterWindow){
    state.blockAt=null;
    state.nextSwing=match.tick+25;
    changed=true;
  }
  return changed;
}
