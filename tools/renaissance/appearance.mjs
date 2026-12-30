// A paired full-frame comparison after all timing windows have closed.
// Look for local pattern loss. Whole-frame similarity can conceal a flat
// shirt in a mostly identical arena. Never credit these statistics as an
// identity check or a substitute for a review of the original images.
import {createHash} from "node:crypto";
import {join} from "node:path";
import {limited} from "../dockyard/workspace.mjs";

const number=x=>Math.round(1e4*x)/1e4;
function check(ok,reason){if(!ok)throw Error(reason);}
const widths=[960,1280];
const hex=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);

export function comparePixels(left,right,width,height){
  check(Number.isSafeInteger(width)&&Number.isSafeInteger(height)&&width>=80&&
    height>=40&&width<=1920&&height<=1080,"Bad inspection raster.");
  for(const data of [left,right])check(data instanceof Uint8Array&&data.length===4*width*height,
    "Expected a complete RGBA plane.");
  const stride=Math.max(8,Math.round(width/40)),tiles=[];
  let total=0,changed=0,strong=0;
  // The actual capture includes translucent particles. Composite those over
  // the same black backing in both views, without changing the source buffers.
  const translucent=[0,0];
  const planes=[left,right].map((buf,k)=>{
    let plane=buf;
    for(let i=0;i<buf.length;i+=4){
      const alpha=buf[i+3];
      if(alpha===255)continue;
      if(!translucent[k]++)plane=new Uint8Array(buf);
      check(alpha>0 && translucent[k]<=width*height*.005,"Transparent Arena frame.");
      for(let c=0;c<3;c++)plane[i+c]=Math.round(buf[i+c]*alpha/255);
    }
    return plane;
  });
  [left,right]=planes;
  const value=(buf,i)=>(54*buf[i]+183*buf[i+1]+19*buf[i+2])/256;
  const distance=(buf,i,j)=>Math.abs(value(buf,i)-value(buf,j));
  // Each tile gets a paired luminance deviation and two-axis high
  // frequency energy. Do not align one image to the other or resample.
  for(let y=0;y<height;y+=stride)for(let x=0;x<width;x+=stride){
    let n=0,a=0,b=0,aa=0,bb=0,ab=0,delta=0,edgeA=0,edgeB=0;
    const endX=Math.min(width,x+stride),endY=Math.min(height,y+stride);
    for(let v=y;v<endY;v++)for(let u=x;u<endX;u++){
      const i=4*(v*width+u);
      const l=value(left,i),r=value(right,i);
      n++;a+=l;b+=r;aa+=l*l;bb+=r*r;ab+=l*r;
      const d=(Math.abs(left[i]-right[i])+Math.abs(left[i+1]-right[i+1])+Math.abs(left[i+2]-right[i+2]))/3;
      delta+=d;if(d>0)changed++;if(d>=24)strong++;
      if(u>x){edgeA+=distance(left,i,i-4);edgeB+=distance(right,i,i-4);}
      if(v>y){edgeA+=distance(left,i,i-width*4);edgeB+=distance(right,i,i-width*4);}
    }
    total+=delta;
    const ref=Math.sqrt(Math.max(0,aa/n-(a/n)**2)),candidate=Math.sqrt(Math.max(0,bb/n-(b/n)**2));
    const correlation=ref*candidate>1?(ab/n-a*b/(n*n))/(ref*candidate):null;
    const field=x+stride/2>=width*.22&&x+stride/2<=width*.78&&y+stride/2>=height*.12&&y+stride/2<=height*.91;
    // A local review alarm requires both a substantial visible change
    // and loss of the structure present in the reference.
    const lost=field&&ref>=14&&edgeA/n>=5&&edgeB<.65*edgeA&&delta/n>=12&&
      (candidate<ref*.65||correlation===null||correlation<.7);
    tiles.push({x,y,w:endX-x,h:endY-y,lost,meanRgbDelta:number(delta/n),rmsContrast:[number(ref),number(candidate)],
      edgeEnergy:[number(edgeA/n),number(edgeB/n)],correlation:correlation===null?null:number(correlation)});
  }
  check(tiles.some(t=>t.rmsContrast[0]>12)&&tiles.some(t=>t.rmsContrast[1]>12),
    "Blank or unmeasurable Arena frame.");
  const lost=tiles.filter(t=>t.lost);
  const coordinates=new Set(lost.map(t=>t.y*width+t.x));
  const adjacent=lost.some(t=>(t.x+stride<width&&coordinates.has(t.y*width+t.x+stride))||
    coordinates.has((t.y+stride)*width+t.x));
  return {pixels:width*height,changed,strong,translucent,meanRgbDelta:number(total/(width*height)),stride,
    lost:lost.length,adjacent,hold:adjacent||lost.length>=3,
    worst:tiles.sort((a,b)=>Number(b.lost)-Number(a.lost)||b.meanRgbDelta-a.meanRgbDelta).slice(0,8)};
}

