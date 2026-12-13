// src/arena-dress.js
import {targets} from "./wild-card.js";
import * as T from "three";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";
import {displayName} from "./creations.js";

const color=value=>"#"+value.toString(16).padStart(6,"0");
function canvasMap(width,height) {
  const sheet=document.createElement("canvas");
  sheet.width=width; sheet.height=height;
  const map=new T.CanvasTexture(sheet);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// Shared vinyl, seam, tensioner and cap geometry is folded into the stage
// batches. Keep the rope ends outside the moving span.
export function dressCorners(arena,v,steel,leather) {
  const crest=canvasMap(256,144),g=crest.image.getContext("2d");
  const tint=g.createLinearGradient(0,0,0,144);
  tint.addColorStop(0,"#08090d");tint.addColorStop(.18,color(v.color));
  tint.addColorStop(.82,color(v.color));tint.addColorStop(1,"#161418");
  g.fillStyle=tint;g.fillRect(0,0,256,144);
  for(let i=0;i<144;i+=3){g.fillStyle="#1115221f";g.fillRect(0,i,256,1);}
  g.lineWidth=2;g.strokeStyle="#f7dec2";g.setLineDash([4,4]);g.strokeRect(6,6,244,132);
  g.fillStyle="#f4e4cb";g.font="italic 1000 73px sans-serif";g.textAlign="center";
  g.fillText("FRWF",128,98,219);
  const badge=new T.MeshStandardMaterial({map:crest,roughness:.53});
  const trim=new T.MeshStandardMaterial({color:0x171921,roughness:.62});
  const piping=trim.clone();
  const metal=new T.MeshStandardMaterial({color:0xb5b4ae,metalness:.72,roughness:.29});
  for(const sx of [-1,1])for(const sz of [-1,1]) {
    const x=v.x*sx,z=v.z*sz,angle=Math.atan2(-sx,-sz);
    const face=(geometry,material,d,y)=> {
      const mesh=arena.mesh(geometry,material,x-sx*d,y,z-sz*d);
      mesh.rotation.y=angle;
      return mesh;
    };
    arena.bar([x,-.59,z],[x,1.51,z],.086,steel);
    for(const h of [.48,.9,1.33]) {
      arena.bar([x,h-.068,z],[x,h+.068,z],.108,metal);
      for(const [dx,dz] of [[-sx,0],[0,-sz]]) {
        arena.bar([x+dx*.117,h,z+dz*.117],[x+dx*.345,h,z+dz*.345],.04,trim);
        for(const o of [.245,.322])arena.bar([x+dx*o,h,z+dz*o],[x+dx*(o+.018),h,z+dz*(o+.018)],.044,metal);
      }
      face(new RoundedBoxGeometry(.399,.242,.19,3,.056),leather,.105,h);
      for(const line of [-1,1])face(new RoundedBoxGeometry(.387,.016,.186,2,.007),piping,.109,h+line*.085);
      face(new T.PlaneGeometry(.254,.143),badge,.174,h);
    }
    arena.bar([x,1.49,z],[x,1.527,z],.103,metal);
    arena.bar([x,1.527,z],[x,1.542,z],.071,trim);
  }
}

// All four strips share a single canvas upload. No per-frame text raster.
export function apronLights(arena,v) {
  const texture=canvasMap(1024,96),g=texture.image.getContext("2d");
  const led=new T.MeshBasicMaterial({map:texture,toneMapped:false});
  for(let i=0;i<4;i++) {
    const side=i%2,dir=i>=2?-1:1;
    const board=arena.mesh(new T.PlaneGeometry(2*(side?v.z:v.x)-.24,.465),led,
      side?(v.x+.008)*dir:0,-.437,side?0:(v.z+.008)*dir);
    board.rotation.y=i*Math.PI/2;
  }
  let previous;
  return (m,reduced)=>{
    const contact=m.events.findLast(e=>m.tick>=e.t && m.tick-e.t<55 &&
      (["throw","signature","break","dive-hit"].includes(e.type) || e.flight || e.flurry || e.wire || e.mountFinish || e.pressure===3));
    const a=m.players[0],b=m.players[1];
    if(!a || !b)return;
    const race=m.race && targets[m.options.contract];
    const center=contact?.label??(race?m.race.scores[0]+"  /  "+race.name+"  /  "+m.race.scores[1]:"FRWF   /   RINGFALL II");
    const step=contact && !reduced ? Math.floor((m.tick-contact.t)/6) : -1;
    const left=displayName(a),right=displayName(b);
    const line=[left,center,right,step,Math.ceil(a.hp),Math.ceil(b.hp)].join("|");
    if(previous===line)return;
    previous=line;
    g.fillStyle="#121316";g.fillRect(0,0,1024,96);
    g.fillStyle=color(v.color);g.fillRect(0,0,1024,4);
    g.fillStyle=color(v.accent);g.fillRect(512,0,512,4);
    for(let i=0;i<2;i++) {
      const w=Math.max(0,Math.min(1,(i?b:a).hp/100))*273;
      g.fillStyle=i?color(v.accent):color(v.color);
      g.fillRect(i?1002-w:22,75,w,7);
    }
    if(step>=0)for(let i=-1;i<=1;i+=2) {
      g.fillStyle="#f9c894";g.fillRect(507+i*(step+1)*55,0,10,6);
    }
    g.textAlign="center";g.fillStyle=contact?"#ffb571":"#f3e7ce";
    g.font="italic 900 44px sans-serif";g.fillText(center.toUpperCase(),512,63,395);
    g.font="800 32px sans-serif";g.fillStyle="#ffefe3";
    g.fillText(left.toUpperCase(),157,56,267);g.fillText(right.toUpperCase(),867,56,267);
    g.fillStyle="#05050744";for(let y=0;y<96;y+=4)g.fillRect(0,y,1024,1);
    texture.needsUpdate=true;
  };
}

// A scattered handful of spectators catch a lift on their phones. Keep
// the glints behind the rail, never over the action or the whole screen.
export function cameras(arena,v,halo) {
  const mat=new T.SpriteMaterial({map:halo,transparent:true,depthWrite:false,
    color:0xc1e4ff,blending:T.AdditiveBlending});
  const bulbs=Array.from({length:8},()=>{
    const light=new T.Sprite(mat);light.visible=false;
    arena.venue.add(light);return light;
  });
  return (m,reduced)=>{
    const event=!reduced && m.events.findLast(e=>m.tick>=e.t && m.tick-e.t<37 &&
      (e.type==="throw" || e.type==="signature" || e.flight || e.flurry || e.wire || e.mountFinish || e.type==="dive-hit"));
    bulbs.forEach((bulb,i)=>{
      const age=event?(m.tick-event.t-i*3)/14:-1;
      bulb.visible=age>=0 && age<1;
      if(!bulb.visible)return;
      const seed=(event.n*41+i*109+(m.options.seed??0))>>>0;
      const along=(seed%113)/56-1,side=seed%4,sign=side<2?-1:1;
      const offset=2.3+(seed%7)*.23;
      bulb.position.set(side%2?along*v.x:sign*(v.x+offset),.91+(seed%11)*.069,
        side%2?sign*(v.z+offset):along*v.z);
      bulb.scale.setScalar(.82*Math.sin(Math.PI*age)**2);
    });
  };
}
