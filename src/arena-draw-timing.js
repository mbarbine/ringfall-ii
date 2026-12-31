// Opt-in, loopback-only CPU wall time. Rendering can include waiting for
// the driver. These intervals must never be described as GPU execution.
export const drawStages=Object.freeze(["prepare","pose","gear","venue","crowd","impact","camera","visibility","submit"]);
const count=drawStages.length,capacity=8;
const nonnegative=value=>Number.isFinite(value)&&value>=0;
const numeric=value=>Number.isFinite(value)?value:null;
const label=value=>typeof value==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(value)?value:null;

function displayContext(arena,match,visual){
 const info=arena.renderer?.info,camera=arena.camera,position=camera?.position;
 const last=match.events?.at(-1),shot=arena.cinemaEvidence?.visible;
 const visible=shot?.current&&shot.tick===visual.tick&&shot.owner==="arena"?shot:null;
 return {
  tick:match.tick,poseTick:visual.tick,
  players:visual.players.slice(0,2).map(f=>({mode:label(f.mode),move:label(f.action),age:numeric(f.age),outside:!!f.outside})),
  event:last?{tick:numeric(last.t),type:label(last.type),outcome:label(last.outcome)}:null,
  camera:{angle:arena.angle==="Hard cam"?"Hard cam":label(arena.angle??"Auto"),
   cue:label(visible?.kind),shot:label(visible?.authoredName),frame:numeric(visible?.renderFrame),
   eye:[numeric(position?.x),numeric(position?.y),numeric(position?.z)],fov:numeric(camera?.fov)},
  renderer:{calls:numeric(info?.render?.calls),triangles:numeric(info?.render?.triangles),
   programs:numeric(info?.programs?.length),textures:numeric(info?.memory?.textures)}
 };
}

// No names, command packets, screenshots or retained pointers to the scene.
// Keep eight late presentations and the worst observation of each phase.
export function createDrawTiming(now=()=>performance.now()){
 const marks=new Float64Array(count+1),totals=new Float64Array(count),peaks=Array(count);
 let cursor,previous,total,invalid,overBudget,over50,over100,worst,maximum;
 function reset(){
  cursor=-1;previous=null;total=invalid=overBudget=over50=over100=0;
  worst=[];maximum=null;totals.fill(0);peaks.fill(null);
 }
 function suspend(){previous=null;cursor=-1;}
 function begin(at){
  if(cursor!==-1){invalid++;suspend();}
  if(!nonnegative(at)){cursor=-2;return;}
  marks[0]=at;cursor=0;
 }
 function mark(name){
  if(cursor<0)return;
  if(name!==drawStages[cursor]){cursor=-2;return;}
  try{
   const at=now();
   if(!nonnegative(at)){cursor=-2;return;}
   marks[++cursor]=at;
  }catch{cursor=-2;}
 }
 function discard(){
  invalid++;suspend();
 }
 function end(done,arena,match,visual){
  if(cursor!==count||!nonnegative(done)||!nonnegative(marks[0])||marks[count]>done||
     previous!==null&&marks[0]<previous||!Number.isSafeInteger(match?.tick)||
     !nonnegative(visual?.tick)||visual.tick>match.tick+1e-6||
     !Array.isArray(visual.players)||visual.players.length!==2)return discard();
  let keep=false;
  for(let i=0;i<count;i++){
   const dt=marks[i+1]-marks[i];
   if(!nonnegative(dt))return discard();
   if(!peaks[i]||dt>peaks[i].ms)keep=true;
  }
  const drawMs=done-marks[0],gapMs=previous===null?null:done-previous;
  const late=gapMs!==null&&(worst.length<capacity||gapMs>worst.at(-1).gapMs);
  const largest=!maximum||drawMs>maximum.drawMs;
  let row;
  if(keep||late||largest){
   try{
    row={frame:total+1,...displayContext(arena,match,visual),drawMs,gapMs,
     outsideMs:previous===null?null:marks[0]-previous,tailMs:done-marks[count],
     phases:Object.fromEntries(drawStages.map((name,i)=>[name,marks[i+1]-marks[i]]))};
   }catch{return discard();}
  }
  for(let i=0;i<count;i++){
   const ms=marks[i+1]-marks[i];
   totals[i]+=ms;
   if(!peaks[i]||ms>peaks[i].ms)peaks[i]={ms,row};
  }
  if(largest)maximum=row;
  if(late){
   worst.push(row);worst.sort((a,b)=>b.gapMs-a.gapMs||a.frame-b.frame);
   if(worst.length>capacity)worst.pop();
  }
  if(drawMs>1000/60)overBudget++;
  if(drawMs>50)over50++;
  if(drawMs>100)over100++;
  cursor=-1;previous=done;total++;
 }
 function report(){
  return structuredClone({schema:1,clock:"CPU wall milliseconds",frames:total,invalid,
   overBudget,over50,over100,maximumDraw:maximum,largestGaps:worst,
   stages:Object.fromEntries(drawStages.map((name,i)=>[name,{totalMs:totals[i],peak:peaks[i]}]))});
 }
 reset();
 return {reset,suspend,begin,mark,end,report};
}
