// src/gpu-arena-clock.js
// Independent fixed simulation clock; rendering and device cadence cannot accelerate combat.
export class FixedClock{
 constructor(hz=60,maxSteps=5){
  if(!Number.isFinite(hz)||hz<=0||!Number.isInteger(maxSteps)||maxSteps<1)throw RangeError("Invalid clock");
  this.dt=1000/hz;this.maxSteps=maxSteps;this.reset();
 }
 reset(){this.previous=null;this.credit=0;this.dropped=0;}
 frame(now,step){
  if(!Number.isFinite(now))return 0;
  if(this.previous===null){this.previous=now;return 0;}
  // A stale callback must not move the accepted time backwards.
  if(now<=this.previous)return 0;
  const elapsed=now-this.previous;this.previous=now;
  const limit=this.dt*this.maxSteps;
  this.credit+=Math.min(elapsed,limit);
  this.dropped+=Math.max(0,elapsed-limit);
  let count=0;
  while(this.credit+1e-8>=this.dt&&count<this.maxSteps){
   this.credit=Math.max(0,this.credit-this.dt);step();count++;
  }
  return count;
 }
}
export class ArenaEdges{
 constructor(limit=16){this.limit=limit;this.serial=0;this.queue=[];this.dropped=0;}
 press(act,aim={}){
  if(!["punch","kick","grapple","throw","slam","action","jump","corner","dodge","headbutt","kung","smack","drag","fly","prop","taunt"].includes(act))return false;
  if(this.queue.length>=this.limit){this.dropped++;return false;}
  this.queue.push({...aim,act,pressId:++this.serial});return true;
 }
 sample(aim){return this.queue.shift()??{...aim,act:null};}
 clear(){this.queue.length=0;}
}
export function stickAxis(n){return Number.isFinite(n)&&Math.abs(n)>.18?Math.max(-1,Math.min(1,n)):0;}
