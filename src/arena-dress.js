// src/arena-dress.js
import * as T from "three";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";
import {displayName} from "./creations.js";
import {arenaSignage,signageText} from "./arena-signage.js";
import {fitSignageLine} from "./signage-type.js";

const color=value=>"#"+value.toString(16).padStart(6,"0");
const compact=arena=>arena.quality==="performance" || arena.touchDisplay.matches;
function canvasMap(width,height) {
  const sheet=document.createElement("canvas");
  sheet.width=width; sheet.height=height;
  const map=new T.CanvasTexture(sheet);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// Cylinder U goes around the cable and V follows its length. Offset the
// overlap by one turn at the UV seam so the wrap forms a continuous helix.
export function ropeWrap(arena) {
  const tape=canvasMap(128,512),g=tape.image.getContext("2d");
  tape.wrapS=tape.wrapT=T.RepeatWrapping;
  tape.repeat.y=14;
  g.fillStyle="#f4f3f0";g.fillRect(0,0,128,512);
  g.transform(1,.25,0,1,0,-32);
  for(let i=0;i<=16;i++) {
    const y=i*32;
    g.fillStyle=i%3?"#ffffff0d":"#4334260a";
    g.fillRect(0,y,128,32);
    g.fillStyle="#24182146";g.fillRect(0,y,128,2.2);
    g.fillStyle="#ffffff";g.fillRect(0,y+2.2,128,2);
    g.fillStyle="#77685817";
    for(let k=8;k<32;k+=4)g.fillRect(0,y+k,128,1);
  }
  g.resetTransform();
  let seed=229;
  for(let i=0;i<1200;i++){
    seed=Math.imul(1664525,seed)+1013904223>>>0;
    g.fillStyle=i%5?"#51392e19":"#fff8";
    g.fillRect(seed&127,(seed>>>7)&511,1,(seed>>>16)%8+1);
  }
  return color=>new T.MeshStandardMaterial({
    color,map:tape,roughness:.45,bumpMap:compact(arena)?null:tape,bumpScale:.00065
  });
}

// The deck edge is pinned. Curl the cover down over the exposed frame and
// cinch it at the eyelets. The same stitched strip fits both span lengths.
function apronHem(arena,v) {
  const sheet=canvasMap(384,192),g=sheet.image.getContext("2d");
  sheet.wrapS=T.RepeatWrapping;
  const shade=g.createLinearGradient(0,0,0,192);
  for(const [k,c] of [[0,"#c5bca9"],[.21,"#a69d90"],[.42,"#817b70"],
    [.43,"#22222a"],[.67,"#393942"],[1,"#12141b"]])shade.addColorStop(k,c);
  g.fillStyle=shade;g.fillRect(0,0,384,192);
  g.fillStyle="#16142117";
  for(let y=2;y<192;y+=3)g.fillRect(0,y,384,1);
  for(const y of [34,75,176]){
    g.fillStyle="#0e111459";g.fillRect(0,y,384,3);
    g.fillStyle="#ddd4bd9e";
    for(let x=0;x<384;x+=8)g.fillRect(x,y,5,1.5);
  }
  for(const [r,c] of [[17,"#534d47"],[14,"#cbc5b9"],[11,"#716b60"],[8,"#19171a"]]){
    g.fillStyle=c;g.beginPath();g.arc(192,55,r,0,Math.PI*2);g.fill();
  }
  for(const [d,w,c] of [[3,9,"#060811a3"],[0,6,"#c6bfae"],[-1,2,"#eee7cd"]]){
    g.strokeStyle=c;g.lineWidth=w;g.beginPath();
    g.moveTo(0,148+d);g.lineTo(192,55+d);g.lineTo(384,148+d);g.stroke();
  }
  const cloth=new T.MeshStandardMaterial({map:sheet,roughness:.87});
  const section=[[0,0],[.011,-.003],[.02,-.012],[.024,-.026],
    [.023,-.075],[.017,-.091],[.015,-.18],[.01,-.203]];
  const steps=compact(arena)?2:4;
  for(let i=0;i<4;i++){
    const width=2*(i%2?v.z:v.x)-.13,offset=(i%2?v.x:v.z)*(i>=2?-1:1);
    const repeats=Math.round(width/.42),cols=steps*repeats;
    const edge=new T.PlaneGeometry(width,.203,cols,section.length-1);
    const {position,uv}=edge.attributes;
    section.forEach(([depth,y],row)=>{
      for(let j=0;j<=cols;j++) {
        const k=row*(cols+1)+j;
        const tuck=j%steps===steps/2 && row===4 ? .005 : 0;
        position.setY(k,y);position.setZ(k,depth-tuck);
        uv.setXY(k,j/steps,1+y/.203);
      }
    });
    edge.computeVertexNormals();
    arena.mesh(edge,cloth,i%2?offset:0,0,i%2?0:offset).rotation.y=i*Math.PI/2;
  }
}

// Shared vinyl, seam, tensioner and cap geometry is folded into the stage
// batches. Keep the rope ends outside the moving span.
export function dressCorners(arena,v,steel,leather) {
  apronHem(arena,v);
  const crest=canvasMap(256,144),g=crest.image.getContext("2d");
  const tint=g.createLinearGradient(0,0,0,144);
  tint.addColorStop(0,"#08090d");tint.addColorStop(.18,color(v.color));
  tint.addColorStop(.82,color(v.color));tint.addColorStop(1,"#161418");
  g.fillStyle=tint;g.fillRect(0,0,256,144);
  for(let i=0;i<144;i+=3){g.fillStyle="#1115221f";g.fillRect(0,i,256,1);}
  g.lineWidth=2;g.strokeStyle="#f7dec2";g.setLineDash([4,4]);g.strokeRect(6,6,244,132);
  g.fillStyle="#f4e4cb";g.font="italic 1000 73px sans-serif";g.textAlign="center";
  g.fillText("FRWF",128,88,219);
  g.font="bold 18px sans-serif";
  g.fillText("FRONT ROYAL  •  VA",128,117,208);
  const badge=new T.MeshStandardMaterial({map:crest,roughness:.53});
  const trim=new T.MeshStandardMaterial({color:0x171921,roughness:.62});
  const piping=trim.clone();
  const metal=new T.MeshStandardMaterial({color:0xb5b4ae,metalness:.72,roughness:.29});
  const segments=compact(arena)?2:3;
  for(const sx of [-1,1])for(const sz of [-1,1]) {
    const x=v.x*sx,z=v.z*sz,angle=Math.atan2(-sx,-sz);
    const face=(geometry,material,d,y)=> {
      const mesh=arena.mesh(geometry,material,x-sx*d,y,z-sz*d);
      mesh.rotation.y=angle;
      return mesh;
    };
    arena.bar([x,-.675,z],[x,1.51,z],.086,steel);
    arena.bar([x,-.675,z],[x,-.624,z],.133,trim);
    arena.bar([x,-.204,z],[x,-.146,z],.109,metal);
    arena.bar([x,.003,z],[x,.031,z],.106,trim);
    for(const h of [.48,.9,1.33]) {
      arena.bar([x,h-.068,z],[x,h+.068,z],.108,metal);
      for(const [dx,dz] of [[-sx,0],[0,-sz]]) {
        arena.bar([x+dx*.096,h,z+dz*.096],[x+dx*.345,h,z+dz*.345],.04,trim);
        for(const o of [.245,.322])arena.bar([x+dx*o,h,z+dz*o],[x+dx*(o+.018),h,z+dz*(o+.018)],.044,metal);
      }
      face(new RoundedBoxGeometry(.399,.242,.19,segments,.056),leather,.105,h);
      for(const line of [-1,1])face(new RoundedBoxGeometry(.387,.016,.186,segments-1,.007),piping,.109,h+line*.085);
      face(new T.PlaneGeometry(.254,.143),badge,.174,h);
    }
    arena.bar([x,1.49,z],[x,1.527,z],.103,metal);
    arena.bar([x,1.527,z],[x,1.542,z],.071,trim);
  }
}

// All four strips share a single canvas upload. The registered count and
// broadcast call agree with the house board; no frame-rate flashing raster.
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
  arena.apronPaints=0;
  arena.apronCue=null;
  return (m,reduced)=>{
    const a=m.players[0],b=m.players[1];
    if(!a || !b)return;
    const cue=arenaSignage(m),center=cue.short;
    // A four-player winner may not be on either fixed side nameplate. Name the
    // official result above WINNER, with any contract score below it.
    const final=cue.kind==="result";
    const caption=final?cue.title:cue.score||(cue.count!=null?"OFFICIAL COUNT":cue.priority?"LIVE FROM FRONT ROYAL":"FRONT ROYAL / VIRGINIA");
    const footer=final?cue.score:"";
    const left=signageText(displayName(a),40),right=signageText(displayName(b),40);
    const line=[left,center,right,caption,footer,Math.ceil(a.hp),Math.ceil(b.hp)].join("|");
    arena.apronCue={kind:cue.kind,title:cue.title,short:center,sub:caption,score:cue.score,slot:cue.slot,team:cue.team,count:cue.count,t:cue.t,event:cue.event?.n??null,priority:cue.priority};
    if(previous===line)return;
    previous=line;
    arena.apronPaints++;
    g.fillStyle="#10141b";g.fillRect(0,0,1024,96);
    g.fillStyle=color(v.color);g.fillRect(0,0,1024,4);
    g.fillStyle=color(v.accent);g.fillRect(512,0,512,4);
    for(let i=0;i<2;i++) {
      const w=Math.max(0,Math.min(1,(i?b:a).hp/100))*273;
      g.fillStyle=i?color(v.accent):color(v.color);
      g.fillRect(i?1002-w:22,79,w,6);
    }
    g.fillStyle="#56616d";g.fillRect(307,20,1,59);g.fillRect(716,20,1,59);
    g.fillStyle=cue.count!=null?"#ffe6a5":cue.kind==="miss"||cue.kind==="block"?"#bbd7e7":cue.priority?"#ffbd83":"#f3e7ce";
    const headline=fitSignageLine(g,center,512,62,383,{size:43,minSize:27,weight:"italic 900",align:"center"});
    g.fillStyle="#b8c0c8";
    const captionLine=fitSignageLine(g,caption,512,23,381,{size:15,minSize:12,weight:"800",align:"center"});
    const score=footer?fitSignageLine(g,footer,512,86,381,{size:13,minSize:11,weight:"800",align:"center"}):null;
    g.fillStyle="#ffefe3";
    const names=[fitSignageLine(g,left,157,54,268,{size:32,minSize:23,weight:"800",align:"center"}),
      fitSignageLine(g,right,867,54,268,{size:32,minSize:23,weight:"800",align:"center"})];
    g.fillStyle="#05050730";for(let y=0;y<96;y+=4)g.fillRect(0,y,1024,1);
    arena.apronLines={headline,names,caption:captionLine,score};
    texture.needsUpdate=true;
  };
}

