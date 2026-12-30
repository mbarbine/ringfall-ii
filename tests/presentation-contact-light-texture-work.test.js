// tests/presentation-contact-light-texture-work.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {ContactLight} from '../src/contact-light.js';
import {SRGBColorSpace,LinearFilter} from 'three';

const n=128;
const create=()=>new ContactLight({add(){}});
// Original independent pixel formulas, including all rounding and transparent
// exterior pixels. Compare full RGBA arrays rather than sampled alpha values.
function reference(guard){
  const data=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++){
    const x=(i%n+.5)*2/n-1,y=(Math.floor(i/n)+.5)*2/n-1;
    const d=Math.hypot(x,y);
    if(d>=1)continue;
    const a=Math.atan2(y,x);
    let v;
    if(guard){
      const arc=Math.max(0,(Math.cos(2*a+.38)+.52)*.66);
      const ridge=d=>Math.exp(-480*d*d);
      v=arc*(ridge(d-.69)+.6*ridge(d-.49))+.42*Math.exp(-7*d*d);
    }else{
      const streak=Math.pow(Math.max(0,Math.cos(7*a+Math.sin(3*a))),16);
      const line=Math.exp(-y*y*1950);
      v=Math.exp(-28*d*d)+(.33*line+.56*streak)*(1-d)**1.4;
      v+=.25*Math.exp(-5*d*d);
    }
    data[4*i]=guard?97:255;
    data[4*i+1]=guard?217:207+Math.round(48*Math.exp(-58*d*d));
    data[4*i+2]=guard?255:127+Math.round(128*Math.exp(-45*d*d));
    data[4*i+3]=Math.min(255,Math.round(300*v));
  }
  return data;
}

test('guard and strike textures preserve all original pixels and sampling',()=>{
  const light=create();
  for(const [map,guard] of [[light.deflect,true],[light.strike,false]]){
    assert.equal(map.image.width,n);assert.equal(map.image.height,n);
    assert.equal(map.colorSpace,SRGBColorSpace);
    assert.equal(map.minFilter,LinearFilter);assert.equal(map.magFilter,LinearFilter);
    assert.ok(map.version>0);
    assert.deepEqual(map.image.data,reference(guard));
    console.log(`${guard?'guard':'strike'} RGBA sha256=${createHash('sha256').update(map.image.data).digest('hex')}`);
  }
  assert.equal(light.sprite.material.map,light.strike);
  assert.equal(light.sprite.visible,false);
});

test('each light and texture retains independent mutable storage',()=>{
  const a=create(),b=create();
  assert.notEqual(a.deflect,a.strike);assert.notEqual(a.deflect,b.deflect);
  assert.notEqual(a.strike,b.strike);
  assert.notEqual(a.deflect.image.data.buffer,a.strike.image.data.buffer);
  assert.notEqual(a.deflect.image.data.buffer,b.deflect.image.data.buffer);
  assert.notEqual(a.strike.image.data.buffer,b.strike.image.data.buffer);
  a.strike.image.data[0]=7;
  assert.equal(b.strike.image.data[0],0);assert.equal(a.deflect.image.data[0],0);
});

test('one polar traversal and one strike-line evaluation per row',()=>{
  const keys=['hypot','atan2','exp'];
  const counts=Object.fromEntries(keys.map(k=>[k,0]));
  const originals=Object.fromEntries(keys.map(k=>[k,Math[k]]));
  let inside=0;
  for(let i=0;i<n*n;i++)if(Math.hypot((i%n+.5)*2/n-1,(Math.floor(i/n)+.5)*2/n-1)<1)inside++;
  try{
    for(const k of keys)Math[k]=(...args)=>{counts[k]++;return originals[k](...args);};
    create();
  }finally{for(const k of keys)Math[k]=originals[k];}
  console.log(`analytic evaluations: ${JSON.stringify(counts)}, interior=${inside}`);
  assert.deepEqual(counts,{hypot:n*n,atan2:inside,exp:7*inside+n});
});
