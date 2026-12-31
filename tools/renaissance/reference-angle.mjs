/*
 * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *
 * Developed at SunSoft, a Sun Microsystems, Inc. business.
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 */
// Detached Node 24 arm64 compatibility experiment. Constants and reduction
// intervals adapted from Sun's fdlibm, https://netlib.org/fdlibm/s_atan.c
// and https://netlib.org/fdlibm/e_atan2.c. No match selects this at runtime.
//
// The local arm64 reference matches single-rounding multiply/add at several
// points in the polynomial. Keeping only the rounded product changes which
// side of zero a centered hit lands on. Compensate for both operations with
// a split product and a two-sum residual. This is for these reduced inputs,
// with no claim of correct rounding for arbitrary numbers.
function mulAdd(a,b,c){
  const product=a*b,rounded=product+c;
  const delta=rounded-product;
  const addError=(product-(rounded-delta))+(c-delta);
  const t=134217729*a,u=134217729*b,ah=t-(t-a),al=a-ah,bh=u-(u-b),bl=b-bh;
  const prodError=(((ah*bh-product)+ah*bl)+al*bh)+al*bl;
  return rounded+(addError+prodError);
}

// Finite positive argument, angle addition centered at
// 0, atan(1/2), pi/4, atan(3/2) or pi/2.
const centre=[0,0.4636476090008061,0.7853981633974483,0.982793723247329,1.5707963267948966];
const tail=[0,2.2698777452961687e-17,3.061616997868383e-17,1.3903311031230998e-17,6.123233995736766e-17];
const series=[0.3333333333333293,-0.19999999999876483,0.14285714272503466,-0.11111110405462356,
  0.09090887133436507,-0.0769187620504483,0.06661073137387531,-0.058335701337905735,
  0.049768779946159324,-0.036531572744216916,0.016285820115365782];
function inverseSlope(t){
  if(t<2**-29)return t;
  if(t>=2**66)return centre[4];
  let z,sector;
  if(t<7/16){z=t;sector=0;}
  else if(t<11/16){z=(t-.5)/(1+.5*t);sector=1;}
  else if(t<19/16){z=(t-1)/(1+t);sector=2;}
  else if(t<39/16){z=(t-1.5)/mulAdd(1.5,t,1);sector=3;}
  else{z=-1/t;sector=4;}
  const r=z*z,s=r*r;
  let odd=series[9],even=series[10];
  for(let n=8;n>=0;n-=2){
    even=mulAdd(s,even,series[n]);
    if(n>0)odd=mulAdd(s,odd,series[n-1]);
  }
  if(!sector)return mulAdd(-z,r*even+s*odd,z);
  const error=mulAdd(z,r*even+s*odd,-tail[sector]);
  return centre[sector]+(z-error);
}

// Use the same high-word ratio boundary in both engines. Comparing a
// rounded quotient with 2**61 on this edge can change the final bit.
const word=new DataView(new ArrayBuffer(8));
function magnitudeWord(v){
  word.setFloat64(0,v,false);
  return word.getUint32(0,false)&0x7fffffff;
}

export function referenceAngle(y,x){
  // Preserve signed zero and the conventional axis and infinity results.
  if(x===0||y===0||!Number.isFinite(x)||!Number.isFinite(y))return Math.atan2(y,x);
  const sign=y<0?-1:1;
  if(magnitudeWord(y)-magnitudeWord(x)>=61*2**20)return sign*centre[4];
  const acute=inverseSlope(Math.abs(y/x));
  return sign*(x>0?acute:Math.PI-(acute-2*tail[4]));
}
