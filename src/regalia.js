// src/regalia.js
import * as T from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {royalRole} from "./royal-card.js";

// Soft, close-fitting headbands. The relief is part of the fabric, so
// neither costume has a hard prop projecting above the landing surface.
export function fitCirclet(root,head,surface,gear,design){
  const role=royalRole(design);
  if(!role || !surface)return;
  const queen=role==="queen";
  const eye=surface.eyeCenter,cloth=[],gold=[];
  const bead=(parts,x,y,z,rx,ry,rz)=>{
    const gem=new T.SphereGeometry(1,12,8);
    gem.scale(rx,ry,rz).translate(x,y,z);
    parts.push(gem);
  };
  const rim=(h,r)=>new T.TorusGeometry(1,r,7,64).rotateX(Math.PI/2).scale(.095,.116,.116).translate(0,h,.041);
  cloth.push(rim(.049,.088));
  for(const h of [.038,.061])gold.push(rim(h,.032));
  for(let i=-5;i<=5;i++){
    const a=i*.26,x=Math.sin(a)*.095,z=Math.cos(a)*.118+.041;
    const rise=(1-Math.abs(i)/6)*(queen?.031:.022);
    for(let k=0;k<=4;k++)bead(gold,x,.061+rise*k/4,z,.009-.0011*k,.006,.0055);
    bead(cloth,x,.067+rise,z,.005,.005,.005);
    if(i%2===0)bead(gold,x*1.092,.049,z+.009,.004,.006,.005);
  }
  if(queen){
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12;
      bead(gold,Math.sin(a)*.097,.033,.041+Math.cos(a)*.118,.0032,.004,.0032);
    }
  }
  for(const [parts,trim] of [[cloth,false],[gold,true]]){
    const material=new T.MeshStandardMaterial({color:trim?design.trim:design.color,
      metalness:trim?.42:0,roughness:trim?.31:.63});
    const mesh=new T.Mesh(mergeGeometries(parts),material);
    for(const part of parts)part.dispose();
    mesh.name=role+(trim?" · embroidered crown":" · velvet circlet");
    mesh.receiveShadow=mesh.castShadow=true;
    mesh.position.copy(surface.mesh.localToWorld(new T.Vector3(0,eye.y,0)));
    mesh.scale.copy(surface.mesh.getWorldScale(new T.Vector3())).multiplyScalar(eye.y/1.72);
    root.add(mesh);
    head.attach(mesh);
    gear.push(mesh);
  }
}
export const royalKit=`
  if(frRegalia>.5){
    float y=panel.y, x=abs(panel.x);
    float top=smoothstep(.52,.55,y);
    float field=frKit*smoothstep(.275,.29,y)*(1.-smoothstep(.799,.837,y));
    float queen=step(1.5,frRegalia);
    float diagonal=abs(y-.695-panel.x*mix(.56,-.65,queen));
    float doubleLine=1.-smoothstep(.001,.0025,abs(diagonal-.026));
    float sash=(1.-smoothstep(.016,.021,diagonal))*.74;
    float stitch=sin(1463.*y)*sin(1396.*x);
    float seam=abs(x-.085-.012*cos(24.*y));
    float braid=1.-smoothstep(.001,.0035,abs(seam-.007));
    float points=abs(fract(x*43.)-.5);
    float chevron=abs(y-.531-.031*points);
    float waist=1.-smoothstep(.005,.007,chevron);
    vec3 velvet=frTeam*(.62+.52*top+.18*cos(114.*x)+.08*grain);
    vec3 piping=frTrim*(.94+.05*stitch);
    float crown=1.-smoothstep(.001,.002,abs(y-.654-.038*points));
    crown*=(1.-smoothstep(.036,.04,x))*smoothstep(.035,.066,panel.z);
    float gold=max(max(doubleLine,sash)*top,max(waist,max(crown,braid)));
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(velvet,piping,gold),field);
    skin*=1.-field;
    frTrimMask=mix(frTrimMask,gold,field);
  }
`;
