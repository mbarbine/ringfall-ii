// src/canvas-print.js
import { CanvasTexture, SRGBColorSpace } from "three";

// Long creases start at the same eyelets as the vertical apron hem.
// A soft dark line paired with a narrower highlight suggests the raised
// edge of the cloth without lifting boots above the simulated deck.
function edgeWear(g,w,h,random) {
  for(let side=0;side<4;side++){
    const half=side%2?h:w,depth=side%2?w:h;
    g.save();
    g.rotate(side*Math.PI/2);g.translate(0,-depth);
    const shade=g.createLinearGradient(0,0,0,.48);
    shade.addColorStop(0,"#271e199e");shade.addColorStop(.09,"#43352d48");
    shade.addColorStop(1,"#3a2c2300");
    g.fillStyle=shade;g.fillRect(-half,0,half*2,.48);
    g.lineWidth=.006;g.strokeStyle="#3c3532a9";
    g.setLineDash([.026,.013]);
    for(const y of [.073,.093]){
      g.beginPath();g.moveTo(.1-half,y);g.lineTo(half-.1,y);g.stroke();
    }
    g.setLineDash([]);
    const width=half*2-.13,count=Math.round(width/.42);
    for(let i=0;i<count;i++){
      const x=width*((i+.5)/count-.5);
      for(let k=-1;k<=1;k++){
        const dx=.21*k+.15*(random()-.5),len=.18+.52*random();
        for(const [offset,tint] of [[0,"#4137344a"],[.012,"#fff8e158"]]){
          g.fillStyle=tint;
          g.beginPath();g.moveTo(x+offset,0);
          g.quadraticCurveTo(x+offset+dx*.62,len*.32,x+offset+dx,len);
          g.quadraticCurveTo(x+offset+dx*.62+.014,len*.29,x+offset+.026,0);
          g.fill();
        }
      }
    }
    g.restore();
  }
}

// Abrasion follows short pivot arcs and drags, with fewer marks out by
// the corners. Keep these old rubber traces independent of live stains.
function bootWear(g,w,h,random) {
  g.save();g.lineCap="round";
  for(let i=0;i<115;i++){
    const angle=random()*2*Math.PI,r=Math.sqrt(random())*.87;
    g.save();g.translate(w*r*Math.cos(angle),h*r*Math.sin(angle));
    g.rotate(random()*Math.PI*2);
    const bend=.04+random()*.17,len=.055+random()*.23;
    g.globalAlpha=.075+.16*random();
    g.strokeStyle=i%4?"#3b312b":"#fff3d2";
    for(let n=0;n<8;n++){
      const y=(random()-.5)*.051;
      g.lineWidth=.003+random()*.01;
      g.beginPath();g.moveTo(random()*.036,y);
      g.quadraticCurveTo(len*.46,y,len+random()*.022,y+bend);
      g.stroke();
    }
    g.restore();
  }
  g.restore();
}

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
  let seed=venue.color;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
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
    const x=(random()*2-1)*w,z=(random()*2-1)*h;
    g.globalAlpha=.13+.7*random();
    g.fillRect(x,z,.008+random()*.07,.005+.018*random());
  }
  g.globalCompositeOperation="source-over";
  g.globalAlpha=1;
  edgeWear(g,w,h,random);
  bootWear(g,w,h,random);
  const ink=new CanvasTexture(c);
  ink.colorSpace=SRGBColorSpace;ink.anisotropy=4;
  return ink;
}
