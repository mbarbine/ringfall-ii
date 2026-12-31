import {referenceAngle} from './reference-angle.mjs';

// Local replay experiment only. No Math member, original source, archive,
// result, angle field or saved command is patched. All paths take the
// unrounded inputs to the actual direction calculation.
const half=Math.PI/2,quarter=Math.PI/4;
// Residuals of the exact constants after rounding their high part to binary64.
const halfLow=6.123233995736766e-17,quarterLow=halfLow/2;
const edge=Math.SQRT2-1;

export function nearAxis(y,x){
  if(Number.isFinite(y)&&y!==0&&Math.abs(x)<Math.abs(y)*2**-26){
    // atan(z) = z + O(z^3). The discarded term here is below 1.2e-24.
    // Retain the low part of pi/2 until the last addition.
    return Math.sign(y)*(half+(halfLow-x/Math.abs(y)));
  }
  return Math.atan2(y,x);
}

// Reduce to |z| <= tan(pi/8). The alternating series error beyond degree
// 43 is below 2e-19 on that range. Floating operations still round.
// Inputs in an ordinary match are finite, with both signed zeros possible.
function firstOctant(t){
  const diagonal=t>edge;
  const z=diagonal?(t-1)/(t+1):t,negativeSquare=-z*z;
  let term=1/43;
  for(let n=41;n>=3;n-=2)term=1/n+negativeSquare*term;
  const low=z*negativeSquare*term;
  return diagonal ? quarter+(z+(quarterLow+low)) : z+low;
}
export function geometricAngle(y,x){
  if(!Number.isFinite(y)||!Number.isFinite(x)||x===0||y===0)return Math.atan2(y,x);
  const a=Math.abs(y),b=Math.abs(x);
  let turn;
  if(a>b){
    const delta=firstOctant(b/a);
    turn=half+(halfLow+(x<0?delta:-delta));
  }else{
    const delta=firstOctant(a/b);
    turn=x<0 ? Math.PI+(2*halfLow-delta) : delta;
  }
  return y<0?-turn:turn;
}

// Selector lives only in the private comparison bundle. It is always reset
// before any asynchronous hashing, including on a failed step.
let selected=null;
export function compareDirection(y,x){
  return selected?selected(y,x):Math.atan2(y,x);
}
export function withDirections(method,run){
  if(selected||!['native','axis','angle','reference'].includes(method))throw Error('Invalid direction comparison');
  selected=method==='axis'?nearAxis:method==='angle'?geometricAngle:
    method==='reference'?referenceAngle:Math.atan2;
  try{return run();}finally{selected=null;}
}
