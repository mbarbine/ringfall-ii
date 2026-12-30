// Temporary, world-space changes to fitted rigs during an offline replay.
// Restore the live actor's unmodified history even when a probe throws.
import {Quaternion,Vector3} from 'three';
import {solveChain} from '../../src/contact.js';

const point=joint=>joint.getWorldPosition(new Vector3());
const rotation=joint=>joint.getWorldQuaternion(new Quaternion());
function stance({leg,side}){
  const hip=point(leg.upper),knee=point(leg.lower),ankle=point(leg.tip);
  const pole=knee.clone().sub(hip.clone().lerp(ankle,.5)).normalize();
  return {leg,side,hip,knee,ankle,pole,orientation:rotation(leg.tip),
    saved:[leg.upper,leg.lower,leg.tip].map(j=>[j,j.quaternion.clone()])};
}

// The same hip translation must be viable for both legs. The normal
// length and bend limits are inherited from the unmodified chains.
export function withBrace(actor,offset,observe){
  const {root,pivot,contacts}=actor;
  const saved=pivot.position.clone(),legs=contacts.map(stance);
  if(legs.length!==2||pivot.parent!==root||!offset.toArray().every(Number.isFinite))
    throw Error('Invalid fitted brace.');
  const sync=()=>{
    root.updateMatrixWorld(true);
    actor.surfaces[0].mesh.skeleton.update();
  };
  try{
    if(offset.lengthSq()>0){
      pivot.position.copy(root.worldToLocal(point(pivot).add(offset)));
      sync();
      for(const {leg,pole,ankle,orientation} of legs){
        solveChain(leg,ankle,pole);
        leg.tip.quaternion.copy(rotation(leg.lower).invert()).multiply(orientation);
      }
      sync();
    }
    const supports=legs.map(({side,leg,knee,ankle,orientation})=>{
      const actual=point(leg.tip),bend=point(leg.lower),upper=point(leg.upper);
      const sample={side,ankleM:actual.distanceTo(ankle),twistRad:rotation(leg.tip).angleTo(orientation),
        segmentM:Math.max(Math.abs(bend.distanceTo(actual)-leg.second),Math.abs(bend.distanceTo(upper)-leg.first)),
        kneeShiftM:bend.distanceTo(knee),kneeM:bend.toArray(),beforeKneeM:knee.toArray(),
        goalM:ankle.toArray(),actualM:actual.toArray()};
      if(!Object.values(sample).flat().every(Number.isFinite))throw Error('Nonfinite brace support.');
      return sample;
    });
    return observe(supports);
  }finally{
    pivot.position.copy(saved);
    for(const {saved} of legs)for(const [joint,q] of saved)joint.quaternion.copy(q);
    sync();
  }
}
