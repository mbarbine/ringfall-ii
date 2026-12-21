import assert from "node:assert/strict";
import test from "node:test";
import {Vector3} from "three";
import {preload,fittedActor} from "../tools/grip-continuity.mjs";
import {createMatch,step} from "../src/simulation.js";
import {poseCard} from "../src/ensemble.js";
import {throwStage} from "../src/performance.js";
import {supportGrip} from "../src/grip-fit.js";
import {gripPolicy} from "../src/grip-policy.js";
import {kineticPolicy} from "../src/kinetic-recovery.js";

async function lift(ids){
  await preload(ids);
  const m=createMatch({ids,kineticPolicy,gripPolicy,spacing:"footwork-v3",directRoutes:"ring-v2"});
  const [a,b]=m.players;
  a.x=0;b.x=1;a.z=b.z=0;
  // Drive all three fitted rig pairs from the same authoritative ticks.
  const rigs=[ids.map(fittedActor),ids.map(fittedActor),ids.map(fittedActor)];
  let dip=0,contacts=0;
  try{
    for(let i=0;i<=75;i++){
      step(m,[{act:i===0?"grapple":i===2?"slam":null},{}]);
      const stage=a.mode==="throw"?throwStage(a):0;
      const [live,base,reduced]=rigs.map(([owner,receiver],j)=>{
        const card=j===1?{...m,options:{...m.options,kineticPolicy:undefined}}:m;
        poseCard([owner,receiver],card,true,j===2);
        const pos=key=>owner.bones[key].getWorldPosition(new Vector3());
        if(!j && stage>=.32 && stage<=.49){
          for(const side of [0,1]){
            const target=new Vector3();
            assert.ok(supportGrip(target,owner,receiver,a,side));
            assert.ok(target.distanceTo(pos(side?"rightHand":"leftHand"))<.001);
            contacts++;
          }
        }
        return {hip:pos("pelvis"),feet:[pos("leftFoot"),pos("rightFoot")]};
      });
      if(stage>.1 && stage<.25)dip=Math.max(dip,base.hip.y-live.hip.y);
      if(stage){
        assert.ok(reduced.hip.distanceTo(base.hip)<.001);
        for(const j of [0,1])assert.ok(live.feet[j].distanceTo(base.feet[j])<.001);
      }
      if(b.mode==="down")assert.ok(live.hip.distanceTo(base.hip)<.001);
    }
    assert.ok(contacts>=10);
    assert.equal(b.mode,"down");
    assert.equal(m.events.filter(e=>e.type==="throw" && e.outcome==="hit").length,1);
    return dip;
  }finally{rigs.flat().forEach(actor=>actor.release());}
}

test("a heavier receiver needs a deeper pickup with the same planted boots and hand targets",async()=>{
  const heavy=await lift(["chelsea","wrecking_ball"]);
  const light=await lift(["wrecking_ball","chelsea"]);
  assert.ok(light>.01 && heavy>light+.01 && heavy<.05);
});
