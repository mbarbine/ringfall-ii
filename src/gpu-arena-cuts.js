// Presentation-only camera edits. Never hold a match, command, actor name
// or render target here. All times are absolute ticks in one verified cut.
export const maxShots=12;
const lenses=new Set(["1","2","3","4","orbit"]);
const range=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;

function shot(tick,angle,view){
 if(!lenses.has(angle))throw RangeError("Unknown replay camera");
 let orbit=null;
 if(angle==="orbit"){
  const {yaw,tilt,distance}=view??{};
  if(!range(yaw,-180,180)||!range(tilt,2,78)||!range(distance,2,14))
   throw RangeError("Invalid free camera");
  orbit=Object.freeze({yaw,tilt,distance});
 }
 return Object.freeze({tick,angle,orbit});
}

export function sameCamera(a,b){
 return a?.angle===b?.angle&&a?.orbit?.yaw===b?.orbit?.yaw&&
  a?.orbit?.tilt===b?.orbit?.tilt&&a?.orbit?.distance===b?.orbit?.distance;
}

export function cameraTrack({first,through}){
 if(!Number.isSafeInteger(first)||!Number.isSafeInteger(through)||first<0||first>=through||through-first>480)
  throw RangeError("Expected one replay buffer");
 let shots=[shot(first,"1")];
 const history=[];
 const check=tick=>{
  if(!Number.isSafeInteger(tick)||tick<first||tick>through)throw RangeError("Outside replay buffer");
 };
 function at(tick){
  check(tick);
  return shots.findLast(view=>view.tick<=tick);
 }
 function replace(next,coalesce=false){
  if(!coalesce||!history.length){
   history.push(shots);
   if(history.length>16)history.shift();
  }
  shots=next;
 }
 return {
  at,
  get size(){return shots.length;},
  get canUndo(){return !!history.length;},
  undo(){
   if(!history.length)return false;
   shots=history.pop();return true;
  },
  split(tick){
   const active=at(tick);
   if(tick===through||active.tick===tick||shots.length>=maxShots)return false;
   const next=shots.slice();
   next.splice(shots.indexOf(active)+1,0,shot(tick,active.angle,active.orbit));
   replace(next);return true;
  },
  join(tick){
   const active=at(tick);
   if(active.tick===first)return false;
   replace(shots.filter(s=>s!==active));return true;
  },
  set(tick,angle,orbit,coalesce=false){
   const active=at(tick),next=shot(active.tick,angle,orbit);
   if(sameCamera(next,active))return false;
   replace(shots.map(s=>s===active?next:s),coalesce);return true;
  },
  // Trims hide earlier and later shots without losing their boundaries.
  visible(from,to){
   check(from);check(to);
   if(from>=to)throw RangeError("Invalid shot range");
   return shots.flatMap((s,index)=>{
    const start=Math.max(from,s.tick),end=Math.min(to,(shots[index+1]?.tick??through+1)-1);
    return end<start?[]:[{...s,start,end}];
   });
  },
  // Under load a single animation frame may cross several cuts. Always
  // submit the first frame of each scheduled shot in order.
  advance(previous,target){
   check(previous);check(target);
   if(target<previous)throw RangeError("Reversed playback clock");
   return shots.find(s=>s.tick>previous&&s.tick<=target)?.tick??target;
  }
 };
}
