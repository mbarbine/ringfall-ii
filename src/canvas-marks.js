// src/canvas-marks.js
import {studio} from "./ultra.js";
import * as T from "three";
import { deckHeight } from "./deck.js";

// Each tile has a different centre of mass, edge, spray cone and absorption
// pattern. The whole card shares a single canvas texture and draw call.
const capacity=96,tiles=12, stride=224;
function makeAtlas() {
  const c=document.createElement("canvas");
  c.width=stride*4;c.height=stride*3;
  const g=c.getContext("2d");
  let seed=4891;
  const draw=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const dot=(x,y,rx,ry,theta,colour)=>{
    g.fillStyle=colour;
    g.beginPath();g.ellipse(x,y,rx,ry,theta,0,Math.PI*2);g.fill();
  };
  for(let i=0;i<tiles;i++) {
    g.save();
    g.translate((i%4)*stride,Math.floor(i/4)*stride);
    g.beginPath();g.rect(4,4,stride-8,stride-8);g.clip();
    const width=11+draw()*24, origin=135+draw()*27;
    const bend=draw()*.64-.32, cone=.18+.56*draw();
    // Separate broken lines of cast-off from the heavier central splash.
    for(let line=0;line<8+i%5;line++) {
      const angle=bend+(draw()-.5)*2*cone;
      const distance=42+draw()*110;
      const base=(draw()-.5)*width;
      for(let j=0;j<6;j++) {
        const u=draw(),r=(.42+draw()*2.8)*(1.13-.62*u);
        const x=112+base+distance*u*Math.sin(angle)+(draw()-.5)*7;
        const y=origin-distance*u*Math.cos(angle)+(draw()-.5)*9;
        dot(x,y,r,r*(1+draw()*2.5),angle,j%2?"#8a0811d4":"#b40e19bd");
      }
    }
    for(let j=0;j<147;j++) {
      const a=draw()*Math.PI*2, d=draw()**1.35;
      const x=112+width*d*Math.cos(a),y=origin+26*d*Math.sin(a);
      const r=(1+draw()*6.3)*(1.08-.64*d);
      dot(x,y,r,r*(.9+draw()),a,j%4?"#890d16d9":"#640814eb");
      if(j%4===0)dot(x,y,r*2.6,r*.44,a,"#730811a8");
      if(j%2===0)dot(112+(x-112)*2.7,origin+(y-origin)*2,r*.59,r*.32,a,"#940713cf");
    }
    // Small droplets wick into the weave beyond the central pool.
    for(let j=0;j<80;j++){
      const a=draw()*6.283,r=11+draw()*83;
      const x=112+Math.cos(a)*r,y=origin+Math.sin(a)*r-31;
      dot(x,y,.52+draw()*1.5,.71+draw()*2.1,a,j%2?"#87091abb":"#ab0515e0");
    }
    // Fibres break up the pool even when the lens is almost on the deck.
    g.globalCompositeOperation="destination-out";
    for(let j=0;j<410;j++)
      dot(112+(draw()-.5)*width*2.7,origin+(draw()-.5)*80,draw()*2+.15,.43,.1,"#0005");
    g.restore();
  }
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

export function canvasMarks(group) {
  const map=makeAtlas();
  const geo=new T.BufferGeometry();
  const make=size=>new T.BufferAttribute(new Float32Array(capacity*4*size),size).setUsage(T.DynamicDrawUsage);
  const position=make(3),uv=make(2),color=make(3),index=[];
  for(let n=0;n<capacity*4;n+=4)index.push(n,n+1,n+2,n+2,n+1,n+3);
  geo.setIndex(index);
  geo.setAttribute("position",position);geo.setAttribute("color",color);geo.setAttribute("uv",uv);
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({
    map,vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,
    side:T.FrontSide,polygonOffsetFactor:-2
  }));
  mesh.frustumCulled=false;mesh.visible=false;
  group.add(mesh);
  const tint=new T.Color(),dry=new T.Color(0x786262);
  return {
    draw(m,enabled,v,q) {
      let n=0;
      if(enabled && studio.stains>0 && studio.bleed>0)for(const spot of m.spots??[]) {
        if(n>=capacity)break;
        const age=m.tick-spot.t-(spot.delay??29);
        if(age<0)continue;
        const seed=Math.abs(Math.sin(spot.t*19.387+spot.angle*31.6));
        // The wet core lands first, then satellite flecks and a smaller
        // transfer smear. Rebuild from ticks so reverse seeking erases them.
        const volume=studio.bleed*spot.load;
        const layers=volume>1.2?3:volume>.65?2:1;
        for(let layer=0;layer<layers && n<capacity;layer++){
        if(age<layer*4)continue;
        const tile=(Math.min(tiles-1,Math.floor(tiles*seed))+layer*5)%tiles;
        const mounted=spot.delay===12;
        const pool=1+.18*(1-Math.exp(-age/49))*Math.min(1,volume);
        const size=studio.stains*(layer?.37:.94)*pool*(mounted?.66:1)*
          (.44+(m.version>=38?.98:.69)*Math.min(1.28,spot.load))*(.42+.58*(1-Math.exp(-(age-layer*4+1)/3.7)));
        const angle=spot.angle+.22*Math.cos(spot.t)+(layer===1?.94:layer===2?-1.27:0);
        const sx=Math.sin(angle),sz=Math.cos(angle);
        tint.set(0xffffff).lerp(dry,1-Math.exp(-age/520));
        for(let i=0;i<4;i++) {
          const u=i%2,w=i>>1,k=4*n+i;
          const across=(.5-u)*size*(.63+.31*Math.sin(spot.t));
          const along=(w-.34+(layer?.66:0))*size;
          let x=spot.x+along*sx+across*sz,z=spot.z+along*sz-across*sx;
          if(v?.ring && !spot.outside) {
            x=Math.min(v.x,Math.max(-v.x,x));z=Math.min(v.z,Math.max(-v.z,z));
          }
          const y=spot.outside?-.67:q?deckHeight(v,q,x,z):0;
          position.setXYZ(k,x,y+.008,z);
          uv.setXY(k,(tile%4+.022+u*.956)/4,1-(Math.floor(tile/4)+.978-w*.956)/3);
          color.setXYZ(k,tint.r,tint.g,tint.b);
        }
        n++;
        }
      }
      mesh.visible=n>0;
      geo.setDrawRange(0,n*6);
      if(n)position.needsUpdate=uv.needsUpdate=color.needsUpdate=true;
    },
    release(){mesh.material.dispose();geo.dispose();map.dispose();}
  };
}

// Push light fragments away from a resting torso. Use the final heel
// and shoulder positions to avoid drifting through the recovering body.
const along=new T.Vector3(),nearest=new T.Vector3(),delta=new T.Vector3();
export function clearDebris(point,actors,players,radius) {
  for (const f of players) {
    const a=actors[f.slot];
    if(!a || !["down","grounded","covered","out","peel"].includes(f.mode)) continue;
    a.bones.pelvis.getWorldPosition(nearest);
    a.bones.head.getWorldPosition(along).sub(nearest);
    const k=delta.subVectors(point,nearest).dot(along)/Math.max(.01,along.lengthSq());
    nearest.addScaledVector(along,Math.max(-.89,Math.min(1,k)));
    if(Math.abs(nearest.y-point.y)>.38)continue;
    delta.subVectors(point,nearest);delta.y=0;
    const d=delta.length();
    if (d<radius) {
      if(d<.001) delta.set(1,0,0);
      point.addScaledVector(delta.normalize(),radius-d);
    }
  }
}
