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
  // Measurements in each bind mesh, from front hairline to occiput.
  // Use the hair envelope for the Queen and a close taper on the King's skull.
  const [rx,rz,z0,lo,hi]=queen?[.083,.101,.042,.030,.044]:[.086,.12,.059,.042,.060];
  const at=(a,h,r=0)=>{
    const taper=Math.max(0,h-hi)*(queen?.33:.28);
    return [Math.sin(a)*(rx+r-taper),h,z0+Math.cos(a)*(rz+r-taper)];
  };
  const band=(parts,low,high,r)=>{
    const columns=128,verts=[],index=[];
    for(let k=0;k<=columns;k++){
      const a=(k/columns-.5)*Math.PI*2,peak=Math.max(0,1-Math.abs(a)/1.65);
      const petals=(.5+.5*Math.cos(a*18))**1.5;
      const tip=(queen?.031:.019)*peak*(.46+.54*petals);
      const y=f=>lo+(hi-lo)*f+tip*Math.max(0,f);
      verts.push(...at(a,y(low),r),...at(a,y(high),r));
      if(k){
        const v=k*2;
        index.push(v-2,v,v-1,v-1,v,v+1);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(verts,3));
    g.setIndex(index);g.computeVertexNormals();
    parts.push(g);
  };
  band(cloth,0,1,0);
  band(gold,-.13,.11,.0008);
  band(gold,.81,1,.001);
  band(gold,.22,.26,.001);
  for(let i=-5;i<=5;i++){
    const a=i*Math.PI/9;
    const h=lo+.54*(hi-lo+(queen?.031:.019)*Math.max(0,1-Math.abs(a)/1.65));
    const size=i===0?1.36:1;
    const cut=new T.OctahedronGeometry(1);
    cut.scale(.0058*size,.008*size,.0035).rotateY(a).translate(...at(a,h,.002));
    gold.push(cut);
    bead(cloth,...at(a,h,.004),.0032*size,.0052*size,.003);
    for(const dir of [-1,1])bead(gold,...at(a+dir*.094,lo+.008,.001),.0018,.0018,.0018);
  }
  for(const [parts,trim] of [[cloth,false],[gold,true]]){
    const material=new T.MeshStandardMaterial({color:trim?design.trim:design.color,
      metalness:trim?.42:0,roughness:trim?.31:.63});
    const mesh=new T.Mesh(mergeGeometries(parts.map(g=>{
      g.deleteAttribute("uv");
      if(g.index)return g;
      g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
      return g;
    })),material);
    material.side=T.DoubleSide;
    for(const part of parts)part.dispose();
    mesh.name=role+(trim?" · embroidered crown":" · velvet circlet");
    mesh.receiveShadow=mesh.castShadow=true;
    mesh.position.copy(surface.mesh.localToWorld(new T.Vector3(0,eye.y,0)));
    mesh.scale.copy(surface.mesh.getWorldScale(new T.Vector3()));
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
