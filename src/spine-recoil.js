// src/spine-recoil.js
// Share the existing upper-body recoil between the abdomen and chest.
// Leave the pelvis, foot anchors, authoritative clock and contact solver alone.
const finite=n=>Number.isFinite(n)?n:0;
export function spineRecoil(s,zone){
  const x=finite(s?.chestX),z=finite(s?.chestZ);
  const share=zone==='body'?.32:zone==='leg'?.25:.16;
  return {abdomenX:x*share,abdomenZ:z*share,chestX:x*(1-share),
    chestZ:z*(1-share),headX:finite(s?.headX),headY:finite(s?.headY)};
}

export function applySpineRecoil(actor,s,zone){
  const bones=actor.bones,pose=spineRecoil(s,zone);
  if(!pose.abdomenX&&!pose.abdomenZ&&!pose.chestX&&!pose.chestZ&&!pose.headX&&!pose.headY)return false;
  if(bones.abdomen&&bones.chest){
    bones.abdomen.rotateX(pose.abdomenX);
    bones.abdomen.rotateZ(pose.abdomenZ);
    bones.chest.rotateX(pose.chestX);
    bones.chest.rotateZ(pose.chestZ);
  }else{
    bones.chest?.rotateX(finite(s?.chestX));
    bones.chest?.rotateZ(finite(s?.chestZ));
  }
  bones.head?.rotateX(pose.headX);
  bones.head?.rotateY(pose.headY);
  actor.root.updateMatrixWorld(true);
  return true;
}
