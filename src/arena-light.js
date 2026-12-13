// src/arena-light.js
import {targets} from "./wild-card.js";
import { Color, Vector3 } from "three";

// Venue lighting is hung above the set. The follow spot pans, the kicker
// stays behind the shoulders, and broken practicals lose their contribution.
const rigs={
  dome:        [0xffe8d7,0xa3caff,0xffc996,1.06, 1],
  turkey_dome: [0xffdcb6,0x89d8f9,0xffae79,1.09,-1],
  backstage:   [0xffebd9,0x89d6e6,0xffb47e,1.14,-1],
  underground: [0xffdfcc,0xb2adff,0xec9c85,1.09, 1],
  yard:        [0xffe1b3,0x96c6ff,0xfec483,1.12,-1],
};
const aim=new Vector3(), offset=new Vector3(), tint=new Color();
export function directLights(arena,m,venue,fill,heat,beat) {
  const [warm,cool,bounce,exposure,side]=rigs[arena.venueId]??rigs.dome;
  const {key,rim,renderer}=arena;
  const performance=arena.quality==="performance" || !renderer.shadowMap.enabled;
  const mobile=arena.touchDisplay.matches;
  const resolution=arena.quality==="cinema" || (!mobile && !performance) ? 2048 : 1024;
  if(!performance && key.shadow.mapSize.x!==resolution) {
    key.shadow.mapSize.set(resolution,resolution);
    key.shadow.map?.dispose();
    key.shadow.map=null;
  }
  let n=0;
  aim.set(0,0,0);
  for(const p of m.players)if(!p.eliminated) {
    aim.x+=p.x;aim.z+=p.z;n++;
  }
  aim.multiplyScalar(1/Math.max(1,n));
  // Stabilize directional shadow coordinates in texel increments.
  const half=venue.ring?10:11;
  const step=2*half/resolution;
  aim.x=Math.round(aim.x*.38/step)*step;
  aim.z=Math.round(aim.z*.38/step)*step;
  key.target.position.copy(aim);
  key.position.copy(aim).add(offset.set(-side*5.5,9,4.2));
  const cam=key.shadow.camera;
  if(cam.right!==half) {
    Object.assign(cam,{left:-half,right:half,top:half,bottom:-half,near:.35,far:32});
    cam.updateProjectionMatrix();
  }
  key.shadow.radius=arena.quality==="cinema"?3.25:2.3;
  key.shadow.normalBias=.012;
  key.shadow.bias=-.00016;
  const power=kind=>{
    const t=m.objects?.find(o=>o.kind===kind)?.brokenAt;
    return t==null?1:Math.max(0,1-(m.tick-t)/16);
  };
  const left=power("lampLeft"),right=power("lampRight");
  key.color.set(warm);rim.color.set(cool);
  if(m.race)rim.color.lerp(tint.set(targets[m.options.contract].color),.48);
  key.intensity=2.64+.81*left+.19*heat;
  rim.position.set(side*3.4,3.9,-6.6);
  rim.intensity=2.02+1.25*right+.48*heat+.59*beat;
  arena.ambient.intensity=performance?1.17:1.02;
  renderer.toneMappingExposure=exposure;
  fill.color.copy(tint.set(bounce)).lerp(key.color,.48);
  fill.position.set(aim.x*1.9+side*1.35,3.1,aim.z*1.9+1.8);
  fill.intensity=8+heat*3.2+beat*3.6;
  if(m.version>=31 && !performance && !arena.minimizeMotion.matches) {
    const hit=m.events.findLast(e=>e.t<=m.tick && m.tick-e.t<37 && e.outcome==="hit" &&
      (e.flight || e.flurry || e.wire || e.mountFinish || e.riposte || e.move==="headbutt" || e.pressure===3));
    if(hit) {
      const t=m.tick-hit.t;
      const lift=Math.min(1,(t+1)/4)*Math.exp(-t/13);
      const target=m.players[hit.defender??hit.target];
      if(target) {
        fill.position.lerp(offset.set(target.x+side*1.48,target.outside?1.33:2,target.z+1.67),lift);
        rim.intensity+=1.16*lift;
        fill.intensity+=3.14*lift;
      }
    }
  }
}
