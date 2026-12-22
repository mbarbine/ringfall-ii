// src/stands.js
import * as T from "three";
import {smooth} from "./motion.js";
import {arenaSignage,fanSignage} from "./arena-signage.js";
import {fitSignageLine} from "./signage-type.js";
import {studio} from "./ultra.js";

const ink=["#151729","#83182c","#133969","#191515","#321c42"];
const stock=["#ffe26b","#ffefcb","#c2f6fe","#ea8a76","#b9f589"];
const home=["FRONT ROYAL","HELLTOWN","THE VALLEY","FIGHT NIGHT","FRWF"];
const pull=["BRING IT!","GET UP!","ONE MORE!","LET'S GO","NO MERCY!"];
const photoKinds=new Set(["break","gear-break","signature","throw","dive-hit","corner-hit","team-finish","near-fall","reversal"]);

function card() {
  const c=document.createElement("canvas");
  c.width=512; c.height=288;
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshBasicMaterial({map,side:T.DoubleSide});
  const panel=new T.Mesh(new T.PlaneGeometry(.84,.46),material);
  panel.position.set(0,.215,.01);
  return panel;
}

function paint(panel,i,top,bottom) {
  const key=top+"\n"+bottom;
  if(panel.userData.key===key) return;
  panel.userData.key=key;
  panel.userData.signagePaints=(panel.userData.signagePaints??0)+1;
  const map=panel.material.map,ctx=map.image.getContext("2d");
  ctx.fillStyle=stock[i];ctx.fillRect(0,0,512,288);
  ctx.save();
  ctx.translate(256,144);ctx.rotate((i-2)*.026);
  ctx.fillStyle=ink[i];ctx.fillRect(-239,-121,478,84);
  ctx.textAlign="center";
  ctx.fillStyle=stock[i];
  const heading=fitSignageLine(ctx,top,0,-58,451,{size:59,minSize:34,weight:"900",family:"monospace",align:"center"});
  ctx.fillStyle=ink[i];
  const slogan=fitSignageLine(ctx,bottom,0,68,462,{size:101,minSize:43,weight:"italic 1000",align:"center"});
  panel.userData.signageLines={heading,slogan};
  ctx.strokeStyle=ink[i];ctx.lineWidth=8;
  ctx.beginPath();ctx.moveTo(-195,97);ctx.lineTo(210,86);ctx.lineTo(-112,107);ctx.stroke();
  ctx.restore();
  for(let k=0;k<450;k++) {
    ctx.fillStyle="rgba(66,36,18,.12)";
    ctx.fillRect((k*91)%512,(k*49)%287,1+k%5,1);
  }
  map.needsUpdate=true;
}

export function giveSign(person,index) {
  const mount=person.getObjectByName("held-sign");
  if(!mount) return;
  const board=person.getObjectByName("cardboard-sign");
  if(board) board.visible=false;
  const panel=card();
  mount.add(panel);
  paint(panel,index,home[index],pull[index]);
  return {panel,index};
}

function cameraBulb() {
  const c=document.createElement("canvas");
  c.width=c.height=128;
  const g=c.getContext("2d"),fade=g.createRadialGradient(64,64,0,64,64,64);
  fade.addColorStop(0,"white");fade.addColorStop(.12,"#e1faff");
  fade.addColorStop(.26,"rgba(136,208,255,.55)");fade.addColorStop(1,"rgba(97,156,255,0)");
  g.fillStyle=fade;g.fillRect(0,0,128,128);
  g.fillStyle="#e7ffff";g.fillRect(9,63,110,2);g.fillRect(63,29,2,70);
  const sprite=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),depthWrite:false,
    transparent:true,blending:T.AdditiveBlending,toneMapped:false}));
  sprite.visible=false;
  return sprite;
}
export function equipStands(group,fans) {
  const bulb=cameraBulb();
  group.add(bulb);
  return {
    bulb,
    release() {
      for(const f of fans) if(f.sign) {
        const {panel}=f.sign;
        panel.geometry.dispose();panel.material.map.dispose();panel.material.dispose();
      }
      bulb.material.map.dispose();bulb.material.dispose();
    }
  };
}
export function playStands(set,m,heat,reduced) {
  if(!set.stands) return;
  const still=reduced||studio.crowd<=0;
  const {fans,stands:{bulb}}=set;
  const cue=arenaSignage(m),event=cue.event;
  const age=event?m.tick-event.t:Infinity;
  const seed=(m.options.seed??0)>>>0;
  for(const f of fans) {
    if(!f.sign) continue;
    const {index:i,panel}=f.sign;
    const read=fanSignage(m,i,cue);
    paint(panel,i,read.top,read.bottom);
    panel.userData.cue={kind:read.kind,title:read.top,sub:read.bottom,short:read.bottom,
      favorite:read.favorite,voice:read.voice,response:read.response,team:cue.team,t:cue.t,event:cue.event?.n??null};
    f.signAction.time=1.5*(still?.25:Math.min(1,.15+.22*heat+.10*Math.sin(.035*m.tick+read.phase)+smooth(read.lift)*.82));
    f.signMixer.update(0);
    panel.rotation.z=still?0:.055*Math.sin(m.tick*.028+read.phase);
  }
  // One small, depth-tested bulb at a real seat. Never a screen flash.
  const photo=event&&photoKinds.has(cue.kind)&&fans.length>0&&age>=0&&age<54&&!still&&heat>.14;
  const eventId=Number.isSafeInteger(event?.n)?event.n:0;
  const dt=photo?age-((eventId+seed)%10)-Math.floor(age/29)*29:100;
  bulb.visible=dt>=0 && dt<8;
  if(bulb.visible) {
    const who=fans[(eventId*5+seed+7*Math.floor(age/29))%fans.length];
    bulb.position.copy(who.group.position);
    bulb.position.y+=1.26;
    bulb.position.z+=.38;
    bulb.scale.setScalar(1.08-.054*dt);
    bulb.material.opacity=(1-dt/8)**2;
  }
}

