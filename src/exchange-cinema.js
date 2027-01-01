// src/exchange-cinema.js
// Continuous framing from recorded action state; no input or time ownership.
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const smooth=n=>{const t=clamp(n);return t*t*(3-2*t);};
// An unavailable pose clock must not move or poison the live camera.
const travelArc=(age,duration)=>Number.isFinite(age)&&Number.isFinite(duration)?
  Math.sin(Math.PI*clamp(age/Math.max(1,duration))):0;
const gripping=mode=>mode==='grip'||mode==='held'||mode==='trapped'||mode==='carrier'||mode==='carried';
const lifting=mode=>mode==='throw'||mode==='thrown';
// Fixed cue vocabulary: avoid constructing membership arrays in the live camera path.
const reversing=type=>type==='reversal'||type==='switch'||type==='escape';
const missed=outcome=>outcome==='miss'||outcome==='short'||outcome==='evade';
const travelLens=kind=>kind!=='slam'&&kind!=='miss'&&kind!=='reversal';
const closeLens=kind=>kind==='neutral'||kind==='uppercut'||kind==='sweep'||kind==='near-ko';
const travelling=(f,mode)=>mode==='jump'||mode==='whipped'||mode==='attack'&&(f.flight||f.airFrom||f.runTicks>=9);
export function exchangeCinema(m,live,phone=false,venue=null){
  const tick=m.tick;
  if(!Number.isFinite(tick)||m.version<39||live.length!==2||m.pin||m.lock||m.result||live[0].outside!==live[1].outside)return null;
  const [a,b]=live;
  const range=Math.hypot(a.x-b.x,a.z-b.z);
  if(!Number.isFinite(range))return null;
  // Authority appends events in tick order. Locate the displayed prefix on
  // a rewind, then stop at the original 30-tick window's lower boundary.
  let latest,contactEvent;
  const events=m.events;
  let newestIndex=events.length-1,newest=newestIndex>=0?events[newestIndex]:null;
  // Exclude invalid trailing clocks once. They cannot supply camera cues.
  while(newestIndex>=0&&!Number.isFinite(newest?.t)){
    newest=--newestIndex>=0?events[newestIndex]:null;
  }
  let end=newestIndex+1;
  if(newest?.t>tick){
    let low=0,high=newestIndex,eligibleEnd=0;
    while(low<high){
      const mid=low+Math.floor((high-low)/2);
      let clock=events[mid]?.t;
      if(Number.isFinite(clock)){
        if(clock<=tick)eligibleEnd=low=mid+1;
        else high=mid;
        continue;
      }
      let left=mid,right=mid,probe=mid;
      // A nearest finite witness determines the ordered time boundary;
      // every examined clock between the witness and midpoint is invalid.
      while(!Number.isFinite(clock)&&(left>low||right+1<high)){
        if(left>low){
          probe=--left;clock=events[probe]?.t;
          if(Number.isFinite(clock))break;
        }
        if(right+1<high){probe=++right;clock=events[probe]?.t;}
      }
      if(!Number.isFinite(clock))break;
      if(clock>tick)high=left;
      else{eligibleEnd=probe+1;low=right+1;}
    }
    end=eligibleEnd;
  }
  for(let i=end-1;i>=0;i--){
    // Reuse the boundary probe on the live path instead of visiting the
    // newest record twice. Rewinds still use the bounded prefix search.
    const e=i===newestIndex?newest:events[i];
    const clock=e?.t;
    if(!Number.isFinite(clock))continue;
    if(tick-clock>=30)break;
    const isLatest=!latest&&(typeof e.outcome==='string'||reversing(e.type)||e.type==='throw');
    const isContact=!contactEvent&&e.contact;
    if(!(isLatest||isContact)||!(clock<=tick&&tick-clock<30))continue;
    if(isLatest)latest=e;
    if(isContact)contactEvent=e;
    if(latest&&contactEvent)break;
  }
  // A resolved newer action supersedes an earlier splash, but simultaneous
  // contact retains its authored priority and the original cue envelope.
  if(latest&&contactEvent&&contactEvent.t<latest.t)contactEvent=undefined;
  const contactAge=contactEvent?m.tick-contactEvent.t:0;
  const contactBeat=contactEvent?smooth(contactAge/5)*(1-smooth((contactAge-5)/25)):0;
  const age=latest?m.tick-latest.t:0;
  const beat=latest?smooth(age/5)*(1-smooth((age-5)/25)):0;
  // Exactly two fighters are admitted above. Read each mode once and keep
  // the same first-seat selection and simultaneous-attack lens precedence.
  const am=a.mode,bm=b.mode,aAttack=am==='attack',bAttack=bm==='attack';
  const strike=aAttack?a:bAttack?b:undefined;
  const grip=gripping(am)||gripping(bm),lift=lifting(am)||lifting(bm);
  const perch=am==='perched'||bm==='perched';
  const rapid=!!(latest?.flurry||aAttack&&a.combo?.until>=tick||bAttack&&b.combo?.until>=tick);
  const cue={kind:'neutral',focusY:0,eyeY:0,dolly:0,trackX:0,trackZ:0,stable:rapid};
  // A perch is the story while it lasts: pull back and lift the
  // frame so the climber, the challenger and the landing lane
  // between them all stay in frame, portrait included. Live play
  // only — close angles and slow motion remain replay-only.
  if(perch){cue.kind='perch';cue.dolly=.12;cue.focusY=.14;}
  else if(lift||latest?.type==='throw') {
    // Hold the authored lift through contact, then ease the recorded throw
    // into live framing before its 30-tick evidence window expires.
    const release=lift?1:1-smooth((age-5)/25);
    cue.kind='slam';cue.dolly=-.12*release;cue.focusY=.12*release;
  }
  else if(contactEvent?.contact.kind==='splash'&&contactEvent.contact.outcome==='hit'){cue.kind='slam';cue.dolly=-.12*contactBeat;cue.focusY=.10*contactBeat;}
  else if(contactEvent?.contact.kind==='splash'){cue.kind='miss';cue.dolly=-.09*contactBeat;}
  else if(reversing(latest?.type)){cue.kind='reversal';cue.dolly=-.07*beat;}
  else if(grip){cue.kind='grapple';cue.dolly=.065*clamp((1.8-range)/1.1);}
  else if(missed(latest?.outcome)){cue.kind='miss';cue.dolly=-.09*beat;}
  else if(latest?.outcome==='hit'&&/uppercut/.test(latest.move??'')){cue.kind='uppercut';cue.focusY=.24*beat;cue.eyeY=.15*beat;}
  else if(latest?.outcome==='hit'&&(latest.zone==='leg'||/sweep|reap/.test(latest.move??''))){cue.kind='sweep';cue.focusY=-.18*beat;cue.eyeY=-.20*beat;}
  else if(strike&&(strike.flight||strike.runTicks>=9||strike.rebound>0)&&Number.isFinite(strike.angle)){
    const arc=travelArc(strike.age,strike.duration);
    cue.kind='running';cue.trackX=Math.sin(strike.angle)*.22*arc;cue.trackZ=Math.cos(strike.angle)*.22*arc;
  }else if(latest?.outcome==='hit'&&(a.hp<=15||b.hp<=15)){cue.kind='near-ko';cue.dolly=.055*beat;cue.focusY=.07*beat;}
  else if(rapid){cue.kind='combination';cue.dolly=-.045;}
  // Widen during travel, close on a committed clean hit, then release.
  // Keep simultaneous attacks and fast strings on one stable lens.
  if(!rapid && !lift && !grip && !perch){
    const travel=travelling(a,am)?a:travelling(b,bm)?b:undefined;
    if(travel && travelLens(cue.kind)){
      const duration=travel.duration==null||travel.duration===0?36:travel.duration;
      cue.dolly=-.135*travelArc(travel.age??0,duration);
    }else if(latest?.outcome==='hit' && range<1.95 &&
      closeLens(cue.kind) &&
      !(aAttack&&bAttack)){
      const strength=cue.kind==='uppercut'||cue.kind==='near-ko' ? .095 : .055;
      cue.dolly=strength*beat*clamp((1.95-range)/.72);
    }
  }
  if(rapid)cue.dolly=Math.min(0,cue.dolly);
  // A location shot keeps the approach, planted limbs and ground contact in
  // one view. Only the current live automatic camera calls this branch;
  // preserve the existing azimuth, authored cue identity and input axis.
  const exterior=venue?.ring===false || venue?.ring===true&&a.outside&&b.outside;
  if(exterior){
    // Keep the base composition wide instead of punching in on each hit.
    // Existing sightline and full-rig clearance still own final framing.
    cue.eyeY+=.62;
    cue.focusY-=.08;
    cue.dolly=Math.min(cue.dolly,-.10);
    cue.stable=true;
  }
  // Desktop coefficients are already in authored units; mobile retains .55.
  if(phone){cue.focusY*=.55;cue.eyeY*=.55;cue.dolly*=.55;cue.trackX*=.55;cue.trackZ*=.55;}
  return cue;
}
