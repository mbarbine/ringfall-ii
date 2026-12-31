// src/arena-light.js
import {targets} from "./wild-card.js";
import {shadowCoverage} from "./presentation-detail.js";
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
export function directLights(arena,m,venue,fill,heat,beat,wash) {
  const [warm,cool,bounce,exposure,side]=rigs[arena.venueId]??rigs.dome;
  const {key,rim,renderer}=arena;
  const performance=arena.quality==="performance" || !renderer.shadowMap.enabled;
  const mobile=arena.touchDisplay.matches;
  const coverage=shadowCoverage(m.players,venue,arena.quality,mobile,performance,
    m.version>=39&&!m.showground&&m.showcase==null&&!m.result&&!arena.minimizeMotion.matches);
  const {resolution,half}=coverage;
  if(!performance && key.shadow.mapSize.x!==resolution) {
    key.shadow.mapSize.set(resolution,resolution);
    key.shadow.map?.dispose();
    key.shadow.map=null;
  }
  aim.set(coverage.x,0,coverage.z);
  key.target.position.copy(aim);
  key.position.copy(aim).add(offset.set(-side*6.8,7.8,4.7));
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
  const firstBell=m.version>=31;
  key.color.set(warm);rim.color.set(cool);
  if(m.race)rim.color.lerp(tint.set(targets[m.options.contract].color),.48);
  key.intensity=(firstBell?2.64:2.88)+.81*left+.19*heat;
  if(firstBell)rim.position.set(side*4.6+aim.x*.54,3.2,-6.8+aim.z*.55);
  else rim.position.set(side*3.4,3.9,-6.6);
  rim.intensity=firstBell?2.25+1.31*right+.54*heat+.86*beat:1.65+1.25*right+.48*heat+.59*beat;
  arena.ambient.intensity=firstBell?(performance?1.04:.78):(performance?1.56:1.21);
  if(m.version>=39 && !performance) {
    // Trade flat ambient light for a cooler edge from the working rear rig.
    arena.ambient.intensity*=.86;
    rim.intensity+=.65*right;
  }
  renderer.toneMappingExposure=exposure;
  fill.color.copy(tint.set(bounce)).lerp(key.color,.48);
  // Shadow coverage pans only 38% of the distance in a wide shot, but
  // follows the pair fully in Cinema. Track the actual exchange for fill
  // so faces at ringside don't lose their light beyond the ropes.
  if(m.version>=39 && !m.showground){
    let x=0,z=0,count=0;
    for(const f of m.players)if(f!=null && !f.eliminated && Number.isFinite(f.x+f.z)){
      x+=f.x;z+=f.z;count++;
    }
    fill.position.set(x/(count||1)+side*1.72,2.51,z/(count||1)+1.88);
  }else fill.position.set(aim.x*2.58+side*1.72,2.51,aim.z*2.58+1.88);
  fill.intensity=6.8+heat*2.55+beat*3.5;
  if(m.version>=39 && wash && !performance && !arena.minimizeMotion.matches) {
    // Keep the key and exposure steady; only the localized fill and rim react.
    const {x,z,height,amount,surface}=wash;
    fill.position.lerp(offset.set(x+side*1.1,height,z+1.2),amount*.88);
    rim.intensity+=(surface ? .81 : .66)*amount;
    fill.intensity+=(surface ? 3.35 : 2.75)*amount;
  }
  if(m.version>=31 && m.version<39 && !performance && !arena.minimizeMotion.matches) {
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
