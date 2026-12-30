// The GPU host reads the two fitted rigs only after a successful submission.
// The match, poses, audio graph and capture desk never share a mutable cursor.
import {ordinaryGait,facialEffort} from "./athletic-motion.js";
import {fighterCondition} from "./condition-presentation.js";

export function spatialCue(camera,p) {
  const m=camera.matrixWorld.elements;
  const x=p.x-m[12],y=p.y-m[13],z=p.z-m[14];
  const range=Math.hypot(x,y,z);
  if(!Number.isFinite(range))return null;
  // Column zero is camera-right. A distant crane gets a more diffuse mix.
  const pan=Math.max(-.82,Math.min(.82,(m[0]*x+m[1]*y+m[2]*z)/Math.max(range*.64,1)));
  return {pan,level:Math.min(1,4/(Math.max(0,range-2)+4))};
}

export class ArenaCues {
  constructor(){
    this.counts={step:0,exhale:0,finish:0};
    this.reset();
  }
  reset(){this.tick=null;this.slots=[];}
  sample(match,actors,camera,play){
    const tick=match.tick;
    if(tick===this.tick)return;
    const sequential=this.tick!==null&&tick>this.tick&&tick-this.tick<=6;
    this.tick=tick;
    if(match.result){
      play({type:"finish",level:1,pan:0,seed:tick});
      this.counts.finish++;
      return;
    }
    for(const [i,f] of match.players.entries()){
      const actor=actors[i];
      if(!actor)continue;
      const prev=sequential?this.slots[i]:null;
      const steady=prev&&prev.id===f.id&&prev.outside===f.outside&&
        Math.hypot(f.x-prev.x,f.z-prev.z)<.8;
      const walks=ordinaryGait(f,tick)&&f.speed>.46&&!f.guard&&!actor.skidPose&&!f.eliminated;
      const {jaw}=facialEffort(f,tick,fighterCondition(f).reserve);
      const state=this.slots[i]={id:f.id,x:f.x,z:f.z,mode:f.mode,outside:f.outside,
        left:null,right:null,jaw,lastBreath:steady?prev.lastBreath:-Infinity};
      if(walks)for(const foot of actor.contacts){
        if(!foot.leg||!Number.isFinite(foot.phase))continue;
        const key=foot.side<0?"left":"right";
        state[key]=foot.phase;
        // A passing phase zero is the same swing-to-stance transition the
        // foot solver uses. Ignore discontinuities, guard shuffles and cuts.
        if(!steady||prev[key]===null||prev[key]<=.59||foot.phase>=.34||prev[key]-foot.phase<.56)continue;
        const origin=spatialCue(camera,foot.placed);
        if(!origin)continue;
        play({...origin,type:"step",seed:tick*7+i*43+foot.side,speed:f.speed,
          surface:f.outside?"concrete":undefined});
        this.counts.step++;
      }
      if(steady&&prev.mode===f.mode&&prev.jaw<.24&&jaw>=.24&&tick-state.lastBreath>=34){
        const origin=spatialCue(camera,{x:f.x,y:1.5,z:f.z});
        if(!origin)continue;
        play({...origin,type:"exhale",seed:tick*11+i});
        state.lastBreath=tick;this.counts.exhale++;
      }
    }
  }
}
