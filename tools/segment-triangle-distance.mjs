// tools/segment-triangle-distance.mjs
// Measure finite geometry directly instead of approximating a limb with points.
import {Vector3} from 'three';

const clamp=t=>Math.max(0,Math.min(1,t));

export function segmentTriangleDistance(a,b,triangle){
 let best={distance:Infinity,first:null,second:null,method:null};
 const consider=(first,second,method)=>{
  const distance=first.distanceTo(second);
  if(distance<best.distance)best={distance,first:first.clone(),second:second.clone(),method};
 };
 const u=b.clone().sub(a),e1=triangle.b.clone().sub(triangle.a),e2=triangle.c.clone().sub(triangle.a);
 const h=u.clone().cross(e2),det=e1.dot(h);
 // An interior plane crossing is the only minimum not represented by the
 // segment endpoints or the triangle's three finite boundary edges.
 if(Math.abs(det)>1e-14){
  const s=a.clone().sub(triangle.a),inv=1/det,alpha=s.dot(h)*inv;
  const q=s.clone().cross(e1),beta=u.dot(q)*inv,t=e2.dot(q)*inv;
  if(alpha>=0&&beta>=0&&alpha+beta<=1&&t>=0&&t<=1){
   const point=a.clone().addScaledVector(u,t);
   return {distance:0,first:point,second:point.clone(),method:'segment/triangle intersection'};
  }
 }
 // Degenerate triangles are covered by their finite edges below.
 if(e1.clone().cross(e2).lengthSq()>1e-24)for(const endpoint of [a,b])
  consider(endpoint,triangle.closestPointToPoint(endpoint,new Vector3()),'endpoint/triangle');
 for(const [c,d] of [[triangle.a,triangle.b],[triangle.b,triangle.c],[triangle.c,triangle.a]]){
  const v=d.clone().sub(c),w=a.clone().sub(c);
  const uu=u.dot(u),uv=u.dot(v),vv=v.dot(v),uw=u.dot(w),vw=v.dot(w);
  // The constrained segment/edge minimum lies on a boundary of its unit
  // parameter square, or at the unconstrained interior stationary point.
  for(const point of [a,b])consider(point,c.clone().addScaledVector(v,
   vv?clamp(point.clone().sub(c).dot(v)/vv):0),'segment/edge boundary');
  for(const point of [c,d])consider(a.clone().addScaledVector(u,
   uu?clamp(point.clone().sub(a).dot(u)/uu):0),point,'segment/edge boundary');
  const den=uu*vv-uv*uv;
  if(den>1e-24){
   const s=(uv*vw-vv*uw)/den,t=(uu*vw-uv*uw)/den;
   if(s>=0&&s<=1&&t>=0&&t<=1)consider(a.clone().addScaledVector(u,s),
    c.clone().addScaledVector(v,t),'segment/edge interior');
  }
 }
 return best;
}