// Refit the archive spectators' broad overshoes and give the two moving
// extras a stride without changing shared source geometry.
export function uniform(mesh) {
  const material=mesh.material=mesh.material.clone();
  material.transparent=true;
  const stride={value:0};
  mesh.geometry.computeBoundingBox();
  const bounds=mesh.geometry.boundingBox;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{kitOrigin:{value:bounds.min},kitSize:{value:bounds.getSize(new T.Vector3())},stride});
    shader.vertexShader="varying vec3 uniformUV; uniform vec3 kitOrigin,kitSize; uniform float stride;\n"+
      shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
        uniformUV=(position-kitOrigin)/kitSize;
        float shoe=1.-smoothstep(.080,.133,uniformUV.y);
        transformed.x=mix(position.x,sign(position.x)*.145+(position.x-sign(position.x)*.166)*.65,shoe);
        transformed.z*=1.-.35*shoe;
        transformed.y-=.038*shoe*smoothstep(.013,.07,uniformUV.y);
        float stepAmt=stride*sign(position.x);
        float leg=1.-smoothstep(.01,.48,uniformUV.y);
        transformed.z+=.32*leg*stepAmt;
        transformed.y+=leg*.12*max(0.,-stepAmt);
      `);
    const fabric="mix(vec3(.88,.26,.024),vec3(.1,.023,.008),step(.6,uniformUV.y)*step(uniformUV.y,.66))";
    shader.fragmentShader="varying vec3 uniformUV;\n"+shader.fragmentShader.replace("#include <color_fragment>",
      "#include <color_fragment>\n if(uniformUV.y>.47 && uniformUV.y<.79 && abs(uniformUV.x-.5)<.31) diffuseColor.rgb="+fabric+";");
  };
  material.customProgramCacheKey=()=>"frwf-away-1";
  return stride;
}

const up=new T.Vector3();
export function showVisitor(set,m,reduced) {
  if (!set?.guest) return;
  const {body,stride,arms,fan}=set.guest, g=m.visitor;
  body.visible=!!g && !m.showground && m.tick>=g.start;
  if(!body.visible)return;
  const age=m.tick-g.start, after=m.tick-g.end;
  const slide=smooth((age-7)/19)*(1-smooth((age-46)/17));
  let x=g.x, z=g.z, y=-.67*(1-smooth((age-9)/23)), yaw=g.angle;
  let tilt=slide*1.55, roll=0, hands=slide*2.36, run=1-slide, size=1;
  if (g.outcome && after>=0) {
    const toss=g.outcome==="fan-out", down=g.outcome==="fan-ko";
    const lift=toss?smooth(after/12):0;
    const travel=toss?smooth((after-8)/49):smooth((after-23)/70);
    const flight=Math.sin(Math.PI*travel);
    if(down) {
      const fall=smooth(after/23);
      const turn=g.approach-g.angle;
      yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-smooth(after/9)) + g.clearSide*.38*fall;
      x-=Math.sin(yaw)*fall*.89+Math.cos(yaw)*g.clearSide*.36*fall;
      z-=Math.cos(yaw)*fall*.89-Math.sin(yaw)*g.clearSide*.36*fall;
      tilt=-1.56*fall; roll=g.clearSide*.16*fall;
      hands=1.09*Math.sin(fall*Math.PI)+.065*fall;
      size=1-smooth((after-79)/34);run=0;
    } else {
      x+=(g.toX-g.x)*travel; z+=(g.toZ-g.z)*travel;
      const turn=Math.atan2(g.toX-g.x,g.toZ-g.z)-yaw;
      yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*smooth(after/19);
      const crawl=toss?0:smooth((travel-.32)/.25)*(1-smooth((travel-.82)/.18));
      tilt=toss?1.5*lift+Math.PI*travel:1.56*crawl;
      hands=toss?1.68*lift:2.4*(1-smooth(after/29)+crawl);
      y=toss?1.13*lift*(1-travel)+1.47*flight-.67*travel:-.67*smooth((travel-.7)/.17);
      run=toss?0:smooth((after-16)/14)*(1-crawl);
      size=1-smooth((after-(toss?83:82))/21);
    }
  }
  if (size<=0) {body.visible=false;return;}
  const step=reduced?0:Math.sin(age*.35)*run;
  stride.value=step;
  set.guest.contact={x,z,y,tilt,yaw,size};
  body.rotation.set(tilt,yaw,roll,"YXZ");
  up.set(0,.85,0).applyQuaternion(body.quaternion);
  body.position.set(x,y+.014*Math.abs(step)+.85*Math.abs(Math.cos(tilt))+.145*Math.abs(Math.sin(tilt)),z).sub(up);
  fan.material.opacity=size;
  for(const {bone,base,side} of arms) {
    bone.quaternion.copy(base);
    bone.rotateX(-hands+side*step*.74-.23);
    bone.rotateZ(side*(.21+.34*slide+(g.outcome==='fan-ko'?.35*smooth(after/21):0)));
  }
}
