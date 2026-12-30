// src/venue-radiance.js
// Original, analytic, linear-light venue probes. No external HDR asset or simulation RNG.
const profiles={
  "dome": {
    "sky": [
      0.24,
      0.27,
      0.34
    ],
    "floor": [
      0.085,
      0.065,
      0.055
    ],
    "warm": [
      5.2,
      3.85,
      2.75
    ],
    "cool": [
      2.45,
      3.65,
      5.5
    ],
    "side": 1,
    "intensity": 0.34
  },
  "turkey_dome": {
    "sky": [
      0.27,
      0.22,
      0.2
    ],
    "floor": [
      0.1,
      0.065,
      0.045
    ],
    "warm": [
      5.5,
      3.55,
      2.1
    ],
    "cool": [
      2.1,
      3.9,
      4.9
    ],
    "side": -1,
    "intensity": 0.31
  },
  "yard": {
    "sky": [
      0.2,
      0.29,
      0.46
    ],
    "floor": [
      0.055,
      0.075,
      0.075
    ],
    "warm": [
      4.4,
      3.2,
      1.8
    ],
    "cool": [
      2.2,
      3.5,
      5.3
    ],
    "side": -1,
    "intensity": 0.31
  },
  "backstage": {
    "sky": [
      0.21,
      0.3,
      0.3
    ],
    "floor": [
      0.06,
      0.08,
      0.08
    ],
    "warm": [
      4.8,
      4.25,
      3.4
    ],
    "cool": [
      2.1,
      4.1,
      4.4
    ],
    "side": -1,
    "intensity": 0.32
  },
  "underground": {
    "sky": [
      0.19,
      0.17,
      0.28
    ],
    "floor": [
      0.075,
      0.05,
      0.085
    ],
    "warm": [
      4.9,
      3.1,
      2.55
    ],
    "cool": [
      3.2,
      2.5,
      5.5
    ],
    "side": 1,
    "intensity": 0.36
  }
};
function radianceProfile(venue){return Object.hasOwn(profiles,venue)?profiles[venue]:profiles.dome;}
export function venueRadiance(venue,width=256,height=128){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<4||height<2||width>1024||height>512)throw new RangeError("Invalid radiance dimensions");
  const p=radianceProfile(venue),data=new Float32Array(width*height*4);
  const unit=(x,y,z)=>{const n=Math.hypot(x,y,z);return [x/n,y/n,z/n];};
  const lamps=[
    {dir:unit(-p.side*6.8,7.8,4.7),colour:p.warm,sharp:31},
    {dir:unit(p.side*4.6,3.2,-6.8),colour:p.cool,sharp:24},
    {dir:unit(0,8,-.8),colour:[1.9,1.8,1.65],sharp:13},
    {dir:unit(-p.side*2.7,1.4,-4.2),colour:p.cool.map(v=>v*.18),sharp:11}
  ];
  // Longitude is invariant across rows. Retain double precision so the
  // original Float32 radiance accumulation receives identical inputs.
  const longitudeCos=new Float64Array(width),longitudeSin=new Float64Array(width);
  for(let x=0;x<width;x++){
    const theta=2*Math.PI*((x+.5)/width-.5);
    longitudeCos[x]=Math.cos(theta);longitudeSin[x]=Math.sin(theta);
  }
  for(let y=0;y<height;y++){
    const phi=Math.PI*(y+.5)/height,dy=-Math.cos(phi),r=Math.sin(phi);
    const top=Math.max(0,dy),bottom=Math.max(0,-dy),sky=.47+.53*top;
    // The ambient RGB terms are row-invariant. Preserve each Float32 store
    // and the original lamp accumulation order rather than summing in doubles.
    const red=p.sky[0]*sky+p.floor[0]*bottom;
    const green=p.sky[1]*sky+p.floor[1]*bottom;
    const blue=p.sky[2]*sky+p.floor[2]*bottom;
    for(let x=0,at=y*width*4;x<width;x++,at+=4){
      const dx=r*longitudeCos[x],dz=r*longitudeSin[x];
      data[at]=red;data[at+1]=green;data[at+2]=blue;
      for(let i=0;i<lamps.length;i++){
        const l=lamps[i],dot=dx*l.dir[0]+dy*l.dir[1]+dz*l.dir[2];
        const amount=Math.exp(l.sharp*(Math.min(1,dot)-1));
        data[at]+=l.colour[0]*amount;
        data[at+1]+=l.colour[1]*amount;
        data[at+2]+=l.colour[2]*amount;
      }
      data[at+3]=1;
    }
  }
  return {data,width,height,intensity:p.intensity};
}
export function immersivePixelRatio(w,h,dpr,cap,quality,phone){
  if(![w,h,dpr,cap].every(Number.isFinite)||w<=0||h<=0||dpr<=0||cap<=0)return 1;
  const pixels=quality==="cinematic"?12441600:quality==="cinema"?8294400:quality==="performance"?1500000:phone?1600000:3500000;
  // Supersample thin ropes and character outlines on 1x desktop displays
  // when the player explicitly selects Cinema. Retain the 4K pixel ceiling.
  // Cinematic raises both the supersample floor and the pixel budget by
  // half again; phones keep their existing budgets on every tier.
  const density=quality==="cinematic"&&!phone?Math.max(1.5,dpr):quality==="cinema"&&!phone?Math.max(1.25,dpr):dpr;
  return Math.min(density,cap,Math.sqrt(pixels/(w*h)));
}
