// src/sightlines.js
import {inUse} from "./support-map.js";
import {Box3,Ray,Vector3,Frustum,Matrix4,Sphere} from "three";
import {blocksView} from "./audience.js";

// Reuse one segment per landmark across all the stand and prop tests. A
// fallen wrestler's head can be nearly two metres from their simulation root.
const landmarks=["head","chest","pelvis","leftFoot","rightFoot","leftHand","rightHand"];
const pool=[],targets=[],rays=[],targetDistances=[],hit=new Vector3(),bounds=new Box3();
const stages=new WeakMap();
const frustum=new Frustum(),projection=new Matrix4(),fanBounds=new Sphere();

// Enclose a raised sign, a leaning torso and an entire step back. Test
// against the final camera after recoil so a cut never uses stale bounds.
function inView(seat){
  fanBounds.center.set(seat.x,(seat.level??seat.y)+1.25,seat.z);
  fanBounds.radius=2;
  return frustum.intersectsSphere(fanBounds);
}

function frameTargets(actors,players,eye){
  let n=0;
  for(let i=0;i<actors.length;i++){
    if(!players[i] || players[i].eliminated)continue;
    for(const name of landmarks){
      const bone=actors[i].bones[name];
      if(!bone)continue;
      const target=pool[n]??=new Vector3();
      bone.getWorldPosition(target);
      const ray=rays[n]??=new Ray();
      ray.origin.copy(eye);
      ray.direction.subVectors(target,eye).normalize();
      targetDistances[n]=undefined;
      targets[n++]=target;
    }
  }
  targets.length=targetDistances.length=n;
}

// Only intersecting rays need a distance; reuse it across all boxes in this draw.
function crosses(box,eye){
  if(box.containsPoint(eye))return true;
  for(let i=0;i<targets.length;i++){
    if(rays[i].intersectBox(box,hit) &&
       hit.distanceToSquared(eye)<(targetDistances[i]??=targets[i].distanceToSquared(eye)))return true;
  }
  return false;
}

function stageBounds(set){
  const scenery=[];
  for(const parent of [set.group,set.group.parent]){
    if(!parent)continue;
    for(const model of parent.children){
      if(!model.userData.sightline)continue;
      model.updateWorldMatrix(true,false);
      scenery.push({model,box:new Box3().setFromObject(model).expandByScalar(.18)});
    }
  }
  const props=Object.entries({...set.equipment?.models,...set.climbs?.models});
  const stage={scenery,props};
  stages.set(set,stage);
  return stage;
}

// Run after the final camera shake, dolly and clearance. Only presentation
// objects are cut. Match state, shared materials and athlete roots stay intact.
export function clearSightlines(set,eye,actors,m,tabletop=false,camera=null){
  if(camera){
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
  const stage=stages.get(set)??stageBounds(set);
  if(tabletop)targets.length=0;
  else frameTargets(actors,m.players,eye);
  for(const {model,box} of stage.scenery)
    model.visible=!targets.length || !crosses(box,eye);
  set.gallery?.clear(eye,targets,camera?inView:null);
  for(const {group,sign} of set.fans??[])
    group.visible=(!camera || inView(group.position)) &&
      !blocksView(group.position,eye,targets,.83,sign?2.78:2.35);
  if(!targets.length)return;
  // followOfficial and drawEquipment establish the original visibility
  // every frame. Preserve the count and props in active play.
  const ref=set.ref?.referee;
  if(ref?.visible && !m.pin && set.ref.crouch<.1 &&
     blocksView(ref.position,eye,targets,.39,1.96))ref.visible=false;
  for(const [kind,model] of stage.props){
    if(!model.visible||inUse(m,kind))continue;
    const obj=m.objects?.find(o=>o.kind===kind);
    if(obj?.seat || obj?.owner!=null || obj?.flight || obj?.brokenAt!=null)continue;
    // Fitted meshes have cached geometry bounds. Use the current rotation
    // and scale rather than gameplay collision radii for thin fixtures.
    bounds.setFromObject(model).expandByScalar(.12);
    if(crosses(bounds,eye))model.visible=false;
  }
}

// Keep the clearance shot on the current side. Looking down over the
// deck reveals the climber on the far rungs without a horizontal orbit.
export function clearTowerView(eye,target,players){
  for(const f of players){
    const c=f.climb;
    if(c?.kind!=='tower'||c.top||c.flight||c.progress>=.65)continue;
    const x=eye.x-target.x,z=eye.z-target.z,r=Math.hypot(x,z);
    const u=c.edgeX-c.x,v=c.edgeZ-c.z;
    if(r<.1||!Number.isFinite(u+v))continue;
    const facing=-(u*x+v*z)/(r*Math.max(.01,Math.hypot(u,v)));
    if(facing<=.18)continue;
    const mix=Math.min(1,(facing-.18)/.52)*Math.min(1,(.65-c.progress)/.48);
    const h=eye.y-target.y,angle=Math.atan2(h,r);
    const lift=angle+Math.max(0,1.06-angle)*mix*mix*(3-2*mix);
    const distance=Math.hypot(h,r);
    eye.set(target.x+x*distance*Math.cos(lift)/r,target.y+distance*Math.sin(lift),
      target.z+z*distance*Math.cos(lift)/r);
    return;
  }
}
