import assert from "node:assert/strict";
import test from "node:test";
import {Quaternion,Vector3} from "three";
import {poseCard} from "../src/ensemble.js";
import {clearChamber} from "../src/carry-clearance.js";
import {segmentGap} from "../src/joint-constraints.js";
import {equipmentPolicy} from "../src/held-combat.js";
import {meshPolicy} from "../src/support-map.js";
import {setupGuardTake} from "../tools/guard-take.mjs";
import {fittedActor} from "../tools/grip-continuity.mjs";

const point=bone=>bone.getWorldPosition(new Vector3());
const action="freight_front_kick";
const options={equipmentPolicy,traversal:meshPolicy};

// Follow the original IK chain saved for followKick, before the presentation
// hinge, chamber and axial twist passes touched either bone.
function solvedAnkle({leg:{upper,lower,tip},lastThigh,lastShin}){
  return tip.position.clone().multiply(lower.scale).applyQuaternion(lastShin).add(lower.position)
    .multiply(upper.scale).applyQuaternion(lastThigh).add(upper.position).applyMatrix4(upper.parent.matrixWorld);
}

function checkFrame(actor,foot,previous,tick){
  const {leg}=foot;
  const hip=point(leg.upper),knee=point(leg.lower),ankle=point(leg.tip);
  const thigh=leg.upper.getWorldQuaternion(new Quaternion());
  const boot=leg.tip.getWorldQuaternion(new Quaternion());
  const label="tick "+tick;
  assert(ankle.distanceTo(solvedAnkle(foot))<1e-6,label+" displaced the fitted boot");
  assert(Math.abs(knee.distanceTo(hip)-leg.first)<1e-6,label+" thigh length");
  assert(Math.abs(ankle.distanceTo(knee)-leg.second)<1e-6,label+" shin length");
  const bend=knee.clone().sub(hip).angleTo(ankle.clone().sub(knee));
  assert(bend>=leg.limits.min-1e-6 && bend<=leg.limits.max+1e-6,label+" knee limits");
  clearChamber(actor);
  assert(knee.distanceTo(point(leg.lower))<1e-6,label+" second pass moved the chamber");
  assert(ankle.distanceTo(point(leg.tip))<1e-6,label+" second pass moved the boot");
  if(previous){
    assert(knee.distanceTo(previous.knee)<.41,label+" knee flipped");
    assert(thigh.angleTo(previous.thigh)<2,label+" thigh rolled through a half turn");
    assert(boot.angleTo(previous.boot)<Math.PI/2,label+" boot rolled past a right angle");
  }
  return {knee,ankle,thigh,boot};
}

for(const [seat,cover,id] of [[0,true,"chad"],[1,true,"chad"],[0,false,"chad"],[1,false,"chad"],[1,true,"dale"]]){
  const defense=cover?"cover":"open";
  test(id+" fitted Freight Front Kick through "+defense+" and recovery, seat "+seat,()=>{
    const ids=id==="chad"?["chad","dale"]:["dale","chad"];
    const rotation=seat ? -Math.PI/2 : Math.PI/2;
    const {m,a,b,impact,advance}=setupGuardTake([action,defense,"kick",0,-1],{seat,ids,rotation,range:1.52,options});
    const actors=m.players.map(f=>fittedActor(f.id)),actor=actors[seat],rival=actors[b.slot];
    let previous,contact,frames=0,recoil;
    try{
      for(let i=0;i<36;i++){
        const before=JSON.stringify(m);
        poseCard(actors,m,true,false);
        assert.equal(JSON.stringify(m),before,"presentation changed authority");
        if(a.action===action && a.mode==="attack"){
          const foot=actor.contacts.find(c=>c.side===actor.kickingSide);
          assert.equal(foot.leg.kickPlane?.tick,m.tick);
          previous=checkFrame(actor,foot,previous,m.tick);
          frames++;
          if(m.tick===impact+8)recoil=structuredClone(m);
          if(m.tick===impact){
            contact=m.events.find(e=>e.t===impact&&e.attacker===seat&&e.move===action&&e.outcome);
            const {ankle}=previous;
            const gap=cover ? Math.min(...rival.contacts.map(c=>point(c.arm.tip).distanceTo(ankle))) :
              segmentGap(ankle,point(rival.bones.pelvis),point(rival.bones.chest));
            assert(gap<(cover ? .10 : .15),"lost "+defense+" target");
            const sole=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-1.27)
              .premultiply(actor.root.getWorldQuaternion(new Quaternion())).multiply(foot.footRest);
            assert(previous.boot.angleTo(sole)<Math.PI/2,"boot rolled away from target");
          }
        }
        advance({guard:cover});
      }
      assert.equal(contact?.outcome,cover?"block":"hit");
      assert(frames>=30,"exercise the full approach and recoil");
      assert.equal(a.mode,"ready");
      assert(actor.ringwear.contact.sweep?.tree,"real fitted shell must be active");
      const seek=()=>{
        poseCard(actors,m);
        poseCard(actors,recoil);
        const {leg}=actor.contacts.find(c=>c.side===actor.kickingSide);
        return [point(leg.lower),point(leg.tip)];
      };
      const first=seek(),again=seek();
      for(const [i,p] of first.entries())assert(p.distanceTo(again[i])<1e-8,"repeated seek accumulated leg drift");
    }finally{actors.forEach(r=>r.release());}
  });
}

test("earlier policies keep the authored Freight bend",()=>{
  for(const kineticPolicy of [undefined,"recovery-v1","response-v2"]){
    const {m,a,impact,advance}=setupGuardTake([action,"cover","kick",0,-1],
      {range:1.52,options:{...options,kineticPolicy}});
    const actors=m.players.map(f=>fittedActor(f.id));
    try{
      while(m.tick<impact)advance({guard:true});
      poseCard(actors,m);
      assert.equal(a.action,action);
      const foot=actors[0].contacts.find(c=>c.side===actors[0].kickingSide);
      assert(!foot.leg.kickPlane);
      assert(point(foot.leg.tip).distanceTo(solvedAnkle(foot))<1e-6);
    }finally{actors.forEach(r=>r.release());}
  }
});
