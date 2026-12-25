// src/fight-kit.js
import {CanvasTexture,SRGBColorSpace} from "three";

// Rear nameplates and a different embroidered chest badge for each kit.
// The two squares share a sampler. No decals float above the skinned mesh.
// Torso graphics are the game's graphic-tee moment: on the Cinematic tier
// the kit cloth is painted at double resolution so nameplates and badges
// stay legible at intro distance. Every other tier keeps the exact
// long-standing 1024x512 cloth and sampler.
let kitClothScale=1;
export function setKitClothScale(scale){kitClothScale=scale===2?2:1;}
export function kitClothSize(){return {width:1024*kitClothScale,height:512*kitClothScale,scale:kitClothScale};}
export function printKit(id,design,athlete,number) {
  if(typeof document==="undefined")return null;
  const cloth=document.createElement("canvas");
  cloth.width=1024*kitClothScale;cloth.height=512*kitClothScale;
  const g=cloth.getContext("2d");
  if(kitClothScale!==1)g.scale(kitClothScale,kitClothScale);
  const gold=design?.trim??athlete.palette.emissive;
  const name=(design?.name??athlete.name).replace(/“[^”]*”/g,"").trim().split(/\s+/).at(-1).toUpperCase();
  g.textAlign="center";
  g.fillStyle="#151922";g.strokeStyle=gold;
  g.lineWidth=15;
  g.beginPath();
  const corners=number%3===0?6:number%3===1?8:5;
  for(let i=0;i<corners;i++) {
    const a=2*Math.PI*i/corners;
    g.lineTo(256+198*Math.sin(a),247+209*Math.cos(a));
  }
  g.closePath();g.fill();g.stroke();
  g.setLineDash([5,7]);g.lineWidth=4;g.strokeStyle="#efe8db";g.stroke();g.setLineDash([]);
  g.fillStyle="#faf2dd";g.font="italic 1000 99px Arial Black,sans-serif";
  g.fillText("FRWF",256,261,339);
  g.fillStyle=gold;g.fillRect(152,281,208,10);
  g.font="bold 48px monospace";g.fillText("V A",256,349);
  g.font="bold 71px sans-serif";g.fillStyle="#faf3de";g.strokeStyle="#131722";
  g.lineWidth=14;g.lineJoin="round";
  g.strokeText(name,768,103,422);g.fillText(name,768,103,422);
  const stamp=String(number+1).padStart(2,"0");
  g.font="italic 1000 394px Arial Black,sans-serif";
  g.strokeStyle="#151821";g.lineWidth=38;g.strokeText(stamp,758,432,414);
  g.strokeStyle=gold;g.lineWidth=20;g.strokeText(stamp,758,432,414);
  g.fillStyle="#e7dfcc";g.fillText(stamp,758,432,414);
  g.globalCompositeOperation="destination-out";g.fillStyle="#0004";
  for(let i=0;i<512;i+=5)g.fillRect(0,i,1024,1);
  const map=new CanvasTexture(cloth);
  map.colorSpace=SRGBColorSpace;map.anisotropy=kitClothScale===2?8:4;
  map.name="FRWF "+id+" kit";
  return map;
}

export const embroidery=`
  float frInk=0.,frTrimMask=0.;
  if(frFirstBell>.5) {
  // Sew in the trim around the hips and outside leg, leaving the central
  // archival shirt print legible. The style is constant across one mesh.
  float frFront=step(0.,panel.z);
  float frTights=shell*smoothstep(.19,.24,panel.y)*(1.-smoothstep(.50,.535,panel.y));
  float frFlank=abs(panel.x)+.015*cos(24.*panel.y+.4*frLayout);
  float frSide=smoothstep(.066,.101,frFlank);
  float frAngle=(mod(frLayout,2.)<1.?panel.x:abs(panel.x))*(.23+.095*mod(frLayout,4.));
  float frBand=abs(panel.y-.414-frAngle);
  float frLadder=1.-smoothstep(.003,.006+teamAA,min(frBand,abs(frBand-.022)));
  float frFlash=1.-smoothstep(.003,.006+teamAA,abs(frFlank-.092));
  frTrimMask=frTights*max(frLadder,frFlash);
  vec3 frDeep=mix(vec3(.008,.011,.023),frTeam,.18+.24*frSide);
  diffuseColor.rgb=mix(diffuseColor.rgb,frDeep,frTights*(.43+.38*frSide));
  diffuseColor.rgb=mix(diffuseColor.rgb,frTrim,.78*frTrimMask);
  float frSash=abs(panel.y-.684-frAngle);
  float frEdge=1.-smoothstep(.006,.011+teamAA,abs(frSash-.039));
  float frShoulder=smoothstep(.103,.147,abs(panel.x));
  float frStripe=smoothstep(.5,.63,panel.y)*(1.-smoothstep(.76,.805,panel.y))*shell;
  diffuseColor.rgb=mix(diffuseColor.rgb,frTrim,.59*frShoulder*frStripe*frEdge);
  vec2 frBadge=vec2((panel.x-.048)/.072,(panel.y-.725)/.072)+.5;
  vec2 frNumber=vec2(-panel.x/.174,(panel.y-.684)/.196)+.5;
  vec2 frUV=mix(frNumber,frBadge,frFront);
  float frClip=1.-smoothstep(.466,.496,max(abs(frUV.x-.5),abs(frUV.y-.5)));
  vec2 frPrintUV=vec2((1.-frFront+clamp(frUV.x,.01,.99))*.5,clamp(frUV.y,.01,.99));
  vec4 frThread=texture2D(frPrint,frPrintUV);
  frInk=frThread.a*frClip*shell;
  diffuseColor.rgb=mix(diffuseColor.rgb,frThread.rgb*(.87+.12*grain),frInk*.93);
  }
`;
