// src/loading-ramp.js
import {BufferGeometry,Float32BufferAttribute,Mesh,MeshStandardMaterial,Color,DoubleSide} from 'three';
import {deck} from './mesh-surface.js';

// Non-indexed for hard edges and contrasting edge tape. Inset ribs follow
// the gradient and stop short of the notch instead of spanning empty air.
export function loadingRamp(){
  const xyz=[],colors=[],tint=new Color(),{vertices,indices,topCount,outline}=deck;
  const point=i=>vertices.slice(3*i,3*i+3);
  function tri(a,b,c,color){
    xyz.push(...a,...b,...c);
    const rgb=tint.setHex(color).toArray();
    colors.push(...rgb,...rgb,...rgb);
  }
  function quad(a,b,c,d,color){tri(a,b,c,color);tri(a,c,d,color);}
  for(let k=0;k<indices.length;k+=3)
    tri(...indices.slice(k,k+3).map(point),k<topCount?0x52616c:0x282c32);
  for(let i=0;i<outline.length;i++){
    const a=point(i),b=point((i+1)%outline.length);
    const n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/.13);
    const v=(u,h)=>[a[0]+u*(b[0]-a[0])+.002*(a[2]-b[2]),
      a[1]+u*(b[1]-a[1])-h,a[2]+u*(b[2]-a[2])+.002*(b[0]-a[0])];
    for(let j=0;j<n;j++)
      quad(v(j/n,.012),v((j+1)/n,.012),v((j+1)/n,.092),v(j/n,.092),j%2?0x202328:0xf6b645);
    if(n>3)quad(v(.03,a[1]-.08),v(.97,b[1]-.08),v(.97,b[1]-.025),v(.03,a[1]-.025),0x75818a);
  }
  for(let j=0;j<16;j++){
    const x=-1.38+.106*j;
    const p=(u,z)=>[x+u,.365+.32*(x+u+1.46),z];
    const r=j<2?.36:.59;
    quad(p(0,-r),p(0,r),p(.023,r),p(.023,-r),0x94a3ac);
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  const mesh=new Mesh(g,new MeshStandardMaterial({vertexColors:true,roughness:.66,metalness:.4,side:DoubleSide}));
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.name='climb-ramp';mesh.visible=false;
  return mesh;
}
