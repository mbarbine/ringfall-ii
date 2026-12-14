// src/band-shirts.js
import {CanvasTexture,SRGBColorSpace} from "three";

// Original Shenandoah show merch. A single shared atlas replaces separate
// textures and draw calls for every distressed screen print in the stands.
export function tourShirts(){
  if(typeof document==="undefined")return null;
  const sheet=document.createElement("canvas");
  sheet.width=1024;sheet.height=512;
  const g=sheet.getContext("2d");
  const acts=[
    ["NIGHT", "FERRY", "#ed6744", "RIVER TOUR  •  26"],
    ["CAVE", "CHOIR", "#95d3c2", "SKYLINE SESSIONS"],
    ["HELLTOWN", "HI-FI", "#ffbc38", "FRONT ROYAL, VA"],
    ["BLUE", "RIDGE", "#79a7ee", "HIGH COUNTRY LIVE"],
    ["FAULT", "LINE", "#ed5468", "ALL AGES  •  2026"],
    ["CEDAR", "RUN", "#7abb85", "VALLEY JAM"],
    ["SIGNAL", "340", "#f1a891", "MIDNIGHT RADIO"],
    ["SOUTH", "FORK", "#d687e6", "THE TWO RIVERS TOUR"]
  ];
  const paper="#ffecc6",ink="#16191f";
  let state=6117;
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  function word(text,y,size,style,color){
    g.font=style+" "+size+"px "+(style==="bold"?"Georgia,serif":"Arial,sans-serif");
    g.textAlign="center";g.fillStyle=color;g.fillText(text,0,y,221);
  }
  function path(points,color,width=0){
    g.beginPath();
    for(const [x,y] of points)g.lineTo(x,y);
    if(width){g.strokeStyle=color;g.lineWidth=width;g.stroke();}
    else{g.closePath();g.fillStyle=color;g.fill();}
  }
  for(const [i,[top,bottom,spot,tour]] of acts.entries()){
    g.save();
    g.translate((i%4)*256+128,(i>>2)*256+128);
    g.beginPath();g.rect(-116,-118,232,236);g.clip();
    if(i%2===0)g.transform(1,-.057,0,1,0,0);
    const style=i%2?"bold":"italic 900";
    word(top,-52,59,style,paper);
    g.beginPath();g.arc(0,-4,46,0,2*Math.PI);g.fillStyle=spot;g.fill();
    switch(i){
      case 0:
        for(let k=0;k<5;k++)path([[-96+k*8,3+k*7],[90-k*9,3+k*7]],k%2?ink:paper,3);
        path([[-45,0],[-12,-25],[30,-25],[54,0]],ink);
        path([[-33,-4],[-9,-19],[29,-19],[40,-4]],paper);
        break;
      case 1:
        for(let k=-4;k<5;k++)path([[k*19-10,-31],[k*19,13+17*Math.cos(k*5)],[k*19+8,-32]],k%2?ink:paper);
        break;
      case 2:
        for(let k=1;k<=5;k++){
          g.beginPath();g.arc(0,-5,k*7,0,Math.PI*2);g.strokeStyle=k===1?paper:ink;g.lineWidth=k===1?8:3;g.stroke();
          for(const s of [-1,1])path([[s*(44+6*k),-32+5*k],[s*(56+6*k),-4],[s*(44+6*k),27-5*k]],paper,4);
        }
        break;
      case 3: case 5:
        path([[-103,32],[-59,-21],[-40,-6],[-12,-39],[15,-16],[30,-31],[99,32]],ink);
        path([[-60,4],[-12,-39],[5,-23],[-10,-27],[-18,-15],[-22,-21]],paper);
        if(i===5)for(let k=-4;k<=4;k++)path([[k*20-10,36],[k*20,k%2?-4:6],[k*20+10,36]],spot);
        break;
      case 4:
        for(const s of [-1,1])path([[s*102,-9],[s*57,-15],[s*45,1],[s*14,-1]],paper,6);
        path([[15,-49],[-28,4],[-3,3],[-17,41],[28,-11],[3,-9]],ink);
        break;
      case 6:
        for(let k=-12;k<=12;k++){
          const a=6+random()*33;
          path([[k*8,-a],[k*8,a]],Math.abs(k)<6?ink:paper,5);
        }
        break;
      case 7:
        for(let k=-2;k<=2;k++)for(const side of [-1,1]){
          g.beginPath();g.moveTo(6*k,38);g.bezierCurveTo(-26+6*k,-14,side*73+6*k,11,side*56+6*k,-37);
          g.strokeStyle=k%2?paper:ink;g.lineWidth=5;g.stroke();
        }
    }
    word(bottom,82,53,style,i%2?paper:spot);
    word(tour,104,15,"900",paper);
    g.globalCompositeOperation="destination-out";
    for(let k=0;k<830;k++)g.fillRect(random()*232-116,random()*236-118,1+random()*3,random()*2);
    g.restore();
  }
  const atlas=new CanvasTexture(sheet);
  atlas.colorSpace=SRGBColorSpace;
  atlas.anisotropy=2;
  return atlas;
}

// Tile rows count from the top of the drawing surface. The shirt projection
// stays in bind space, so a logo never drifts across the body during a clap.
export const tourPrint=`
  if(variant<.67 && h>.561 && h<.793 && w<.111 && fanCloth.z>.012) {
    float teeIndex=min(7.,floor(variant*8./.67));
    vec2 uvShirt=clamp(vec2(.5+fanCloth.x*4.94,.5+(.68-h)*4.67),.013,.987);
    vec2 uvBand=(vec2(mod(teeIndex,4.),floor(teeIndex/4.))+uvShirt)*vec2(.25,.5);
    vec4 transfer=texture2D(fanMerch,vec2(uvBand.x,1.-uvBand.y));
    diffuseColor.rgb=mix(diffuseColor.rgb,transfer.rgb*(.73+fold),transfer.a*smoothstep(.012,.036,fanCloth.z));
  }`;
