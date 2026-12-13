// src/gallery.js
import * as T from "three";
import anchors from "./data/crowd-anchors.json" with {type:"json"};
import {fanGesture,attachCrowdDeformation} from "./heritage/fan-gestures.js";

const dummy=new T.Object3D(), gesture={};
function elbow({shoulder,elbow,hand}) {
  const upper=new T.Vector3(...shoulder),joint=new T.Vector3(...elbow);
  const axis=upper.clone().sub(joint).cross(new T.Vector3(...hand).sub(joint)).normalize();
  return {shoulder:upper,elbow:joint,axis};
}

// One draw per body variant. Handheld signs stay on fully rigged people.
// Wider sections sit on their own stepped platform outside the play area.
export function buildGallery(group,scene,v,id) {
  const seats=[],batches=[];
  const platform=new T.BoxGeometry(), timber=id==="yard" || id==="turkey_dome";
  const base=new T.MeshStandardMaterial({color:timber?0x734939:0x20232c,roughness:.82});
  const trim=new T.MeshBasicMaterial({color:v.color});
  function slab(x,y,z,w,h,d,material) {
    const mesh=new T.Mesh(platform,material);
    mesh.scale.set(w,h,d);mesh.position.set(x,y,z);
    group.add(mesh);
  }
  const rows=v.ring?3:id==="yard"?1:2;
  for(let row=0;row<rows;row++)for(const sign of [-1,1]) {
    const x=sign*(v.x+3.22+row*.79),level=-.36+.41*row;
    const depth=v.z*2+3;
    slab(x,(level-.69)/2,0,.84,.69+level,depth,base);
    slab(x-sign*.42,level-.09,0,.045,.053,depth,trim);
    const count=Math.floor(depth/.76);
    for(let j=0;j<count;j++)seats.push({x,z:(j-(count-1)*.5)*.76+.15*(row%2),
      level,yaw:-sign*1.57,row});
  }
  // Close the rear riser and fill its openings. The LED skirt masks
  // the undersides of the bleachers at eye height and lights the aisle.
  const rear=-v.z-4.5;
  slab(0,-.213,rear+1.78,13.16,.96,.14,base);
  slab(0,.25,rear+1.85,13.2,.055,.044,trim);
  for(let i=0;i<9;i++) {
    if(i!==0 && i!==4 && i!==8)
      seats.push({x:(i-4)*1.39+.21,z:rear+.46,level:-.08,yaw:0,row:0});
    seats.push({x:(i-4)*1.39-.57,z:rear+.88,level:-.27,yaw:0,row:0});
  }
  if(id!=="yard") {
    slab(0,-.21,rear-.35,12.97,.98,.71,base);
    for(let i=0;i<16;i++)
      seats.push({x:(i-7.5)*.772,z:rear-.38,level:.28,yaw:-.035*(i-7.5),row:1});
  }
  // Fill the open rear wings while keeping an aisle by the entrance.
  for(const side of [-1,1]) {
    const x=side*7.69,z=-v.z-3.98;
    slab(x,-.43,z,2.66,.52,.93,base);
    for(let j=-1;j<=1;j++)seats.push({x:x+j*.78,z,level:-.17,yaw:-side*.47,row:0});
  }
  const variants=[];
  scene.traverse(c=>{if(c.isMesh && Object.hasOwn(anchors.variants,c.name))variants.push(c);});
  if(!variants.length)throw Error("Missing crowd anchors");
  for(const [i,source] of variants.entries()) {
    const members=seats.filter((s,k)=>k*7%variants.length===i);
    if(!members.length)continue;
    members.sort((a,b)=>a.row-b.row);
    const data=anchors.variants[source.name];
    const geometry=source.geometry.clone(),material=source.material.clone();
    geometry.computeBoundingBox();
    const {min,max}=geometry.boundingBox;
    const scale=1.74/(max.y-min.y);
    const angles=new T.InstancedBufferAttribute(new Float32Array(members.length*4),4);
    const forward=new T.InstancedBufferAttribute(new Float32Array(members.length*4),4);
    geometry.setAttribute("fanAngles",angles);geometry.setAttribute("fanForward",forward);
    attachCrowdDeformation(material,{left:elbow(data.left),right:elbow(data.right)});
    const mesh=new T.InstancedMesh(geometry,material,members.length);
    mesh.frustumCulled=false;
    group.add(mesh);
    batches.push({members,angles,forward,mesh,i,scale,y:min.y});
  }
  return {
    draw(m,heat,reduced,event,compact) {
      const who=event && (m.players[event.target]??m.players[event.slot]);
      const t=m.tick/60;
      for(const {members,angles,forward,mesh,i,scale,y} of batches) {
        let n=0;
        for(const s of members) {
          if(compact && s.row>0)break;
          const phase=1.76*i+n*2.37+.001*(m.options.seed%6283);
          const activity=.5+.47*Math.sin(phase);
          const dt=who?t-event.t/60-.029*Math.hypot(s.x-who.x,s.z-who.z)-.071*s.row:-1;
          const reaction=dt>0?Math.min(1,dt*7)*Math.exp(-Math.max(0,dt-.42)*2):0;
          fanGesture(t,phase,activity,.65,heat,reaction,reduced,gesture);
          angles.setXYZW(n,gesture.left,gesture.right,gesture.leftElbow,gesture.rightElbow);
          forward.setXYZW(n,gesture.leftForward,gesture.rightForward,0,0);
          const height=scale*(.95+.073*Math.cos(phase));
          const look=who?Math.atan2(who.x-s.x,who.z-s.z)-s.yaw:0;
          const yaw=s.yaw+.31*Math.sin(look)+.11*Math.sin(phase);
          dummy.position.set(s.x,s.level-y*height+gesture.bounce,s.z);
          dummy.rotation.set(gesture.lean,yaw,reduced?0:.024*Math.sin(t*2+phase),"YXZ");
          dummy.scale.set(scale,height,scale);dummy.updateMatrix();
          mesh.setMatrixAt(n++,dummy.matrix);
        }
        mesh.count=n;
        angles.needsUpdate=forward.needsUpdate=mesh.instanceMatrix.needsUpdate=true;
      }
    },
    release(){
      platform.dispose();base.dispose();trim.dispose();
      for(const {mesh} of batches){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();}
    }
  };
}
