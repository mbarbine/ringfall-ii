// src/section-mesh.js
import * as T from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";

// One draw per loose section. All dimensions are shared with pickup and
// flight. The rear crossbar runs through the two authored palm anchors.
export function sectionMesh(spec){
  const {family,rx,rz,height:h,profile:{grip}}=spec;
  const parts=[],steel=0x909aa5,rubber=0x17191d,oak=0x94643b,edge=0xd4d8df;
  function add(g,color,x,y,z){
    const c=new T.Color(color),n=g.attributes.position.count;
    const colors=new T.BufferAttribute(new Float32Array(n*3),3);
    for(let i=0;i<n;i++)colors.setXYZ(i,c.r,c.g,c.b);
    g.setAttribute("color",colors);
    parts.push(g.translate(x,y,z));
  }
  const box=(color,x,y,z,w,t,d)=>add(new T.BoxGeometry(w,t,d),color,x,y,z);
  const disc=(color,x,y,z,r)=>add(new T.CylinderGeometry(r,r,.018,24).rotateX(Math.PI/2),color,x,y,z);
  const sides=[-1,1];
  switch(family){
    case "ladder":
      for(const s of sides){
        box(steel,s*(rx-.028),h/2,0,.052,h,.11);
        for(const y of [.04,h-.04])box(rubber,s*(rx-.028),y,0,.06,.08,.13);
        disc(0xf8ae32,s*(rx-.028),h*.76,.065,.034);
      }
      for(let i=0;i<5;i++)box(edge,0,.13+i*.239,0,rx*2-.07,.041,.087);
      break;
    case "pallet":
      for(const s of sides)box(oak,s*.206,h/2,-.02,.08,h,.062);
      for(let i=0;i<7;i++){
        box(i%2?0xc8945d:0xab7545,0,.061+i*.131,.04,2*rx,.11,.046);
        for(const s of sides)disc(0x574733,s*.206,.061+i*.131,.066,.009);
      }
      break;
    case "rail":
      for(let i=-3;i<=3;i++)box(steel,i*.09,h/2,0,.021,h-.04,.03);
      for(const y of [.027,h-.027])box(edge,0,y,0,2*rx,.054,.06);
      box(0xeaa329,0,h*.63,0,2*rx,.104,.049);
      for(let i=-3;i<=3;i++)box(rubber,i*.09,h*.63,.026,.048,.103,.005);
      break;
    case "door":
      box(oak,0,h/2,0,2*rx,h,.05);
      for(const s of sides){
        box(0x64402c,s*(rx-.028),h/2,.032,.055,h,.02);
        box(0x64402c,0,h/2+s*(h/2-.03),.032,2*rx,.06,.02);
        box(steel,-rx+.027,h/2+s*.31,-.03,.045,.09,.025);
      }
      disc(0xd8ae5a,rx-.094,.47,.051,.039);
      break;
    case "steps":
      for(let i=0;i<2;i++){
        const y=h*(1-i*.5),z=(i-.5)*rz;
        box(0x495058,0,y/2,z,2*rx,y,rz);
        box(steel,0,y-.013,z,2*rx,.026,rz);
        for(let j=-2;j<=2;j++)box(rubber,0,y,z+j*.039,2*rx-.045,.007,.014);
      }
      break;
    case "speaker":
      box(rubber,0,h/2,0,2*rx,h,2*rz-.06);
      for(const [y,r] of [[.23,.185],[.54,.083]]){
        disc(0x565e66,0,y,rz-.027,r);
        disc(0x24272b,0,y,rz-.014,r*.87);
        disc(0x3b424a,0,y,rz,r*.39);
      }
      for(const x of [-.21,.21])box(steel,x,h/2,rz-.025,.014,h,.02);
      break;
    case "case":
      box(0x273c53,0,h/2,0,2*rx,h,2*rz-.065);
      for(const y of [.023,h-.023,h*.71])box(steel,0,y,0,2*rx,.037,2*rz-.05);
      for(const s of sides){
        box(edge,s*(rx-.022),h/2,rz-.025,.04,h,.031);
        box(rubber,s*.165,h*.71,rz-.017,.073,.119,.02);
        box(steel,s*.165,h*.71,rz,.044,.085,.016);
      }
  }
  for(const s of sides)box(steel,s*.19,grip,-rz/2,.028,.042,rz);
  box(rubber,0,grip,-rz,.42,.042,.044);
  const geometry=mergeGeometries(parts);
  for(const g of parts)g.dispose();
  const model=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,metalness:.31,roughness:.62}));
  model.castShadow=model.receiveShadow=true;
  geometry.computeBoundingBox();
  model.userData.supportBounds=geometry.boundingBox;
  return model;
}
