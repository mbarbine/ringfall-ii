// tools/segment-triangle-distance.mjs
// Match the finite segment and triangle directly. A surface search can
// reuse the vectors for each edge. Its result is borrowed until the next
// call. The public single-distance helper below always owns its witnesses.
import {Vector3} from 'three';

const clamp=t=>Math.max(0,Math.min(1,t));

export function segmentProbe(){
 const u=new Vector3(),e1=new Vector3(),e2=new Vector3(),h=new Vector3(),s=new Vector3(),q=new Vector3();
 const v=new Vector3(),w=new Vector3(),left=new Vector3(),right=new Vector3();
 const first=new Vector3(),second=new Vector3();
 const best={distance:Infinity,first:null,second:null,method:null};
 function consider(x,y,method){
  const distance=x.distanceTo(y);
  if(distance>=best.distance||!Number.isFinite(distance))return;
  best.distance=distance;
  best.first=first.copy(x);
  best.second=second.copy(y);
  best.method=method;
 }
 function edge(a,b,c,d,uu){
  v.subVectors(d,c);w.subVectors(a,c);
  const uv=u.dot(v),vv=v.dot(v),uw=u.dot(w),vw=v.dot(w);
  // Retain boundary order. Equal distances keep the original witness.
  consider(a,right.copy(c).addScaledVector(v,vv?clamp(vw/vv):0),'segment/edge boundary');
  consider(b,right.copy(c).addScaledVector(v,vv?clamp(s.subVectors(b,c).dot(v)/vv):0),'segment/edge boundary');
  consider(left.copy(a).addScaledVector(u,uu?clamp(s.subVectors(c,a).dot(u)/uu):0),c,'segment/edge boundary');
  consider(left.copy(a).addScaledVector(u,uu?clamp(s.subVectors(d,a).dot(u)/uu):0),d,'segment/edge boundary');
  const den=uu*vv-uv*uv;
  if(den>1e-24){
   const along=(uv*vw-vv*uw)/den,t=(uu*vw-uv*uw)/den;
   if(along>=0&&along<=1&&t>=0&&t<=1)consider(left.copy(a).addScaledVector(u,along),
    right.copy(c).addScaledVector(v,t),'segment/edge interior');
  }
 }
 return function probe(a,b,triangle){
  best.distance=Infinity;
  best.first=best.second=best.method=null;
  u.subVectors(b,a);e1.subVectors(triangle.b,triangle.a);e2.subVectors(triangle.c,triangle.a);
  h.crossVectors(u,e2);
  const det=e1.dot(h);
  // A segment can pierce a face without going near any of its edges.
  if(Math.abs(det)>1e-14){
   s.subVectors(a,triangle.a);
   const inv=1/det,alpha=s.dot(h)*inv;
   q.crossVectors(s,e1);
   const beta=u.dot(q)*inv,t=e2.dot(q)*inv;
   if(alpha>=0&&beta>=0&&alpha+beta<=1&&t>=0&&t<=1){
    best.distance=0;
    best.first=first.copy(a).addScaledVector(u,t);
    best.second=second.copy(first);
    best.method='segment/triangle intersection';
    return best;
   }
  }
  if(h.crossVectors(e1,e2).lengthSq()>1e-24){
   consider(a,triangle.closestPointToPoint(a,right),'endpoint/triangle');
   consider(b,triangle.closestPointToPoint(b,right),'endpoint/triangle');
  }
  // Degenerate triangles are covered by the same finite boundary edges.
  const uu=u.dot(u);
  edge(a,b,triangle.a,triangle.b,uu);
  edge(a,b,triangle.b,triangle.c,uu);
  edge(a,b,triangle.c,triangle.a,uu);
  return best;
 };
}

export function segmentTriangleDistance(a,b,triangle){
 return segmentProbe()(a,b,triangle);
}
