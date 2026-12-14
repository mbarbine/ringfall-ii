// src/claw-gear.js
import {Box3, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, SphereGeometry, Vector3} from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";

// The archived Holly profile inherited Chad's bind mesh. Fit the backwards
// cap to the actual hair envelope after scaling. It travels with the skull,
// without changing the strike targets or re-scaling the other wrestler.
export function fitClawGear(root,body,head,gear) {
  let hair;
  body.traverse(o=>{if(o.isSkinnedMesh && o.material.name==="hair")hair=o;});
  if(!hair || !head)return;
  hair.material.color.set(0x372527);
  const bounds=new Box3().setFromObject(hair,true);
  const center=bounds.getCenter(new Vector3());
  const size=bounds.getSize(new Vector3());
  const parts=[];
  function piece(x,y,z,sx,sy,sz,tint,rx=0,rz=0,lat=Math.PI) {
    const geo=new SphereGeometry(1,24,12,0,Math.PI*2,0,lat);
    geo.scale(sx,sy,sz).rotateX(rx).rotateZ(rz).translate(x,y,z);
    const colors=new Float32Array(geo.attributes.position.count*3);
    const c=new Color(tint);
    for(let n=0;n<colors.length;n+=3)c.toArray(colors,n);
    geo.setAttribute("color",new Float32BufferAttribute(colors,3));
    parts.push(geo);
  }
  const rx=size.x*.552,rz=size.z*.556;
  piece(0,0,0,rx,.108,rz,0x861d20,0,0,1.74);
  piece(0,-.012,-.002,rx*1.014,.014,rz*1.009,0x271924);
  piece(0,.006,-rz*.99,rx*.884,.009,.077,0x891e24,.145);
  piece(0,.109,0,.011,.006,.011,0x211522);
  for(const i of [-1,0,1])
    piece(.025*i,.034,rz*.938-.003*Math.abs(i),.006,.029,.005,0xfce6ba,-.39,-.3);
  // Sweep a tied fall of hair back under the brim.
  piece(0,-.067,-.105,.062,.09,.045,0x261d23,.3);
  piece(0,-.113,-.133,.04,.016,.036,0x981e29,.33);
  piece(.01,-.177,-.164,.045,.089,.035,0x21181c,.43,.15);
  const mat=new MeshStandardMaterial({vertexColors:true,roughness:.87});
  const mesh=new Mesh(mergeGeometries(parts),mat);
  parts.forEach(o=>o.dispose());
  mesh.position.set(center.x,bounds.max.y-.093,center.z);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  root.add(mesh);
  head.attach(mesh);
  gear.push(mesh);
}

// Hold the white vest, add ink to the skin of the upper arms and a
// russet chevron on each hip. The mask sits in undeformed skin space.
export const clawInk=`
  float tricep=smoothstep(.134,.16,abs(suit.x))*(1.-smoothstep(.211,.228,abs(suit.x)));
  float ring=abs(suit.y-.728+.015*sin(suit.z*96.)+.12*(abs(suit.x)-.17));
  float band=1.-smoothstep(.001,.003,abs(ring-.012));
  float hatching=step(.25,sin(461.*suit.x+310.*suit.z))*step(ring,.011);
  diffuseColor.rgb*=1.-vec3(.84,.71,.57)*warm*tricep*max(band,hatching*.83);
  float slash=abs(suit.y-.508-.31*abs(suit.x));
  float stripe=1.-smoothstep(.004,.006,min(slash,abs(slash-.016)));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.017,.02),stripe*upper*clothCover*.88);
`;
