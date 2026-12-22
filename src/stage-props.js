// src/stage-props.js
import {BufferGeometry,Float32BufferAttribute,Mesh,MeshStandardMaterial,InstancedMesh,
  Matrix4,Vector3,Quaternion,Color,Group} from 'three';
import {platforms,cases,rim} from './stage-platforms.js';

// A single instanced batch per prop holds the hardware and truss. Top
// triangles stay separate so the painted surface matches the playable rim.
export function stageProp(site,box,metal){
  const root=new Group(),parts=[],xAxis=new Vector3(1,0,0);
  const tower=site.kind==='tower';
  const steel=0x96a7b3,black=0x141b24,amber=0xf9b634;
  function part(x,y,z,w,h,d,color,q=new Quaternion()){
    parts.push([new Matrix4().compose(new Vector3(x,y,z),q,new Vector3(w,h,d)),color]);
  }
  function beam(a,b,size,color){
    const start=new Vector3(...a),end=new Vector3(...b),axis=end.clone().sub(start);
    part(...start.lerp(end,.5).toArray(),axis.length(),size,size,color,
      new Quaternion().setFromUnitVectors(xAxis,axis.normalize()));
  }
  if(tower){
    for(let i=0;i<rim.length;i++){
      const [x,z]=rim[i],[u,v]=rim[(i+1)%rim.length];
      beam([x,1.44,z],[u,1.44,v],.125,black);
      beam([x,1.48,z],[u,1.48,v],.046,amber);
    }
    for(const side of [-1,1]){
      for(const k of [-1,1]){
        const x=.8*side,z=.39*k;
        part(x,.715,z,.085,1.43,.085,steel);
        part(x,.032,z,.27,.064,.245,black);
        part(x,.21,z,.1,.15,.1,amber);
        beam([x,.13,z],[-x,1.38,z],.043,steel);
        beam([x,.13,z],[x,1.38,-z],.047,black);
      }
      for(let j=0;j<4;j++)part(0,.27+.303*j,.48*side,1.64,.048,.055,steel);
      part(0,1.24,.5*side,1.41,.26,.04,0x9e3227);
      for(let j=0;j<5;j++)part(-.48+j*.24,1.24,.527*side,.097,.19,.02,amber,
        new Quaternion().setFromAxisAngle(new Vector3(0,0,1),-.35));
    }
  }else for(const [lo,hi,h] of cases){
    const x=(lo+hi)/2;
    part(x,(h+.09)/2,0,1.023,h-.092,.976,lo<0?0x284354:0x3c3032);
    for(const side of [-1,1]){
      for(const k of [-1,1]){
        const u=x+.493*k,v=.472*side;
        part(u,(h+.09)/2,v,.055,h-.092,.055,steel);
        part(u-.095*k,.052,v-.07*side,.105,.104,.11,black);
        part(u-.18*k,h-.154,.497*side,.079,.122,.028,steel);
        part(u-.18*k,h-.148,.513*side,.039,.06,.014,black);
      }
      for(const y of [.12,h-.16,h-.023]){
        part(x,y,.487*side,1.035,.033,.025,steel);
        part(x+.507*side,y,0,.025,.033,.98,steel);
      }
      part(x,h*.5,.491*side,.285,.116,.026,black);
      part(x,h*.5+.014,.511*side,.196,.032,.029,steel);
      part(x+.512*side,h*.52,0,.021,.12,.41,amber);
    }
  }
  const batch=new InstancedMesh(box,metal,parts.length);
  parts.forEach(([matrix,color],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,new Color(color));});
  const {vertices,indices}=platforms[site.mesh];
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();
  const top=new Mesh(g,new MeshStandardMaterial({color:tower?0x434c52:0x28323b,roughness:.78,metalness:.22}));
  batch.castShadow=batch.receiveShadow=top.receiveShadow=true;
  root.add(batch,top);root.visible=false;root.name='climb-'+site.kind;
  return {root,kind:site.kind,dispose(){batch.dispose();g.dispose();top.material.dispose();}};
}
