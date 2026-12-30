import {Vector3} from 'three';
import {names} from './reconstruct.js';
import {edges} from './reference.js';

// Calibration films use saturated, widely separated IDs. They exercise the
// pixel decoder and identity paths without posing as detector benchmarks.
export function marker(i){return [(i%5)*50+40,(Math.floor(i/5)%3)*80+50,Math.floor(i/15)*170+55];}

// Some encoders map RGBA to full-range VP8, then decode the untagged stream
// as limited range. Encode the actual 4:2:0 planes explicitly so our colour
// identities survive that round trip. BT.601 studio swing, chroma averaged
// across each 2 x 2 block. The markers are aligned to this sampling grid.
export function calibrationI420(rgb,w,h,out){
  if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<2||h<2||w%2||h%2||
    rgb.length!==w*h*3||out.length!==w*h*3/2)throw Error('Invalid calibration planes.');
  const n=w*h;
  let u=n,v=n+n/4;
  for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){
    let r=0,g=0,b=0;
    for(let i=0;i<2;i++){
      const j=(y+i)*w+x;
      for(let k=j;k<j+2;k++){
        const a=rgb[k*3],c=rgb[k*3+1],d=rgb[k*3+2];
        r+=a;g+=c;b+=d;
        out[k]=16+((66*a+129*c+25*d+128)>>8);
      }
    }
    out[u++]=128+((-38*r-74*g+112*b+512)>>10);
    out[v++]=128+((112*r-94*g-18*b+512)>>10);
  }
  return out;
}

export function detectMarkers(rgba,w,h){
  const sums=Array.from({length:30},()=>[0,0,0]);
  for(let y=0,n=0;y<h;y++)for(let x=0;x<w;x++,n+=4){
    const a=(rgba[n]-40)/50,b=(rgba[n+1]-50)/80,c=(rgba[n+2]-55)/170;
    const r=Math.round(a),g=Math.round(b),v=Math.round(c);
    if(r<0||r>4||g<0||g>2||v<0||v>1||Math.abs(a-r)>.22||Math.abs(b-g)>.14||Math.abs(c-v)>.07)continue;
    const s=sums[r+g*5+v*15];
    s[0]+=x;s[1]+=y;s[2]++;
  }
  const points=sums.map(([x,y,n])=>n>=4&&n<=64?[x/n,y/n,Math.min(.99,n/21)]:null);
  return [points.slice(0,15),points.slice(15)];
}

export function paint(view,tracks,plate=null){
  const [w,h]=view.size,out=new Uint8Array(w*h*3).fill(18);
  if(plate){
    if(plate.length!==w*h*4)throw Error('Invalid calibration plate.');
    // Keep neutral levels outside the two low-chroma codes, including
    // conversion error. All colour in the decoded shot belongs to tags.
    for(let j=0,k=0;j<out.length;j+=3,k+=4){
      const gray=66+((27*plate[k]+95*plate[k+1]+12*plate[k+2])>>8);
      out[j]=out[j+1]=out[j+2]=gray;
    }
  }
  function dot(x,y,r,rgb){
    for(let b=y-r;b<y+r;b++)for(let a=x-r;a<x+r;a++){
      if(a<0||a>=w||b<0||b>=h)continue;
      const k=3*(b*w+a);
      out[k]=rgb[0];out[k+1]=rgb[1];out[k+2]=rgb[2];
    }
  }
  const xy=tracks.map(body=>names.map(name=>{
    const pos=new Vector3(...body[name].xyz).applyAxisAngle(new Vector3(0,1,0),-view.yawRadians);
    return [view.origin[0]+pos.x*view.pixelsPerMetre,view.origin[1]-pos.y*view.pixelsPerMetre];
  }));
  for(let x=0;x<w;x+=2)dot(x,view.origin[1],1,[100,100,100]);
  if(!plate)for(const [i,body] of xy.entries())for(const [a,b] of edges){
    const [u,v]=body[a],dx=body[b][0]-u,dy=body[b][1]-v,n=Math.ceil(Math.hypot(dx,dy));
    for(let j=0;j<n;j++)dot(Math.round(u+j*dx/n),Math.round(v+j*dy/n),2,i?[160,160,160]:[202,202,202]);
  }
  for(const [i,body] of xy.entries())for(const [j,[x,y]] of body.entries())
    dot(Math.round(x/2)*2,Math.round(y/2)*2,4,marker(i*15+j));
  return out;
}
