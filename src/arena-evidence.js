// src/arena-evidence.js
import {Vector3} from 'three';

const point=new Vector3();
const xyz=v=>[v.x,v.y,v.z].map(n=>Math.round(n*10000)/10000);
const copy=value=>value==null?null:JSON.parse(JSON.stringify(value));
const framingLandmarks=['head','pelvis','leftFoot','rightFoot','leftHand','rightHand'];

// Project only on an explicit evidence request. CSS pixels and drawing-buffer
// pixels are separate so overlay comparisons never mix coordinate spaces.
export function cameraEvidence(arena){
  const camera=arena?.camera;
  if(!camera?.isPerspectiveCamera)return null;
  return {
    position:xyz(camera.position),quaternion:camera.quaternion.toArray(),fov:camera.fov,aspect:camera.aspect,
    cssViewport:{width:arena.viewHeight*camera.aspect,height:arena.viewHeight},
    drawingBuffer:{width:arena.canvas?.width??null,height:arena.canvas?.height??null},
    controlFrame:copy(arena.controlFrame),
    actors:(arena.actors??[]).map((actor,slot)=>({slot,id:actor.id,
      landmarks:framingLandmarks.map(name=>{
        actor.bones[name].getWorldPosition(point).applyMatrix4(camera.matrixWorldInverse);
        const view=xyz(point);
        point.applyMatrix4(camera.projectionMatrix);
        return {name,view,ndc:xyz(point)};
      })
    }))
  };
}

// A detached, bounded snapshot for the local review harness. Never return a
// scene object, animation controller, match, material or mutable event array.
export function arenaEvidence(arena,m) {
  if(!arena || !m || !arena.decoration)return null;
  const set=arena.decoration,ref=set.ref;
  const official=ref?{
    visible:ref.referee.visible,position:xyz(ref.referee.position),
    crouch:ref.crouch,call:copy(ref.presentation),
    hands:['leftHand','rightHand'].map(name=>{
      const bone=ref.rig.bones[name];return bone?xyz(bone.getWorldPosition(point)):null;
    })
  }:null;
  return {
    schema:1,tick:arena.presentationFrame?.tick??null,authorityTick:m.tick,
    frame:copy(arena.presentationFrame),rules:m.version,seed:m.options.seed,venue:m.options.venue,
    camera:cameraEvidence(arena),
    cinema:copy(arena.cinemaEvidence?.presented?arena.cinemaEvidence.visible:null),
    quality:arena.requestedQuality??arena.quality??'auto',effectiveQuality:arena.quality??'auto',
    reduced:!!arena.minimizeMotion?.matches,
    faces:(arena.actors??[]).map(actor=>{
      const face=actor.surfaces?.[0]?.face;
      return {id:actor.id,family:face?.cue?.family??null,variant:face?.cue?.variant??null,
        corners:face?.mouth.value.x??0,cheeks:face?.mouth.value.y??0,
        opening:face?.mouth.value.z??0,arch:!!face?.teeth?.visible};
    }),
    fog:arena.scene?.fog?.isFog?{
      near:arena.scene.fog.near,far:arena.scene.fog.far,
      targetDistance:arena.camera.position.distanceTo(arena.target)
    }:null,
    official,board:copy(arena.houseBoard?.userData.cue),apron:copy(arena.apronCue),
    ribbons:copy(arena.ribbonCue),ribbonPaints:arena.ribbonPaints??0,ribbonLines:copy(arena.ribbonLines),
    boardLine:arena.houseBoard?.userData.line??null,
    boardPaints:arena.houseBoard?.userData.signagePaints??0,apronPaints:arena.apronPaints??0,
    boardLines:copy(arena.houseBoard?.userData.signageLines),apronLines:copy(arena.apronLines),
    signs:set.fans.filter(f=>f.sign).map(f=>({
      index:f.sign.index,visible:f.group.visible,text:f.sign.panel.userData.key??'',
      cue:copy(f.sign.panel.userData.cue),textureVersion:f.sign.panel.material.map.version,
      paints:f.sign.panel.userData.signagePaints??0,lines:copy(f.sign.panel.userData.signageLines)
    })),
    frontRow:set.fans.slice(0,16).map(f=>({
      favorite:f.seat?.fan?.favorite??null,visible:f.group.visible,
      position:xyz(f.group.position),rotation:xyz(f.group.rotation),
      kind:f.reaction?.kind??null,mood:f.reaction?.mood??null,event:f.reaction?.event??null,
      strength:f.reaction?.strength??0,cheer:f.frontPose?.cheer??0
    })),
    gallery:copy(set.gallery?.review?.()),
    render:{frame:arena.renderer.info.render.frame??null,calls:arena.renderer.info.render.calls,triangles:arena.renderer.info.render.triangles,
      pixelRatio:arena.renderer.getPixelRatio?.()??null,shadows:arena.renderer.shadowMap?.enabled??null,
      qualityCap:arena.pixelCap??null,
      pressure:arena.budget?{samples:arena.budget.samples,slow:arena.budget.slow,average:arena.budget.average}:null,
      textures:arena.renderer.info.memory.textures,geometries:arena.renderer.info.memory.geometries}
  };
}
