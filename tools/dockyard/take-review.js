// Approval is a one-tab local practice decision. It cannot authorize
// training, public distribution or substitution in an ordinary match.
import {compilePractice,takeHolds} from '../../src/motion-lab-matching.js';

const $=id=>document.getElementById(id);
const percent=n=>(100*n).toFixed(1)+'%';
const mm=n=>n==null?'unknown':(1000*n).toFixed(1)+' mm';

export function practiceReview({now,onChange,revision}){
  let current=null,decision='pending',clip=null;
  function reset(){
    current=clip=null;decision='pending';
    $('takeReview').hidden=true;
    $('reviewedTake').checked=false;
    $('acceptTake').disabled=$('saveDecision').disabled=true;
    for(const key of ['takeIdentity','takeEvidence','takeDecision'])$(key).textContent='';
  }
  function live(){return current&&now()<Date.parse(current.take.header.expiresAt);}
  function update(){
    const blocked=current.holds.length>0;
    $('reviewedTake').disabled=blocked;
    $('acceptTake').disabled=blocked||!$('reviewedTake').checked||decision==='approved';
    $('saveDecision').disabled=decision==='pending';
    $('takeDecision').textContent=blocked?'Held · '+current.holds.join(', '):
      decision==='approved'?'Approved for this tab. Play the counter to try it.':
      decision==='rejected'?'Rejected. Practice uses the original rigs.':'Review the fit and contact warnings before practice.';
    onChange();
  }
  function bind(take,ep,track,venue){
    reset();
    const h=take.header,s=take.summary;
    current={take,ep,track,holds:takeHolds(take,track)};
    if(!revision||h.revision!==revision)current.holds.push('recompile for this build');
    if(venue!=='dome')current.holds.push('choose the arena mat');
    $('takeReview').hidden=false;
    $('takeIdentity').textContent=(h.source==='engine-simulation'?'Synthetic calibration film':'Vision · inferred joints')+
      ' · '+h.views.length+' view'+(h.views.length===1?'':'s')+'\n'+h.compiler+' · '+take.sha256.slice(0,12)+
      '\nExpires '+new Date(h.expiresAt).toLocaleString();
    const carry=track.surfaces.summary.carry;
    const crossings=Object.values(track.surfaces.summary).reduce((n,v)=>n+v.afterIntersections,0);
    $('takeEvidence').textContent=s.paired+' paired ticks · '+percent(s.confidence)+' confidence including gaps\n'+
      s.stereo+' stereo estimates · '+s.manual+' corrected samples\n'+track.metrics.guideActorTicks+
      ' guided actor-ticks\nCarry gap '+mm(carry?.beforeMaxM)+' → '+mm(carry?.afterMaxM)+'\n'+
      crossings+' mesh crossings · '+track.comparison.unresolved.handoffs.length+' handoff warnings'+
      (carry?.volume?'\nLift hands inside skin '+carry.volume.after.buried+'/'+carry.pairs+
        ' · '+carry.volume.after.uncertain+' uncertain':'');
    update();
  }
  $('reviewedTake').onchange=()=>{
    if(!live())return;
    if(!$('reviewedTake').checked){decision='pending';clip=null;}
    update();
  };
  $('acceptTake').onclick=()=>{
    if(!live()||current.holds.length||!$('reviewedTake').checked)return;
    clip=compilePractice(current.take,current.ep,current.track);
    decision='approved';update();
  };
  $('rejectTake').onclick=()=>{
    if(!live())return;
    clip=null;decision='rejected';$('reviewedTake').checked=false;update();
  };
  $('saveDecision').onclick=()=>{
    if(!live()||decision==='pending')return;
    const {take,holds}=current;
    const stamp={schema:'frwf2.dockyard.practice-decision.v1',decision,sha256:take.sha256,
      expiresAt:take.header.expiresAt,revision:take.header.revision,reviewedAt:new Date(now()).toISOString(),
      scope:'local-practice',holds,trainingApproved:false,canPublish:false};
    const url=URL.createObjectURL(new Blob([JSON.stringify(stamp)+'\n'],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='practice-decision.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  };
  return {bind,reset,approved:()=>live()?clip:null};
}
