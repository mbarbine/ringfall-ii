// src/ringwear-pattern.js
import {BufferGeometry,Float32BufferAttribute,Uint16BufferAttribute,Vector3} from 'three';

// Fraction of the upper sleeve extension and thigh covered in the original
// cotton/denim atlases. See tools/measure-ringwear.mjs for the pinned inputs.
// The new cuts end *above* the pads and never wrap fingers, boots or the neck.
const clothCuts={
  chad:[0,.959],holly_claw:[0,.959],dale:[.429,.959],sonny:[.333,.959],
  wrecking_ball:[.509,.959],steve:[.381,.959],john:[.414,.959],justin:[0,.959],
  mondo:[.416,.959],gil:[.890,.168],josh:[.333,.959],chelsea:[.890,.168],
  britt:[.890,.168],beer_bandit_bill:[.333,.959],beer_bandit_ted:[.333,.959]
};
const stretchCuts={thomas:.42,atlas:.36,brick:.32,nova:.46,vex:.27};

export function cutFor(id,design){
  const base=id.replace(/_young$/,'');
  const [sleeve,leg]=clothCuts[base]??[stretchCuts[base]??.37,0];
  // Ease is the relaxed space between cloth and body, in fractions of height.
  const ease=design?.build==='powerhouse'?.008:design?.build==='flyer'?.005:
    base in stretchCuts?.0058:leg<.2?.0063:sleeve===0?.0097:.0125;
  return {sleeve,leg,ease,bib:base==='justin'&&!design};
}

