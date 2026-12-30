// tests/presentation-venue-radiance-row.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {venueRadiance} from '../src/venue-radiance.js';

// Reference arithmetic from 0cc47359061b957a2363ae37e673e1b04d93b607.
// Keep the old per-texel Float32 rounding and lamp iteration as an independent oracle.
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
function referenceRadiance(venue,width=256,height=128){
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
    const top=Math.max(0,dy),bottom=Math.max(0,-dy);
    for(let x=0;x<width;x++){
      const dx=r*longitudeCos[x],dz=r*longitudeSin[x];
      const at=(y*width+x)*4;
      for(let k=0;k<3;k++)data[at+k]=p.sky[k]*(.47+.53*top)+p.floor[k]*bottom;
      for(const l of lamps){
        const dot=dx*l.dir[0]+dy*l.dir[1]+dz*l.dir[2];
        const amount=Math.exp(l.sharp*(Math.min(1,dot)-1));
        for(let k=0;k<3;k++)data[at+k]+=l.colour[k]*amount;
      }
      data[at+3]=1;
    }
  }
  return {data,width,height,intensity:p.intensity};
}

const venues=['dome','turkey_dome','yard','backstage','underground','unknown'];
test('row-invariant work preserves every Float32 texel across all venue profiles and dimensions',()=>{
  for(const [width,height] of [[4,2],[17,9],[256,128],[1024,512]]){
    for(const venue of venues){
      const expected=referenceRadiance(venue,width,height),actual=venueRadiance(venue,width,height);
      assert.equal(actual.width,expected.width);
      assert.equal(actual.height,expected.height);
      assert.equal(actual.intensity,expected.intensity);
      // Compare bytes, including signed zero; no pixel tolerances or reduced dimensions.
      assert.equal(Buffer.compare(Buffer.from(actual.data.buffer),Buffer.from(expected.data.buffer)),0,`${venue} ${width}x${height}`);
    }
  }
});

test('probe generation does not construct a fresh lamp iterator per texel',()=>{
  const original=Array.prototype[Symbol.iterator];
  let iterations=0;
  try{
    Array.prototype[Symbol.iterator]=function(){
      if(this.length===4&&this[0]?.dir&&this[0]?.colour&&this[0]?.sharp===31)iterations++;
      return original.call(this);
    };
    venueRadiance('dome',256,128);
  }finally{Array.prototype[Symbol.iterator]=original;}
  assert.ok(iterations<=1,`lamp iterator constructions: ${iterations}`);
});

test('calls retain independent storage, default dimensions, fallback and invalid-dimension behavior',()=>{
  const a=venueRadiance('dome'),b=venueRadiance('missing');
  assert.equal(a.width,256);assert.equal(a.height,128);
  assert.equal(a.intensity,b.intensity);assert.notEqual(a.data.buffer,b.data.buffer);
  assert.deepEqual(a.data,b.data);
  a.data[0]=123;assert.notEqual(a.data[0],b.data[0]);
  for(const [w,h] of [[3,2],[4,1],[1025,512],[1024,513],[4.5,2],[NaN,2]]){
    assert.throws(()=>venueRadiance('dome',w,h),RangeError);
  }
});
