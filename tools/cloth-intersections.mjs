// tools/cloth-intersections.mjs
// Independent, offline measurement using Three's skinned vertices. Count a
// crossing once per triangle pair. The inward seam return is sewn into the
// lining, so measure just the two outward surfaces, including their hems.
import {Ray,Vector3} from 'three';

const ray=new Ray(),hit=new Vector3(),first=new Vector3();
function segment(a,b,t){
  ray.origin.copy(a);
  ray.direction.subVectors(b,a);
  if(!ray.intersectTriangle(t.a,t.b,t.c,false,hit))return false;
  return hit.distanceToSquared(a)>1e-14&&hit.distanceToSquared(a)<ray.direction.lengthSq()-1e-14;
}
function facets(actor,slot){
  actor.root.updateMatrixWorld(true);
  const m=actor.ringwear.cloth,g=m.geometry;
  const {position,clothPattern:cut,clothLoad}=g.attributes;
  const world=Array.from({length:position.count},(_,i)=>m.getVertexPosition(i,new Vector3()).applyMatrix4(m.matrixWorld));
  const tris=[],index=g.index.array;
  for(let k=0;k<index.length;k+=3){
    const i=index[k],j=index[k+1],l=index[k+2];
    if(clothLoad.getZ(i)<-2||clothLoad.getZ(j)<-2||clothLoad.getZ(l)<-2)continue;
    const a=world[i],b=world[j],c=world[l];
    tris.push({a,b,c,slot,top:cut.getW(i)>0,k,
      x:Math.min(a.x,b.x,c.x),X:Math.max(a.x,b.x,c.x),
      y:Math.min(a.y,b.y,c.y),Y:Math.max(a.y,b.y,c.y),
      z:Math.min(a.z,b.z,c.z),Z:Math.max(a.z,b.z,c.z)});
  }
  return tris;
}
export function measureCloth(actors,visit){
  const counts={self:0,waist:0,pair:0};
  const list=actors.flatMap(facets).sort((a,b)=>a.y-b.y);
  for(let i=0;i<list.length;i++){
    const a=list[i];
    for(let j=i+1;j<list.length;j++){
      const b=list[j];
      if(b.y>a.Y)break;
      if(a.X<b.x||a.x>b.X||a.Z<b.z||a.z>b.Z)continue;
      if(a.a===b.a||a.a===b.b||a.a===b.c||a.b===b.a||a.b===b.b||a.b===b.c||
        a.c===b.a||a.c===b.b||a.c===b.c)continue;
      let found=false,cross=false;
      for(let side=0;side<2&&!cross;side++){
        const p=side?a:b,t=side?b:a;
        for(let e=0;e<3;e++){
          if(!segment(e===0?p.a:e===1?p.b:p.c,e===0?p.b:e===1?p.c:p.a,t))continue;
          if(!found){first.copy(hit);found=true;}
          // Ignore coplanar touches and duplicate points on a shared seam.
          else if(first.distanceToSquared(hit)>1e-10){cross=true;break;}
        }
      }
      if(!cross)continue;
      const kind=a.slot!==b.slot?'pair':a.top===b.top?'self':'waist';
      counts[kind]++;
      visit?.(kind,a,b,first,hit);
    }
  }
  return counts;
}