async function decode({png,width,height}){
  const bytes=Uint8Array.from(atob(png),c=>c.charCodeAt(0));
  const bitmap=await createImageBitmap(new Blob([bytes],{type:"image/png"}));
  try{
    if(bitmap.width!==width||bitmap.height!==height)throw Error("Wrong image dimensions.");
    const canvas=new OffscreenCanvas(width,height);
    const ctx=canvas.getContext("2d",{colorSpace:"srgb",willReadFrequently:true});
    ctx.drawImage(bitmap,0,0);
    const {data}=ctx.getImageData(0,0,width,height);
    let raw="";
    for(let i=0;i<data.length;i+=16384)raw+=String.fromCharCode(...data.subarray(i,i+16384));
    return btoa(raw);
  }finally{bitmap.close();}
}

export function pairedStills(stills){
  check(Array.isArray(stills)&&stills.length===12,"Missing stills.");
  const middle=stills.some(s=>s?.phase==="exchange")?"exchange":"resolution";
  const phases=["opening",middle,"after"];
  const contact=stills.find(s=>s?.phase===middle)?.tick;
  check(Number.isSafeInteger(contact)&&contact>=1&&contact<=30,"Bad contact tick.");
  return widths.flatMap(width=>phases.map(phase=>{
    const pair=["WebGL","WebGPU"].map(backend=>{
      const s=stills.find(row=>row?.width===width&&row.backend===backend&&row.phase===phase);
      check(s?.height===width*9/16&&s.paired===true&&s.tick===(phase==="opening"?0:phase==="after"?contact+24:contact)&&
        s.path==="frwf2-"+backend+"-"+width+"-"+phase+"-tick-"+s.tick+".png"&&
        hex(s.authoritySha256)&&hex(s.sha256)&&Number.isSafeInteger(s.bytes)&&s.bytes>24&&s.bytes<=16*1024*1024,
        "Unbound or missing Arena still.");
      return s;
    });
    check(pair[0].tick===pair[1].tick&&pair[0].authoritySha256===pair[1].authoritySha256,
      "Still poses differ.");
    return pair;
  }));
}

export async function inspectAppearance(browser,dir,stills){
  const pairs=pairedStills(stills),observations=[];
  const context=await browser.newContext({offline:true,serviceWorkers:"block"});
  try{
    const page=await context.newPage();
    async function read(still){
      const bytes=await limited(join(dir,still.path),16*1024*1024,true);
      const {width,height}=still;
      check(bytes.length===still.bytes&&createHash("sha256").update(bytes).digest("hex")===still.sha256&&
        bytes.subarray(0,8).toString("hex")==="89504e470d0a1a0a"&&bytes.readUInt32BE(16)===width&&
        bytes.readUInt32BE(20)===height,"Still bytes changed.");
      const payload=await page.evaluate(decode,{png:bytes.toString("base64"),width,height});
      return Buffer.from(payload,"base64");
    }
    for(const [a,b] of pairs){
      const {width,height,phase,tick}=a;
      const pixels=comparePixels(await read(a),await read(b),width,height);
      observations.push({width,height,phase,tick,reference:a.sha256,candidate:b.sha256,...pixels});
    }
    return {method:"paired-screen-detail-v1",direction:"WebGL to WebGPU",review:"pending",
      holds:observations.filter(p=>p.hold).length,pairs:observations};
  }finally{await context.close();}
}