// Cut the outer pattern from the fitted clone. Every edge crossing interpolates
// the UVs, skin influences and flex target together. Never alter the source
// index or delete the opaque lining. The return around each cut has thickness.
export function cutPattern(mesh,bones,cut){
  const source=mesh.geometry,index=source.index;
  const {position:p,skinIndex,skinWeight,limbWeight,athleteSurface,uv}=source.attributes;
  if(!index||p.count!==16489||!uv||!limbWeight||!athleteSurface||!source.attributes.kitWeight||
    !bones.rightUpperArm||!bones.rightForearm||!bones.leftThigh||!bones.rightThigh||
    !bones.leftShin||!bones.rightShin||!bones.leftUpperArm||
    !bones.leftForearm||!bones.pelvis||!bones.chest||!bones.abdomen)return;
  const h=source.boundingBox.max.y;
  const local=b=>mesh.worldToLocal(b.getWorldPosition(new Vector3())).divideScalar(h);
  const shoulder=local(bones.leftUpperArm),elbow=local(bones.leftForearm);
  const length=elbow.distanceTo(shoulder),axis=elbow.sub(shoulder).normalize();
  const waist=.563,neck=shoulder.y+.053;
  if(!(length>.075&&length<.23&&neck>.72&&neck<.94))return;
  const data={},attributes=['position','uv','skinIndex','skinWeight','limbWeight','athleteSurface','kitWeight'];
  if(source.attributes.color)attributes.push('color');
  for(const key of attributes)data[key]=[];
  const flex=source.morphAttributes.position?.[0],delta=[];
  const pattern=[],triangles=[],returns=[],sourceIndex=[];
  const distances=new Float32Array(p.count);
  function panel(upper){
    for(let i=0;i<p.count;i++){
      const x=Math.abs(p.getX(i))/h,y=p.getY(i)/h,z=p.getZ(i)/h;
      if(!upper){
        distances[i]=Math.min(.574-y,y-.344,.178-x);
        continue;
      }
      // Curved front neck, higher nape, or the original squared bib.
      const bib=cut.bib&&z>0;
      const collar=bib?Math.max(.706-y,x-.055):
        neck-y-(z>0?.047:.017)*Math.max(0,1-(x/.053)**2);
      const reach=(-x-shoulder.x)*axis.x+(y-shoulder.y)*axis.y+(z-shoulder.z)*axis.z;
      const cuff=cut.sleeve===0?.109-x+.008*(.76-y):
        Math.max(.108-x,.625-y,(.4-limbWeight.getX(i)-limbWeight.getY(i))*.11,length*(.49+.33*cut.sleeve)-reach);
      distances[i]=Math.min(y-waist,collar,cuff,.869-y,.211-x,
        (.68-athleteSurface.getX(i))*.12);
    }
    const cache=new Map(),lining=new Map();
    function vertex(a,b=a){
      const key=Math.min(a,b)*p.count+Math.max(a,b);
      if(cache.has(key))return cache.get(key);
      const t=a===b?0:distances[a]/(distances[a]-distances[b]);
      const out=pattern.length/4;
      cache.set(key,out);
      sourceIndex.push(a===b?a:-1);
      const interpolate=(attr,c)=>attr.getComponent(a,c)*(1-t)+attr.getComponent(b,c)*t;
      for(const k of attributes){
        if(k==='skinIndex'||k==='skinWeight')continue;
        const attr=source.attributes[k];
        for(let j=0;j<attr.itemSize;j++)data[k].push(interpolate(attr,j));
      }
      if(a===b){
        for(let j=0;j<4;j++){
          data.skinIndex.push(skinIndex.getComponent(a,j));
          data.skinWeight.push(skinWeight.getComponent(a,j));
        }
      }else{
        const mix=new Map();
        for(const v of [a,b])for(let j=0;j<4;j++){
          const joint=skinIndex.getComponent(v,j);
          mix.set(joint,(mix.get(joint)??0)+skinWeight.getComponent(v,j)*(v===a?1-t:t));
        }
        const influences=[...mix].sort((l,r)=>r[1]-l[1]).slice(0,4);
        const sum=influences.reduce((n,[,w])=>n+w,0);
        for(let j=0;j<4;j++){
          data.skinIndex.push(influences[j]?.[0]??0);
          data.skinWeight.push((influences[j]?.[1]??0)/sum);
        }
      }
      for(let j=0;j<3;j++)delta.push(flex?interpolate(flex,j):0);
      pattern.push(interpolate(p,0),interpolate(p,1),interpolate(p,2),
        (upper?1:-1)*((a===b?distances[a]:0)+.00001));
      return out;
    }
    function turn(i){
      if(lining.has(i))return lining.get(i);
      const j=pattern.length/4;
      lining.set(i,j);
      for(const k of attributes){
        const size=source.attributes[k].itemSize;
        for(let c=0;c<size;c++)data[k].push(data[k][i*size+c]);
      }
      for(let c=0;c<3;c++)delta.push(delta[i*3+c]);
      pattern.push(pattern[i*4],pattern[i*4+1],pattern[i*4+2],pattern[i*4+3]);
      returns.push(j);
      sourceIndex.push(-1);
      return j;
    }
    const poly=[];
    for(let k=0;k<index.count;k+=3){
      const a=index.getX(k),b=index.getX(k+1),c=index.getX(k+2);
      if(distances[a]<=0&&distances[b]<=0&&distances[c]<=0)continue;
      if(distances[a]>0&&distances[b]>0&&distances[c]>0){
        triangles.push(vertex(a),vertex(b),vertex(c));
        continue;
      }
      poly.length=0;
      let exit,enter;
      for(let j=0;j<3;j++){
        const u=index.getX(k+j),v=index.getX(k+(j+1)%3);
        if(distances[u]>0)poly.push(vertex(u));
        if((distances[u]>0)===(distances[v]>0))continue;
        const point=vertex(u,v);
        poly.push(point);
        if(distances[u]>0)exit=point;else enter=point;
      }
      triangles.push(poly[0],poly[1],poly[2]);
      if(poly.length===4)triangles.push(poly[0],poly[2],poly[3]);
      triangles.push(enter,exit,turn(exit),enter,turn(exit),turn(enter));
    }
  }
  panel(true);
  panel(false);
  const g=new BufferGeometry();
  for(const k of attributes){
    const Type=k==='skinIndex'?Uint16BufferAttribute:Float32BufferAttribute;
    g.setAttribute(k,new Type(data[k],source.attributes[k].itemSize));
  }
  g.setAttribute('clothPattern',new Float32BufferAttribute(pattern,4));
  g.setIndex(triangles);
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[new Float32BufferAttribute(delta,3)];
  const inside=new Uint8Array(pattern.length/4);
  for(const i of returns)inside[i]=1;
  return {geometry:g,h,inside,shoulder,axis,waist,sourceIndex:Int32Array.from(sourceIndex)};
}