// Felt pennants hang from the ends of the rear truss, above the last
// row. The hills and river forks are original line work on one atlas.
function valleyPennants(arena,v) {
  const map=canvasMap(768,512),g=map.image.getContext("2d");
  const felt=new T.MeshStandardMaterial({map,roughness:.96});
  const rod=new T.MeshStandardMaterial({color:0x51515a,metalness:.56,roughness:.45});
  const rear=-v.z-6,reach=rear+.26;
  for(const [i,region] of ["SHENANDOAH","WARREN"].entries()) {
    const side=i?1:-1,x=side*8.68;
    g.save();g.translate(i*384,0);
    g.fillStyle=i?"#732e2b":"#233857";g.fillRect(0,0,384,512);
    g.strokeStyle="#d8b175";g.lineWidth=6;g.strokeRect(17,19,350,476);
    g.setLineDash([4,4]);g.lineWidth=2;g.strokeRect(29,30,326,453);g.setLineDash([]);
    g.fillStyle="#d8b175";g.font="italic 900 47px sans-serif";g.textAlign="center";
    g.fillText("FRWF",192,92);
    g.lineWidth=9;g.beginPath();
    g.moveTo(60,208);g.lineTo(135,143);g.lineTo(167,166);
    g.lineTo(209,121);g.lineTo(315,208);
    g.moveTo(148,210);g.lineTo(206,159);g.lineTo(270,212);
    g.moveTo(106,192);g.quadraticCurveTo(249,233,138,256);
    g.moveTo(218,202);g.lineTo(181,229);g.stroke();
    g.fillStyle="#f1e0bd";g.font="900 59px sans-serif";
    g.fillText(region,192,326,293);
    g.font="bold 39px sans-serif";g.fillText(i?"C O U N T Y":"V A L L E Y",192,380,276);
    g.fillStyle="#d8b175";g.font="bold 24px sans-serif";g.fillText("V I R G I N I A",192,433);
    g.restore();
    arena.bar([side*7.4,5.18,rear],[side*7.59,5.18,reach],.046,rod);
    arena.bar([side*7.59,5.18,reach],[side*9.74,5.18,reach],.042,rod);
    const panel=new T.PlaneGeometry(1.88,2.5,compact(arena)?12:24,6);
    const {position,uv}=panel.attributes;
    for(let n=0;n<position.count;n++) {
      const u=uv.getX(n),fall=1-uv.getY(n);
      position.setZ(n,.032*Math.sin(u*21+side)*(.72+.42*fall)+.015*Math.sin(u*39+fall)*fall);
      position.setY(n,position.getY(n)+.34*Math.abs(2*u-1)*fall**4);
      uv.setX(n,(i+.004+.992*u)*.5);
    }
    panel.computeVertexNormals();
    arena.mesh(panel,felt,x,3.91,reach);
  }
}

// A scattered handful of spectators catch a lift on their phones. Keep
// the glints behind the rail, never over the action or the whole screen.
export function cameras(arena,v,halo) {
  if(v.ring)valleyPennants(arena,v);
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
