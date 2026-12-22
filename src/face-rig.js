// src/face-rig.js
import {BufferGeometry,Float32BufferAttribute,Mesh,MeshStandardMaterial,Vector2,Vector4} from 'three';

// The 23 current body meshes share the archive's UV seams and lip topology.
// Measure the commissure and lip seam on each fitted clone, never on the cache.
// Unrecognised topology keeps the original gaze, blink and jaw path.
export function bindFace(geometry,eye) {
  const {position:p,uv,athleteSurface:skin}=geometry.attributes;
  const face={mouth:{value:new Vector4()},eyes:{value:new Vector2()},fit:null};
  if(p?.count!==16489||!uv||!skin||Math.abs(p.getX(694))>.0001||
     Math.abs(uv.getX(694)*1024-935.6)>1||skin.getX(442)<.95)return face;
  const unit=p.getX(442)/27.5;
  const y=(p.getY(521)+p.getY(694))*.5,z=(p.getZ(521)+p.getZ(694))*.5;
  if(!(unit>.0005&&unit<.0015&&eye.y>y&&z>eye.z))return face;
  face.fit={unit,y,z};
  return face;
}

// Each arch is one opaque mesh. The upper teeth sit inside the lips, fixed
// to the skull. Projecting them onto the face would fail on a profile view.
export function fitTeeth(root,head,surface,gear) {
  if(!surface?.face?.fit||!head)return;
  const {unit,y,z}=surface.face.fit;
  const positions=[],colors=[],indices=[];
  function patch(cols,rows,point){
    const start=positions.length/3;
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const [x,h,d,r,g,b]=point(i/cols,j/rows);
      positions.push(x*unit,h*unit,d*unit);
      colors.push(r,g,b);
      if(i&&j){
        const a=start+j*(cols+1)+i;
        indices.push(a-cols-2,a-cols-1,a,a-cols-2,a,a-1);
      }
    }
  }
  const arch=x=>-6.5-.019*x*x;
  patch(26,1,(u,v)=>{
    const x=(u-.5)*54;
    return [x,32*v-19,arch(x)-3,.035,.006,.009];
  });
  for(const side of [-1,1]){
    const edges=[0,8.2,14.8,20.7,25.4];
    for(let tooth=0;tooth<4;tooth++)patch(8,5,(u,v)=>{
      const lateral=2*u-1;
      const center=(edges[tooth]+edges[tooth+1])*.5;
      const width=(edges[tooth+1]-edges[tooth])*.5;
      const x=side*center+lateral*(width-.02-.44*(1-v)**5);
      const bottom=-3.0+[0,.75,.32,1.04][tooth]+.005*x*x+.62*lateral**4;
      const d=arch(x)-.47*lateral**4-.72*(2*v-1)**2;
      const tone=(.77-.090*tooth)*(1-.45*v**2-.12*lateral**4);
      return [x,bottom+10*v,d,tone,tone*.91,tone*.76];
    });
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const teeth=new Mesh(geometry,new MeshStandardMaterial({vertexColors:true,roughness:.48}));
  teeth.name='Upper dental arch';
  teeth.position.set(0,y,z).applyMatrix4(surface.mesh.matrixWorld);
  surface.mesh.getWorldScale(teeth.scale);
  surface.mesh.getWorldQuaternion(teeth.quaternion);
  root.add(teeth);
  head.attach(teeth);
  gear.push(teeth);
  teeth.visible=false;
  surface.face.teeth=teeth;
}

export function applyFace(face,cue){
  if(!face?.fit)return;
  face.cue=cue;
  const w=cue?.weight??0;
  if(w>0){
    face.mouth.value.set(cue.corner*w,cue.cheek*w,cue.part*w,cue.bias*w);
    face.eyes.value.set(cue.brow*w,cue.lid*w);
  }else{
    face.mouth.value.set(0,0,0,0);
    face.eyes.value.set(0,0);
  }
  if(face.teeth)face.teeth.visible=face.mouth.value.z>.02;
}

export const expressionUniforms='uniform vec4 frMouth; uniform vec2 frEyes; uniform vec3 frLip;';
// Bind-space offsets in millimetres. The external lip and the two inner UV
// islands have different coordinates at the same seam. Split both together.
export const facialShape=`
  if(frMask.x>.95 && frMask.x<1.1 && frLip.z>0. && (frMouth.y>0. || frMouth.z>0.)){
    vec3 p=vec3(position.x,frLip.x-position.y,position.z-frLip.y)/frLip.z;
    float x=abs(p.x), side=sign(p.x);
    float front=smoothstep(-39.,-18.,p.z);
    float mouth=front*(1.-smoothstep(27.,54.,x))*(1.-smoothstep(8.,36.,abs(p.y)));
    float bend=frMouth.x+side*frMouth.w;
    float lift=smoothstep(4.,31.,x)*mouth;
    float outer=(1.-uv.y)*1024.-528.7;
    float across=uv.x*1024.-857.6;
    float lower=abs(outer)<120.?smoothstep(71.,75.,across):
      1.-smoothstep(26.,40.,abs(across-3.3));
    float gap=frMouth.z*(1.-smoothstep(9.,27.,x))*mouth;
    float grin=max(0.,frMouth.x);
    float eyeY=(frEyeCenter.y-position.y)/frLip.z;
    float cheek=(1.-smoothstep(.09,1.,length(vec2((x-42.)/31.,(eyeY-32.)/34.))))*front;
    float brow=(1.-smoothstep(.2,1.,length(vec2((x-32.)/34.,(eyeY+18.)/19.))))*front;
    vec3 move=vec3(0.);
    move.x=clamp(p.x/27.,-1.,1.)*mouth*(6.3*grin+1.4*frMouth.z);
    move.y=lift*11.1*bend+gap*(6.5-(16.2-6.85*grin)*lower)+5.6*cheek*frMouth.y;
    float lid=front*(1.-smoothstep(.10,1.,length(vec2((x-34.)/23.,(eyeY-9.)/13.))));
    move.y+=lid*(1.6*frMouth.y+1.1*frEyes.y)*smoothstep(0.,5.,eyeY);
    move.y+=brow*(5.8*frEyes.x+side*frMouth.w*6.);
    move.z=cheek*4.5*frMouth.y-lift*3.7*grin-1.2*lower*gap;
    transformed+=move*frLip.z;
  }`;
