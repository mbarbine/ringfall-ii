// Do not attach console text, URLs, room IDs, errors, game state or
// screenshots. Only known graphics categories and scalar clocks leave
// this observer. Never call getContext from a diagnostic.
export function graphicsCounter(){
  const counts={memory:0,creation:0,loss:0,shader:0};
  return {record(text){
    if(/GL_OUT_OF_MEMORY|OUT_OF_HOST_MEMORY|out of memory|allocation failed/i.test(text))counts.memory++;
    if(/error creating webgl context|failed to create webgl|context creation failed/i.test(text))counts.creation++;
    if(/context lost|context_lost_webgl|webglcontextlost/i.test(text))counts.loss++;
    if(/shader error|error compiling|validate_status/i.test(text))counts.shader++;
  },read(){return {...counts};}};
}

export function watchGraphics(page){
  const observed=graphicsCounter();
  page.on('console',m=>observed.record(m.text()));
  page.on('pageerror',e=>observed.record(e.message));
  return observed;
}

export function registerGraphicsEvents(){
  const counts={};
  for(const name of ['webglcontextcreationerror','webglcontextlost','webglcontextrestored']){
    counts[name]=0;
    document.addEventListener(name,event=>{
      if(event.target?.id==='arena')counts[name]++;
    },true);
  }
  Object.defineProperty(window,'frwfRoomGraphicsCounts',{value:()=>({...counts})});
}

const tick=n=>Number.isSafeInteger(n)&&n>=0?n:null;
export function roomGraphicsReport(observed,room,data){
  const counts=data?.counts;
  return {console:observed.read(),seat:[0,1].includes(room.seat)?room.seat:null,
    connections:tick(room.connections),samples:tick(room.samples),lastTick:tick(room.latest?.tick),
    overlay:data?.unavailable===true?'unavailable':data?.hidden===true?'closed':
      data?.hidden===false?'other':'unreadable',
    creation:tick(counts?.webglcontextcreationerror),lost:tick(counts?.webglcontextlost),
    restored:tick(counts?.webglcontextrestored)};
}

export async function captureGraphics(page,observed,room){
  let timer,data;
  try{
    data=await Promise.race([
      page.evaluate(()=>({hidden:document.querySelector('#overlay')?.hidden,
        unavailable:!document.querySelector('#overlay')?.hidden&&
          document.querySelector('#overlay-title')?.textContent==='Arena graphics unavailable',
        counts:window.frwfRoomGraphicsCounts?.()})),
      new Promise(resolve=>{timer=setTimeout(resolve,1800);})
    ]);
  }catch{/* A closed page can still report connection and console counts. */}
  finally{clearTimeout(timer);}
  return roomGraphicsReport(observed,room,data);
}
