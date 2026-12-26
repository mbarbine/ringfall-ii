// tools/opening-evidence.mjs
// Read-only browser smoke checks. Preparation is not admitted combat and a
// deliberately idle tick-zero match is not required to advance authority.
const heartbeatNames=['frame','input','render'];
const stageNames=['simulation','render','hud','input','audio','haptics','diagnostics','other'];
const finiteMs=value=>Number.isFinite(value)&&value>=0;
const samples=value=>Number.isSafeInteger(value)&&value>=0;
const fail=(issues,path,reason)=>issues.push({path,reason});

export function checkOpeningPreparation(report,{smokeLimitMs=5000,requireFenceAttribution=false}={}){
 if(!finiteMs(smokeLimitMs)||smokeLimitMs===0)throw new TypeError('Positive smoke limit required');
 const issues=[],prep=report?.openingPreparation,fence=prep?.fence;
 if(!prep){fail(issues,'openingPreparation','missing completed preparation');return issues;}
 if(!finiteMs(prep.drawMs))fail(issues,'openingPreparation.drawMs','invalid draw duration');
 else if(prep.drawMs>=smokeLimitMs)fail(issues,'openingPreparation.drawMs','opening synchronous draw exceeded smoke limit');
 if(!finiteMs(fence?.elapsedMs))fail(issues,'openingPreparation.fence.elapsedMs','invalid fence duration');
 if(!samples(fence?.polls)||fence.polls<1)fail(issues,'openingPreparation.fence.polls','missing GPU synchronization polls');
 if(fence?.status!=='signaled')fail(issues,'openingPreparation.fence.status','not a timely observed fence signal');
 if(requireFenceAttribution){
  const synchronous=['contextCheckMaxMs','fenceSetupMs','flushMs','pollMaxMs','cleanupMs'];
  const names=[...synchronous,'yieldMaxMs','beforeFirstYieldMs','syncSegmentMaxMs'];
  for(const name of names){
   const value=fence?.[name],path='openingPreparation.fence.'+name;
   if(!finiteMs(value))fail(issues,path,'missing or invalid fence timing evidence');
   else if(synchronous.includes(name)&&value>=smokeLimitMs)fail(issues,path,'opening synchronous fence operation exceeded smoke limit');
   else if(name==='yieldMaxMs'&&value>=smokeLimitMs)fail(issues,path,'opening asynchronous yield exceeded smoke limit');
  }
  if(finiteMs(fence?.beforeFirstYieldMs)&&finiteMs(fence?.syncSegmentMaxMs)&&fence.beforeFirstYieldMs>fence.syncSegmentMaxMs)
   fail(issues,'openingPreparation.fence.syncSegmentMaxMs','inconsistent synchronous segment timing');
  if(finiteMs(fence?.syncSegmentMaxMs)&&fence.syncSegmentMaxMs>=smokeLimitMs&&!synchronous.some(name=>finiteMs(fence?.[name])&&fence[name]>=smokeLimitMs))
   fail(issues,'openingPreparation.fence.syncSegmentMaxMs','opening continuous synchronous fence work exceeded smoke limit');
  if(finiteMs(prep.drawMs)&&prep.drawMs<smokeLimitMs&&finiteMs(fence?.beforeFirstYieldMs)&&fence.beforeFirstYieldMs<smokeLimitMs&&prep.drawMs+fence.beforeFirstYieldMs>=smokeLimitMs)
   fail(issues,'openingPreparation.drawMs','combined first draw and pre-yield fence work exceeded smoke limit');
 }
 return issues;
}

export function checkOpeningCadence(report,{requireIdle=false,smokeLimitMs=5000}={}){
 const issues=[],channels=report?.liveness?.openingChannels,stages=report?.liveness?.openingStages;
 if(!finiteMs(smokeLimitMs)||smokeLimitMs===0)throw new TypeError('Positive smoke limit required');
 for(const name of heartbeatNames){
  const value=channels?.[name],path='openingChannels.'+name;
  if(!samples(value?.samples)||!finiteMs(value?.maxGapMs)){
   fail(issues,path,'missing or invalid heartbeat evidence');continue;
  }
  if(requireIdle&&value.samples===0)fail(issues,path,'no observed deliberate-idle heartbeat');
  if(value.maxGapMs>=smokeLimitMs)fail(issues,path,'opening heartbeat exceeded smoke limit');
 }
 for(const name of stageNames){
  const value=stages?.[name],path='openingStages.'+name;
  if(!samples(value?.samples)||!finiteMs(value?.maxElapsedMs)||!finiteMs(value?.maxSelfMs)||value.maxSelfMs>value.maxElapsedMs){
   fail(issues,path,'missing or invalid synchronous stage evidence');continue;
  }
  if(value.maxElapsedMs>=smokeLimitMs)fail(issues,path,'opening synchronous work exceeded smoke limit');
 }
 // A quick launch can admit its first step before any idle frame. An empty
 // opening channel is not a claim of deliberate-idle cadence qualification.
 const openingObserved=heartbeatNames.every(name=>samples(channels?.[name]?.samples)&&channels[name].samples>0);
 return {issues,openingObserved};
}
