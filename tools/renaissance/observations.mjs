// Keep aggregates and controlled labels only. Never embed private receipts,
// file paths, raw commands, source media or training examples in the dashboard.
import {digest,sha} from './gates.mjs';

const n=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<1e12?+v.toFixed(5):null;
const code=v=>typeof v==='string'&&/^[a-zA-Z0-9_.-]{1,64}$/.test(v)?v:null;
const pair=v=>Array.isArray(v)&&v.length<=8&&v.every(code)?v.join(' / '):null;
const count=v=>Array.isArray(v)?v.length:null;
const details=o=>Object.fromEntries(Object.entries(o).filter(([,v])=>v!=null));
const finite=a=>a.filter(Number.isFinite);
const peak=a=>finite(a).length?n(Math.max(...finite(a))):null;
const mean=a=>finite(a).length?n(finite(a).reduce((x,y)=>x+y,0)/finite(a).length):null;
// Only narrow, non-path display fields cross the private report boundary.
// The ordinary user-agent string uses product/version tokens, so extract the
// browser product instead of retaining the entire (possibly identifying) UA.
const label=v=>typeof v==='string'&&/^[\w .+(),_-]{1,180}$/.test(v)&&!v.includes('..')?v:null;
const browser=v=>typeof v==='string'&&v.length<1024?
  v.match(/(?:Chrome|Chromium|Firefox|Version)\/[\d.]+/)?.[0]??label(v):null;
const ms=(key,value)=>value==null?{}:{[key+' · ms']:n(value)};
const short=h=>digest(h)?h.slice(0,16):null;

