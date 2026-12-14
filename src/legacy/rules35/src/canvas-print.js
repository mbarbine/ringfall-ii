// src/canvas-print.js
import { CanvasTexture, SRGBColorSpace } from "three";

// Print in the deck's metric space. Each ink stroke rides the same bending
// modes as the cloth, including the perimeter and the stamped corner marks.
export function federationPrint(venue,compact) {
  const c=document.createElement("canvas");
  const d=compact?1024:2048;
  c.width=d;c.height=Math.round(d*venue.z/venue.x);
  const g=c.getContext("2d"),w=venue.x,h=venue.z;
  const dark="#322e2e",team="#"+venue.color.toString(16).padStart(6,"0");
  const radius=Math.min(1.78,Math.min(w,h)*.54);
  g.translate(c.width/2,c.height/2);
  g.scale(c.width/(2*w),c.height/(2*h));
  g.textAlign="center";
  const trace=(color,width,coords)=>{
    g.beginPath();
    coords.forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z));
    g.lineWidth=width;g.strokeStyle=color;g.stroke();
  };
  g.globalAlpha=.52;
  for(const inset of [.19,.235,.344]) {
    g.lineWidth=inset===.235?.028:.008;
    g.strokeStyle=inset===.235?team:dark;
    g.strokeRect(inset-w,inset-h,2*(w-inset),2*(h-inset));
  }
  for(const sign of [-1,1]) {
    g.save();
    if(sign<0)g.rotate(Math.PI);
    g.fillStyle=dark;
    // Draw typography at atlas scale for browsers that clamp tiny fonts.
    g.save();g.translate(0,h-.48);g.scale(.001,.001);
    g.font="900 118px sans-serif";
    g.fillText("F R O N T   R O Y A L    /    V I R G I N I A",0,0,3500);
    g.restore();
    for(const side of [-1,1]) {
      const x=(w-.36)*side,z=h-.36;
      g.fillStyle=sign*side>0?team:dark;
      g.beginPath();g.moveTo(x,z);g.lineTo(x-side*1.32,z);g.lineTo(x,z-1.32);g.fill();
      for(let n=0;n<3;n++) {
        const edge=1.41+n*.09;
        trace(g.fillStyle,.038,[[x-side*edge,z],[x,z-edge]]);
      }
    }
    g.restore();
  }
  g.save();
  g.scale(radius/1000,radius/1000);
  for(const [r,t,color] of [[995,7,dark],[967,18,team],[918,5,dark],[719,7,dark]]) {
    g.beginPath();g.arc(0,0,r,0,Math.PI*2);
    g.lineWidth=t;g.strokeStyle=color;g.stroke();
  }
  const type=(word,sign)=>{
    const step=2.31/(word.length-1);
    g.font="900 129px sans-serif";g.fillStyle=dark;
    for(let i=0;i<word.length;i++) {
      g.save();g.rotate(sign*(i*step-1.155));
      g.fillText(word[i],0,sign>0?-776:866,113);
      g.restore();
    }
  };
  type("FRONT ROYAL",1);
  type("WRESTLING",-1);
  g.fillStyle=team;
  for(const s of [-1,1]) {
    g.save();g.translate(s*814,0);g.rotate(Math.PI/4);g.fillRect(-50,-50,100,100);g.restore();
  }
  trace(dark,27,[[-530,-249],[-266,-455],[-121,-365],[27,-507],[389,-275],[488,-349],[556,-269]]);
  trace(team,18,[[-308,-239],[-82,-320],[20,-405],[244,-250]]);
  g.font="italic 1000 431px Arial Black,sans-serif";
  g.fillStyle=dark;g.fillText("FRWF",0,121,1390);
  trace(team,22,[[-553,182],[544,182]]);
  g.font="900 132px sans-serif";g.fillText("RINGFALL",0,332,883);
  g.fillStyle=team;
  for(const s of [-1,1])g.fillRect(s*63-39,388,78,183);
  g.restore();
  // Uneven flaking at foot level. This is a single upload on venue change.
  g.globalCompositeOperation="destination-out";
  g.fillStyle="#000";
  for(let i=1;i<3600;i++) {
    const noise=k=>Math.abs(Math.sin(i*143.63+k*32.71)*64513.32)%1;
    const x=(noise(0)*2-1)*w,z=(noise(1)*2-1)*h;
    g.globalAlpha=.13+.7*noise(3);
    g.fillRect(x,z,.008+noise(2)*.07,.005+.018*noise(4));
  }
  const ink=new CanvasTexture(c);
  ink.colorSpace=SRGBColorSpace;ink.anisotropy=4;
  return ink;
}
