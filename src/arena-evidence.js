// src/arena-evidence.js
import {Vector3} from 'three';

const point=new Vector3();
const xyz=v=>[v.x,v.y,v.z].map(n=>Math.round(n*10000)/10000);
const copy=value=>value==null?null:JSON.parse(JSON.stringify(value));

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
    quality:arena.quality??'auto',reduced:!!arena.minimizeMotion?.matches,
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
    render:{calls:arena.renderer.info.render.calls,triangles:arena.renderer.info.render.triangles,
      textures:arena.renderer.info.memory.textures,geometries:arena.renderer.info.memory.geometries}
  };
}
