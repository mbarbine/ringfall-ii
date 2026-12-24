// tools/ringwear-equivalence-cases.mjs
// Original rigs and native-authority sequences for exact garment comparisons.
import {createHash} from 'node:crypto';
import {createMatch,step} from '../src/simulation.js';
import {meshPolicy} from '../src/support-map.js';
import {equipmentPolicy} from '../src/held-combat.js';
import {kineticPolicy} from '../src/kinetic-recovery.js';
import {gripSequence} from './grip-sequence.mjs';

export const garmentRigs=['chad','dale','chelsea','thomas','beer_bandit_bill','mondo','vex','wrecking_ball'];
export const drapeCases=[
  {name:'standing',tick:0,mode:'ready',arm:0,hip:0,tilt:0,wet:0},
  {name:'moving',tick:15,mode:'ready',arm:.26,hip:.31,tilt:.06,wet:0,speed:3,distance:.27},
  {name:'guard',tick:15,mode:'ready',arm:-.65,hip:.16,tilt:-.12,wet:.4,guard:true},
  {name:'partner-pressure',tick:15,mode:'held',arm:.82,hip:.48,tilt:.31,wet:.4,partner:true},
  {name:'ground',tick:16,mode:'down',arm:-.47,hip:.73,tilt:1.48,wet:1,partner:true},
  {name:'same-tick-new-pose',tick:16,mode:'down',arm:.61,hip:-.21,tilt:-1.27,wet:.2,partner:true},
  {name:'reduced',tick:16,mode:'ready',arm:.26,hip:.31,tilt:.06,wet:0,speed:3,distance:.27,reduced:true},
  {name:'rewind',tick:0,mode:'ready',arm:0,hip:0,tilt:0,wet:0},
];

// These are geometry fixtures, not claimed ordinary-input gameplay. Restore
// each rig before changing its supported transforms, including same-tick poses.
export function deformCase(actors,frame){
  for(const [i,actor] of actors.entries()){
    for(const [bone,rotation] of actor.rest)bone.quaternion.copy(rotation);
    for(const [bone,position] of actor.bindPositions)bone.position.copy(position);
    actor.root.position.set(i*.82,0,.07*i);
    actor.root.rotation.set(0,i?Math.PI:0,0);
    actor.pivot.position.set(0,0,0);actor.pivot.rotation.set(frame.tilt,0,0);
    actor.bones.leftUpperArm.rotation.x+=frame.arm;
    actor.bones.rightUpperArm.rotation.x-=frame.arm*.71;
    actor.bones.leftThigh.rotation.x+=frame.hip;
    actor.bones.rightThigh.rotation.x-=frame.hip*.63;
    actor.surfaces[0].wet.value=frame.wet;
    actor.root.updateMatrixWorld(true);
  }
  for(const [i,actor] of actors.entries()){
    actor.ringwear.update({...frame,age:30,reaction:{t:12}},frame.tick,!!frame.reduced,false,
      frame.partner?actors[1-i].bones:null,true);
    actor.root.updateWorldMatrix(true,true);
    actor.ringwear.contact.prepare();
    actor.ringwear.finish();
  }
}

const bytes=array=>Buffer.from(array.buffer,array.byteOffset,array.byteLength);
const digest=array=>createHash('sha256').update(bytes(array)).digest('hex');
export function garmentFingerprint(actor){
  const {cloth,contact}=actor.ringwear,g=cloth.geometry;
  const attributes=Object.fromEntries(Object.entries(g.attributes).sort(([a],[b])=>a.localeCompare(b))
    .map(([key,value])=>[key,digest(value.array)]));
  const bones=[];
  for(const [name,bone] of Object.entries(actor.bones).sort(([a],[b])=>a.localeCompare(b))){
    bones.push(name,...bone.position.toArray(),...bone.quaternion.toArray(),...bone.matrixWorld.elements);
  }
  return {vertices:g.attributes.position.count,triangles:g.index.count/3,visible:cloth.visible,
    attributes,index:digest(g.index.array),morph:cloth.morphTargetInfluences.slice(),
    compression:digest(actor.surfaces[0].mesh.geometry.attributes.kitCompression.array),
    world:digest(contact.world),start:digest(contact.start),bounds:digest(contact.bounds),
    contacts:{self:contact.selfContacts??0,sweeps:contact.sweeps??0,pair:contact.pairContacts??0},
    bones:createHash('sha256').update(JSON.stringify(bones)).digest('hex')};
}

export function garmentSequences(){
  const sequences=[];
  const options={ids:['chad','dale'],venue:'dome',seed:17,mode:'training',drill:'ten',
    equipmentPolicy,traversal:meshPolicy,kineticPolicy};
  const match=createMatch(options),frames=[];
  for(let i=0;i<90;i++){
    const input=i<12?{}:i<30?{x:.65,z:.2}:i<45?{guard:true}:
      i===45?{act:'punch'}:i===54?{act:'kick'}:i===72?{act:'punch'}:{};
    step(match,{0:input,1:{guard:true}});
    if(i%3===0)frames.push(structuredClone(match));
  }
  sequences.push({name:'standing-moving-guard-strikes',ids:options.ids,frames});
  for(const [name,move,ids,until] of [
    ['paired-slam','Slam',['chad','dale'],92],
    ['rear-hold','Rear hold',['thomas','beer_bandit_bill'],92],
    ['small-large-powerbomb','Powerbomb',['chelsea','wrecking_ball'],128],
    ['large-slam','Slam',['mondo','vex'],92],
  ]){
    const frames=[];
    gripSequence(move,{ids,until,observe(i,m){
      if(i%3===0)frames.push(structuredClone({...m,options:{...m.options,traversal:meshPolicy}}));
    }});
    sequences.push({name,ids,frames});
  }
  return sequences;
}