export function observations(input,revision,artifact,now=Date.now()){
  const rows=[],x=input;
  if(!sha(revision)||!digest(artifact)||x?.revision!==revision)throw Error('Different or missing observation revision.');
  const add=(group,subject,hold,metrics,gate)=>{
    if(!subject)throw Error('Missing measurement subject.');
    rows.push({group,subject,gate,artifact,state:hold?'Review hold':'Observed',metrics:details(metrics)});
  };
  if(x.kind==='renaissance-brawl'&&x.schema===1&&x.authorityHz===60&&x.format==='brawl'&&
     Array.isArray(x.clients)&&x.clients.length===2){
    for(const [i,c] of x.clients.entries()){
      const a=c.samples;
      if(!Array.isArray(a)||a.length>2000)throw Error('Invalid private Brawl samples.');
      const latency=peak(a.map(s=>s.immediateMs)),elapsed=a.at(-1)?.ms;
      add('Performance','Brawl · seat '+i,!x.passed||!(c.ticks>=36000&&elapsed>=600000&&
        c.fps>=60&&latency!==null&&latency<=100&&c.starts>50&&c.errors===0),{
        Browser:label(x.browser),Venue:code(x.venue),Quality:code(x.quality),
        'Observed ticks':n(c.ticks),'Active seconds':n(elapsed/1000),'Frames per second':n(c.fps),
        Actions:n(c.actions),Starts:n(c.starts),...ms('Worst rolling P95',peak(a.map(s=>s.frameP95Ms))),
        ...ms('Longest gap',peak(a.map(s=>s.maxGapMs))),...ms('Immediate strike P95 peak',latency),
        'Peak heap bytes':peak(a.map(s=>s.heap)),Errors:n(c.errors)
      },'R10');
    }
  }else if(x.kind==='renaissance-endurance'&&x.schema===1&&Array.isArray(x.cards)&&x.cards.length<=1000){
    const samples=x.cards.flatMap(card=>card.samples);
    if(samples.length>20000||!['combat','benchmark','rematch','responsiveness'].includes(x.mode)||x.authorityHz!==60)
      throw Error('Unexpected endurance data.');
    const frames=x.cards.map(c=>c.fps),heap=samples.map(r=>r.heapBytes);
    const latency=peak(samples.map(s=>s.keyboardToObservedP95Ms));
    const fps=mean(frames);
    add('Performance',x.mode+' · '+(code(x.quality)??'unknown'),x.passed!==true||x.errors?.length||
      fps==null||fps<60||latency==null||latency>100,{
      Venue:code(x.venue),Wrestlers:pair(x.ids),Mode:code(x.format),Device:label(x.input),
      Browser:browser(x.graphics?.browser),GPU:label(x.graphics?.renderer),
      Width:n(x.graphics?.width),Height:n(x.graphics?.height),Rematches:n(x.rematches),
      'Mean card FPS':fps,'Observed ticks':n(x.authorityTicks),'Active seconds':n(x.activeMs/1000),
      ...ms('Worst rolling P95',peak(x.cards.map(c=>c.worstRollingP95Ms))),
      ...ms('Longest observed gap',peak(x.cards.map(c=>c.maxGapMs))),
      ...ms('Worst keyboard P95',latency),...ms('Immediate strike P95 peak',peak(samples.map(s=>s.immediateStrikeP95Ms))),
      ...ms('Worst start to paint P95',peak(samples.map(s=>s.startToPoseP95Ms))),
      'Peak heap bytes':peak(heap),'Errors':count(x.errors),
      'Heap delta, bytes':heap.length&&heap.at(-1)!=null&&heap[0]!=null?n(heap.at(-1)-heap[0]):null
    },'R10');
    if(x.mode==='responsiveness'){
      const {metrics:m,counts:c,issues}=x.latency??{};
      if(!m||!c||!Array.isArray(issues))throw Error('Missing responsiveness data.');
      const p=n(m.eligiblePressToStartP95Ms);
      add('Controls','Ready strike · '+(code(x.quality)??'unknown'),x.passed!==true||
        x.latency.passed!==true||issues.length||m.fixedStepHz!==60||p===null||p<0||p>100||
        !Number.isSafeInteger(m.eligiblePressSamples)||m.eligiblePressSamples<100||
        c.eligibleSubmissions!==m.eligiblePressSamples||c.missingCaptures||c.missingDecisions||
        c.missingSubmissions||c.missingRecoveries||c.clockGaps||c.missingMotion,{
        'Step rate · Hz':n(m.fixedStepHz),Eligible:n(m.eligiblePressSamples),Attempts:n(c.attempted),
        Captures:n(c.captured),Starts:n(c.started),Refusals:n(c.rejected),Queued:n(c.queued),
        Canceled:n(c.canceled),Expired:n(c.expired),Punches:n(c.eligiblePunches),Kicks:n(c.eligibleKicks),
        'Missing captures':n(c.missingCaptures),'Missing submissions':n(c.missingSubmissions),
        'Missing recovery':n(c.missingRecoveries),'Clock gaps':n(c.clockGaps),'Missing motion':n(c.missingMotion),
        'Hit during windup':n(c.interruptedStarts),'Hit on next tick':n(c.nextTickInterruptions),
        ...ms('Press to start P95',p),...ms('Press to submission P95',x.latency.eligiblePressToSubmissionP95Ms),
        ...ms('Start to submission P95',x.latency.startToSubmissionP95Ms)
      },'R01');
    }
  }else if(x.kind==='renaissance-physics'&&x.schema===1&&x.rules===39&&x.hz===60&&
    x.promotionAuthorized===false&&Array.isArray(x.cases)&&x.cases.length===8){
    for(const r of x.cases)add('Physics',pair(r.ids)+' · '+(r.reversal?'counter':'Slam'),
      r.issues||!x.passed,{Seat:n(r.seat),Adapter:'Rapier '+code(x.package),Browser:code(x.browser),
        Queries:n(r.count),Intersections:n(r.intersections),Discrepancies:n(r.issues),
        'Capsule overlap · m':n(r.peakDepthM),...ms('Initialization',x.boot?.ms),
        ...ms('Browser round trip',r.roundTripMs),
        'Prop passed through mat':x.prop?.continuous?.through===true,'Repeated':x.prop?.repeat===true},'R06');
  }else if(x.kind==='renaissance-strikes'&&x.schema===1&&x.rules===39&&x.authorityHz===60&&
    Array.isArray(x.rows)&&x.rows.length<=1380&&['roster','focus'].includes(x.profile)){
    for(const r of x.rows){
      if(!pair(r.ids)||!code(r.venue)||!Array.isArray(r.issues))throw Error('Invalid strike.');
      add('Wrestlers',pair(r.ids)+' · '+(code(r.move)??code(r.act)),r.issues.length,{
        Venue:r.venue,Seat:n(r.seat),Seed:n(r.seed),Control:code(r.act),Situation:code(r.defense),
        Outcome:code(r.outcome),Move:code(r.move),Target:n(r.target),Damage:n(r.damage),
        'Joint gap · m':n(r.gapM),'Rig motion · m':n(r.motionM),Frames:n(r.frames),
        Start:n(r.start),Active:n(r.active),Contact:n(r.contact),Recovery:n(r.recovery),End:n(r.end),
        Replay:r.replay===true,'Review':r.issues.filter(code).join(', ')||null
      },'R01');
    }
  }else if(x.kind==='renaissance-comparison'&&x.schema===1&&x.authorityHz===60&&sha(x.baseline)&&
    x.fixture==='dockyard_powerslam'&&x.profile==='cinema'&&Array.isArray(x.frames)&&x.frames.length<=64){
    for(const f of x.frames){
      if(!code(f.phase)||!label(f.angle)||!digest(f.baseline?.sha256)||!digest(f.candidate?.sha256))
        throw Error('Invalid still comparison.');
      const match=['sameAuthority','samePose','sameCamera','sameLighting'].every(k=>f[k]===true);
      add('Still comparison',f.phase+' · '+f.angle,!match,{
        'Baseline revision':x.baseline,Action:x.fixture,Tick:n(f.tick),Profile:x.profile,
        'Authority matched':f.sameAuthority===true,'Pose matched':f.samePose===true,
        'Camera matched':f.sameCamera===true,'Lighting matched':f.sameLighting===true,
        'Same PNG bytes':f.baseline.sha256===f.candidate.sha256,
        'Original PNG':f.baseline.sha256,'Current PNG':f.candidate.sha256
      },'R03');
    }
  }else if(x.kind==='renaissance-render'&&x.schema===1&&x.authorityHz===60&&
    x.fixture==='dome-arena-v1'&&x.profile==='balanced'&&Array.isArray(x.runs)&&x.runs.length<=16){
    if(x.appearance?.method==='paired-screen-detail-v1'&&Array.isArray(x.appearance.pairs)&&x.appearance.pairs.length===6){
      for(const p of x.appearance.pairs){
        add('Wardrobe',n(p.width)+' × '+n(p.height)+' · '+(code(p.phase)??'frame'),
          p.hold!==false||p.lost>=3||p.adjacent===true||!Number.isFinite(p.meanRgbDelta),{
            Tick:n(p.tick),'Lost tiles':n(p.lost),Adjacent:p.adjacent===true,
            'Mean RGB delta':n(p.meanRgbDelta),'Changed pixels':n(p.changed),'Strong changes':n(p.strong),
            'Reference digest':short(p.reference),'Candidate digest':short(p.candidate),'Visual review':'pending',
          },'R03');
      }
    }
    for(const r of x.runs)for(const backend of ['WebGL','WebGPU']){
      const m=r[backend];
      add('Graphics',backend+' · '+n(r.width)+' × '+n(r.height),
        !x.complete||x.hardware!=='verified'||r.comparison!=='matched-submission'||
          !Number.isFinite(m?.frameP95Ms)||m.frameP95Ms<=0||m.frameP95Ms>16.67,{
          Browser:label(x.browser),Hardware:code(x.hardware),Profile:x.profile,Fixture:x.fixture,
          Order:pair(r.order),Comparison:code(r.comparison),Status:code(m?.status),
          Frames:n(m?.frames),Late:n(m?.late),Draws:n(m?.drawCalls),Triangles:n(m?.triangles),
          ...ms('P50 frame',m?.frameP50Ms),...ms('P95 frame',m?.frameP95Ms),
          ...ms('P95 submit',m?.cpuP95Ms),...ms('P95 GPU',m?.gpuP95Ms)
        },'R03');
    }
  }else if(x.kind==='renaissance-pairs'&&x.schema===1&&x.scope==='synthetic study'&&
    Array.isArray(x.rows)&&x.rows.length<=100&&now<Date.parse(x.expiresAt)){
    for(const r of x.rows){
      const crossings=Object.values(r.contacts??{}).reduce((a,v)=>a+v.afterIntersections,0);
      const id=pair(r.ids);
      if(!id)throw Error('Unexpected rig identity.');
      const hold=r.failed||r.holds?.length||r.handoffs?.length||crossings||!r.counterAges?.length;
      add('Pairing',id,hold,{Action:code(x.action),Seat:n(r.seat),Holds:count(r.holds),
        'Failed fit':r.failed===true,Handoffs:count(r.handoffs),Crossings:n(crossings),
        'Floor penetration · m':n(r.floorM),'Support margin · m':n(r.loadMarginM),
        'Guided actor ticks':n(r.guideActorTicks),'Counter ages':count(r.counterAges),FK:n(r.playback?.testedTicks)},'R05');
      for(const [key,c] of Object.entries(r.contacts??{})){
        add('Contact',id+' · '+(code(key)??'region'),c.afterIntersections||c.afterMaxM>.015,
          {Seat:n(r.seat),Pairs:n(c.pairs),'Peak gap · m':n(c.afterMaxM),
            'Original gap · m':n(c.beforeMaxM),Crossings:n(c.afterIntersections),
            'New crossings':count(c.newIntersectionTicks),'Worst tick':n(c.worstTick)},'R05');
      }
      for(const p of r.physics??[]){
        add('Physics',id+' · '+(p.adaptive?'adaptive':'fixed'),p.sweptThrough||p.peakConstraintGapM>.015,
          {Seat:n(r.seat),Steps:n(p.substeps),Floor:n(p.ground),'Pair contacts':n(p.pair),
            'Swept warnings':n(p.sweptThrough),'Joint gap · m':n(p.peakConstraintGapM),
            'Fitted length error · m':n(p.peakLengthErrorM)},'R06');
      }
    }
  }else if(x.schema===1&&x.private===true&&x.source==='engine-simulation'&&x.compiler==='dockyard-1.0.0'&&
     x.canPublish===false&&now<Date.parse(x.expiresAt)&&digest(x.sha256)){
    add('Motion Lab',short(x.sha256),!Array.isArray(x.holds)||x.holds.length||x.unresolved?.handoffs?.length||
      Object.keys(x.unresolved?.crossingPairs??{}).length,{
      Detector:x.detector==='rgb markers'?x.detector:null,Compiler:code(x.compiler),Cameras:count(x.cameras),
      'Held frames':x.cameras?.reduce((a,c)=>a+c.held.length,0),Confidence:n(x.summary?.confidence),
      Stereo:n(x.summary?.stereo),Corrections:n(x.summary?.manual),Paired:n(x.summary?.paired),
      'Engine RMS · px':n(x.engineRmsPx),'Fit RMS · px':n(x.retargetRmsPx),'Carry gap · m':n(x.peakGripGapM),
      'Floor penetration · m':n(x.peakSolePenetrationM),Holds:count(x.holds),Handoffs:count(x.unresolved?.handoffs)
    },'R04');
  }else if(x.action==='train'&&digest(x.pin)&&x.promotionAuthorized===false&&x.holdoutRun===false){
    add('Training',short(x.pin),false,{Model:short(x.modelSha256),Teachers:n(x.teachers),
      Samples:n(x.demonstrations),'Self-play bouts':n(x.selfPlayBouts),'Motion cues':n(x.calibrated),
      'Development comparisons':n(x.developmentRoundRobin)},'R07');
  }else if((x.kind==='refinement-learning-evaluation'||x.action==='evaluate')&&x.promotionAuthorized===false&&
    digest(x.pin??x.modelSha256)&&Array.isArray(x.utilityDelta?.interval95)){
    const failures=Object.entries(x.checks).filter(([,v])=>v!==true).map(([k])=>code(k)).filter(Boolean);
    add('Model comparison',short(x.pin??x.modelSha256),failures.length||x.allStudyChecksPassed!==true,{
      'Paired samples':n(x.utilityDelta.pairs),'Mean utility change':n(x.utilityDelta.mean),
      '95% lower':n(x.utilityDelta.interval95[0]),'95% upper':n(x.utilityDelta.interval95[1]),
      'Changed trajectories':n(x.changedTrajectories),'Replays':n(x.studyReplaysVerified),
      'Failed checks':failures.join(', ')||null},'R08');
  }else if(x.kind==='renaissance-onnx'&&x.schema===1&&x.rules===39&&x.source==='synthetic-development'&&
    x.promotionAuthorized===false&&digest(x.pin)&&digest(x.modelSha256)&&digest(x.graphSha256)){
    for(const key of ['javascript','wasm','webgpu']){
      const row=x.providers?.[key];
      if(!row||row.requested!==key)throw Error('Missing inference comparison.');
      add('Inference',key+' · '+short(x.pin),row.status!=='measured'||row.confirmed!==true||
        row.mismatches!==0||row.deadlineMisses!==0||row.fallbacks!==0||
        row.timings?.count!==x.samples||key!=='javascript'&&row.scoreMismatches!==0,{
        Browser:label(x.browser),Host:label(x.host),Status:code(row.status),Provider:key,
        Confirmed:row.confirmed===true,Model:short(x.modelSha256),Graph:short(x.graphSha256),
        Samples:n(row.timings?.count),Mismatches:n(row.mismatches),'Score mismatches':n(row.scoreMismatches),
        Fallbacks:n(row.fallbacks),'Deadline misses':n(row.deadlineMisses),
        ...ms('Budget',x.deadlineMs),...ms('Startup',row.loadMs),...ms('Inference p95',row.timings?.p95),
        ...ms('Worst inference',row.timings?.max)
      },'R08');
    }
  }else if(x.kind==='refinement-shadow-inference'&&x.schema===1&&x.promotionAuthorized===false){
    add('Inference',short(x.modelSha256),x.passed!==true,{Browser:label(x.browser),Host:label(x.host),
      Bytes:n(x.modelBytes),Fallbacks:n(x.fallbacks),Mismatches:n(x.mismatches),
      ...ms('P95 round trip',x.deliveryMs?.p95),...ms('Worst round trip',x.deliveryMs?.max),
      'Replayed':x.replayVerified===true,'Contention':x.concurrent?.passed===true},'R08');
  }else if(code(x.checkpoint)&&x.report?.schema===1&&x.report.metadata?.rules===39){
    const r=x.report;
    const discrepancies=Object.values(r.impactIntegrity??{}).filter(Number.isFinite);
    const health=r.invalid||r.pairMotion?.alerts||r.faults.length||x.screenshotError||x.errors?.length||
      ['duplicates','mutations','invalidLoss','lossOnMiss','missing'].some(k=>r.impactIntegrity?.[k]>0);
    add('Gameplay',code(x.checkpoint),health,{Venue:code(r.metadata.venue),Mode:code(r.metadata.mode),
      'Wrestlers':pair(r.latest?.players.map(p=>p.id)),Drill:code(r.metadata.drill),
      Tick:n(r.latest?.tick),Faults:count(r.faults),Invalid:n(r.invalid),Frames:n(r.totalFrames),
      'Visual alerts':n(r.pairMotion?.alerts),'Impact evidence':discrepancies.length>0,
      'Capture error':!!x.screenshotError,...ms('P95 frame',r.frameP95Ms),
      ...ms('P95 draw',r.drawP95Ms),...ms('Longest gap',r.maxFrameGapMs)},'R01');
    for(const e of r.events?.slice(-80)??[]){
      const action=code(e.move??e.moveId);
      if(action&&code(e.outcome))add('Combat action',action,e.contact?.valid===false,{
        Checkpoint:x.checkpoint,Tick:n(e.t),Attacker:n(e.attacker),Defender:n(e.defender),
        Outcome:code(e.outcome),Loss:n(e.loss),'Contact recorded':!!e.contact},'R01');
    }
  }else throw Error('Unrecognized, unauthorized, expired or unsupported measurement.');
  if(!rows.length||rows.length>1500)throw Error('Unexpected observation count.');
  return rows;
}
